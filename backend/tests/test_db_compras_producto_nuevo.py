"""Compra de un producto que la tienda aún no tiene: se da de alta en la misma compra."""
import pytest

from app.extensions import db

pytestmark = pytest.mark.db


def _proveedor():
    from app.models import Proveedor

    p = Proveedor(nombre="Proveedor de prueba")
    db.session.add(p)
    db.session.commit()
    return p


def _compra(fabrica, cliente, nuevos, items, rol="almacen"):
    return cliente.post(
        "/api/admin/compras",
        headers=fabrica.cabeceras(fabrica.usuario(rol)),
        json={"proveedor_id": _proveedor().id, "productos_nuevos": nuevos, "items": items},
    )


def test_compra_con_producto_nuevo_lo_crea_oculto_y_deja_el_kardex(fabrica, cliente):
    from app.models import MovimientoStock, Producto

    cat = fabrica.categoria()
    r = _compra(fabrica, cliente,
        [{"ref": "n1", "nombre": "Botín Chelsea", "categoria_id": cat.id, "tallas": ["37", "38"], "colores": ["negro"]}],
        [
            {"nuevo": "n1", "talla": "37", "color": "Negro", "cantidad": 3, "costo_unitario": 40},
            {"nuevo": "n1", "talla": "38", "color": "negro", "cantidad": 2, "costo_unitario": 40},
        ],
    )
    assert r.status_code == 201, r.get_json()

    p = Producto.query.filter_by(nombre="Botín Chelsea").one()
    assert p.activo is False and float(p.precio) == 0 and p.sku
    assert p.stock_total == 5
    assert float(p.costo_promedio) == 40
    movs = MovimientoStock.query.filter_by(producto_id=p.id).all()
    assert sorted(m.cantidad for m in movs) == [2, 3]
    assert all(m.tipo == "ingreso_compra" and m.compra_id for m in movs)


def test_si_la_compra_falla_el_producto_nuevo_no_queda(fabrica, cliente):
    from app.models import Producto

    cat = fabrica.categoria()
    r = _compra(fabrica, cliente,
        [{"ref": "n1", "nombre": "Bolso Sobre", "categoria_id": cat.id}],
        [{"nuevo": "n1", "cantidad": 2, "costo_unitario": -1}],
    )
    assert r.status_code == 400
    assert Producto.query.filter_by(nombre="Bolso Sobre").count() == 0


def test_producto_nuevo_sin_unidades_se_rechaza(fabrica, cliente):
    existente = fabrica.producto(stock=1)
    cat = fabrica.categoria()
    r = _compra(fabrica, cliente,
        [{"ref": "n1", "nombre": "Bolso Sobre", "categoria_id": cat.id}],
        [{"producto_id": existente.id, "cantidad": 1, "costo_unitario": 10}],
    )
    assert r.status_code == 400


def test_el_inicio_avisa_y_no_se_publica_sin_precio_ni_fotos(fabrica, cliente):
    from app.models import Producto

    cat = fabrica.categoria()
    r = _compra(fabrica, cliente,
        [{"ref": "n1", "nombre": "Correa Trenzada", "categoria_id": cat.id}],
        [{"nuevo": "n1", "cantidad": 4, "costo_unitario": 12}],
    )
    assert r.status_code == 201, r.get_json()
    p = Producto.query.filter_by(nombre="Correa Trenzada").one()

    admin = fabrica.cabeceras(fabrica.usuario("superadmin"))
    b = cliente.get("/api/admin/dashboard/bandeja", headers=admin).get_json()
    assert [x["id"] for x in b["por_completar"]] == [p.id]

    r = cliente.patch(f"/api/admin/productos/{p.id}/activo", headers=admin, json={"activo": True})
    assert r.status_code == 400

    fotos = [{"url": f"https://ejemplo.test/{i}.jpg"} for i in range(4)]
    r = cliente.put(f"/api/admin/productos/{p.id}", headers=admin, json={"precio": 35, "imagenes": fotos, "activo": True})
    assert r.status_code == 200, r.get_json()
    b = cliente.get("/api/admin/dashboard/bandeja", headers=admin).get_json()
    assert b["por_completar"] == []


def test_queda_en_el_surtido_del_proveedor_con_su_costo(fabrica, cliente):
    from app.models import Producto, ProveedorProducto

    cat = fabrica.categoria()
    r = _compra(fabrica, cliente,
        [{"ref": "n1", "nombre": "Sandalia Tiras", "categoria_id": cat.id}],
        [{"nuevo": "n1", "cantidad": 3, "costo_unitario": 22.5}],
    )
    assert r.status_code == 201, r.get_json()
    p = Producto.query.filter_by(nombre="Sandalia Tiras").one()
    pp = ProveedorProducto.query.filter_by(producto_id=p.id).one()
    assert pp.proveedor_id == r.get_json()["proveedor_id"] and float(pp.precio_compra) == 22.5


def test_al_anular_la_compra_deja_de_pedir_completarlo(fabrica, cliente):
    cat = fabrica.categoria()
    r = _compra(fabrica, cliente,
        [{"ref": "n1", "nombre": "Mochila Cuero", "categoria_id": cat.id}],
        [{"nuevo": "n1", "cantidad": 2, "costo_unitario": 60}],
    )
    compra_id = r.get_json()["id"]
    admin = fabrica.cabeceras(fabrica.usuario("superadmin"))
    assert len(cliente.get("/api/admin/dashboard/bandeja", headers=admin).get_json()["por_completar"]) == 1

    r = cliente.post(f"/api/admin/compras/{compra_id}/anular", headers=admin, json={"motivo": "Se devolvió"})
    assert r.status_code == 200, r.get_json()
    assert cliente.get("/api/admin/dashboard/bandeja", headers=admin).get_json()["por_completar"] == []


def test_codigo_de_barras_lleva_a_la_talla_exacta(fabrica, cliente):
    from app.utils.codigo_barras import codigo_de_variante, variante_id_de_codigo

    p = fabrica.producto(stock=4, tallas=["38", "39"])
    v39 = next(v for v in p.variantes if v.talla == "39")
    codigo = codigo_de_variante(v39.id)
    assert len(codigo) == 13 and codigo.startswith("20") and variante_id_de_codigo(codigo) == v39.id

    cajero = fabrica.cabeceras(fabrica.usuario("cajero"))
    r = cliente.get(f"/api/admin/productos/codigo/{codigo}", headers=cajero)
    assert r.status_code == 200, r.get_json()
    datos = r.get_json()
    assert datos["producto"]["id"] == p.id and datos["talla"] == "39" and datos["stock"] == 4
    assert {v["codigo_barras"] for v in datos["producto"]["variantes"]} == {codigo_de_variante(v.id) for v in p.variantes}

    malo = codigo[:12] + str((int(codigo[12]) + 1) % 10)  # dígito de control equivocado
    assert cliente.get(f"/api/admin/productos/codigo/{malo}", headers=cajero).status_code == 404


def test_producto_simple_trae_su_codigo(fabrica, cliente):
    from app.utils.codigo_barras import codigo_de_variante

    p = fabrica.producto(stock=2)
    r = cliente.get(f"/api/admin/productos/{p.id}", headers=fabrica.cabeceras(fabrica.usuario("superadmin")))
    assert r.get_json()["codigo_barras"] == codigo_de_variante(p.variante_unica.id)
