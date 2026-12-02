"""
Inicio y Negocio del panel: la bandeja de pendientes (/api/admin/dashboard/bandeja) y el
resumen por periodo (/api/admin/negocio/resumen). Cada rol recibe solo sus áreas.
"""
from datetime import datetime, timedelta
from unittest import mock

import pytest

from app.extensions import db
from app.models import Pedido
from tests.conftest import CHECKOUT_RECOJO

pytestmark = pytest.mark.db

DELIVERY = {**CHECKOUT_RECOJO, "metodo_pago": "tarjeta", "tipo_entrega": "delivery",
            "envio_direccion": "Jr. Real 123", "envio_distrito": "Huancayo",
            "envio_provincia": "Huancayo", "envio_referencia": "Frente al parque"}


def _pedido_pagado(fabrica, cliente, precio=80):
    """Un pedido real: checkout de delivery pagado con tarjeta (Culqi simulado)."""
    u = fabrica.usuario()
    p = fabrica.producto(precio=precio, stock=5)
    fabrica.al_carrito(u, p)
    pedido_id = cliente.post("/api/pedidos/checkout", json=DELIVERY, headers=fabrica.cabeceras(u)).get_json()["id"]
    with mock.patch("app.routes.pedidos.crear_cargo", return_value=(True, "chr_1", None)):
        r = cliente.post(f"/api/pedidos/{pedido_id}/pagar", json={"token_id": "t"}, headers=fabrica.cabeceras(u))
    assert r.status_code == 200, r.get_json()
    return db.session.get(Pedido, pedido_id), p


# --- Bandeja ------------------------------------------------------------------------------

def test_bandeja_del_superadmin_trae_todas_las_areas(fabrica, cliente):
    _pedido_pagado(fabrica, cliente)
    r = cliente.get("/api/admin/dashboard/bandeja", headers=fabrica.cabeceras(fabrica.usuario("superadmin")))
    assert r.status_code == 200, r.get_json()
    datos = r.get_json()
    for clave in ("reembolsos", "pagos_revision", "por_preparar", "recojos", "reclamos", "agotados", "poco_stock", "hoy"):
        assert clave in datos, clave
    assert datos["por_preparar"]["total"] == 1
    assert datos["por_preparar"]["delivery"] == 1
    assert datos["hoy"]["pedidos"] == 1


def test_una_venta_en_tienda_no_cuenta_como_por_preparar(fabrica, cliente):
    pedido, _ = _pedido_pagado(fabrica, cliente)
    pedido.origen, pedido.tipo_entrega = "presencial", "recojo"
    db.session.commit()
    datos = cliente.get("/api/admin/dashboard/bandeja", headers=fabrica.cabeceras(fabrica.usuario("superadmin"))).get_json()
    assert datos["por_preparar"]["total"] == 0


@pytest.mark.parametrize("rol, tiene, no_tiene", [
    ("almacen", ["por_preparar", "agotados", "poco_stock"], ["hoy", "reclamos", "recojos"]),
    ("ventas", ["por_preparar", "reembolsos", "hoy"], ["reclamos", "recojos"]),
    ("administrativo", ["reclamos", "hoy", "agotados"], ["recojos"]),
])
def test_bandeja_de_cada_rol_trae_solo_lo_suyo(fabrica, cliente, rol, tiene, no_tiene):
    r = cliente.get("/api/admin/dashboard/bandeja", headers=fabrica.cabeceras(fabrica.usuario(rol)))
    assert r.status_code == 200, r.get_json()
    datos = r.get_json()
    for clave in tiene:
        assert clave in datos, (rol, clave)
    for clave in no_tiene:
        assert clave not in datos, (rol, clave)


def test_el_cajero_no_usa_la_bandeja(fabrica, cliente):
    r = cliente.get("/api/admin/dashboard/bandeja", headers=fabrica.cabeceras(fabrica.usuario("cajero")))
    assert r.status_code == 403


def test_un_producto_agotado_aparece_en_la_bandeja(fabrica, cliente):
    p = fabrica.producto(stock=0)
    r = cliente.get("/api/admin/dashboard/bandeja", headers=fabrica.cabeceras(fabrica.usuario("superadmin")))
    assert [x["id"] for x in r.get_json()["agotados"]] == [p.id]


# --- Negocio ------------------------------------------------------------------------------

def test_resumen_de_negocio_cuenta_las_ventas_del_periodo(fabrica, cliente):
    pedido, producto = _pedido_pagado(fabrica, cliente, precio=80)
    r = cliente.get("/api/admin/negocio/resumen", headers=fabrica.cabeceras(fabrica.usuario("superadmin")))
    assert r.status_code == 200, r.get_json()
    datos = r.get_json()
    assert datos["dias"] == 30
    assert datos["actual"]["pedidos"] == 1
    assert datos["actual"]["total"] == float(pedido.total)
    assert datos["anterior"]["pedidos"] == 0
    assert datos["unidad"] == "dia" and len(datos["serie"]) == 30
    assert sum(d["total"] for d in datos["serie"]) == pytest.approx(float(pedido.total))
    assert len(datos["meses"]) == 7 and datos["meses"][-1]["en_curso"] is True and not datos["meses"][0]["en_curso"]
    assert [p["id"] for p in datos["productos"]] == [producto.id]
    assert len(datos["categorias"]) == 1
    assert [m["clave"] for m in datos["por_metodo"]] == ["tarjeta"]
    assert [e["clave"] for e in datos["por_entrega"]] == ["delivery"]
    assert [e["clave"] for e in datos["embudo"]] == ["vista_producto", "agregar_carrito", "inicio_checkout", "compra_completada"]


def test_un_periodo_largo_se_agrupa_por_mes(fabrica, cliente):
    hoy = datetime.utcnow().date()
    desde = (hoy - timedelta(days=200)).isoformat()
    r = cliente.get(f"/api/admin/negocio/resumen?desde={desde}&hasta={hoy.isoformat()}",
                    headers=fabrica.cabeceras(fabrica.usuario("administrativo")))
    assert r.status_code == 200, r.get_json()
    assert r.get_json()["unidad"] == "mes"


def test_fechas_invalidas_dan_error(fabrica, cliente):
    cab = fabrica.cabeceras(fabrica.usuario("superadmin"))
    assert cliente.get("/api/admin/negocio/resumen?desde=ayer", headers=cab).status_code == 400
    assert cliente.get("/api/admin/negocio/resumen?desde=2026-05-10&hasta=2026-05-01", headers=cab).status_code == 400


@pytest.mark.parametrize("rol, permitido", [
    ("superadmin", True), ("administrativo", True), ("ventas", True), ("almacen", False), ("cajero", False),
])
def test_quien_ve_el_resumen_de_negocio(fabrica, cliente, rol, permitido):
    r = cliente.get("/api/admin/negocio/resumen", headers=fabrica.cabeceras(fabrica.usuario(rol)))
    assert r.status_code == (200 if permitido else 403), (rol, r.status_code)
