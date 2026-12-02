"""Lista de productos del panel: datos que usa la fila (estado del stock) y detalle completo."""
import pytest

pytestmark = pytest.mark.db


@pytest.mark.parametrize("stock, estado", [(0, "agotado"), (2, "bajo"), (9, "ok")])
def test_la_lista_dice_el_estado_del_stock(fabrica, cliente, stock, estado):
    p = fabrica.producto(precio=80, stock=stock)
    r = cliente.get("/api/admin/productos", headers=fabrica.cabeceras(fabrica.usuario("superadmin")))
    assert r.status_code == 200, r.get_json()
    fila = next(x for x in r.get_json()["productos"] if x["id"] == p.id)
    assert fila["estado_stock"] == estado


def test_el_detalle_trae_la_descripcion_para_no_perderla_al_editar(fabrica, cliente):
    """El panel la carga de aquí: la lista no la trae y, al guardar, quedaba en blanco."""
    p = fabrica.producto(precio=80, stock=5)
    cab = fabrica.cabeceras(fabrica.usuario("superadmin"))
    r = cliente.put(f"/api/admin/productos/{p.id}", json={"descripcion": "Cuero legítimo"}, headers=cab)
    assert r.status_code == 200, r.get_json()
    assert cliente.get(f"/api/admin/productos/{p.id}", headers=cab).get_json()["descripcion"] == "Cuero legítimo"


def test_almacen_ordena_por_urgencia(fabrica, cliente):
    """Con orden=urgencia: agotados, luego por acabarse y al final el resto."""
    for stock in (9, 0, 2):
        fabrica.producto(precio=80, stock=stock)
    cab = fabrica.cabeceras(fabrica.usuario("superadmin"))
    r = cliente.get("/api/admin/almacen/stock?orden=urgencia&por_pagina=100", headers=cab)
    assert r.status_code == 200, r.get_json()
    estados = [p["estado"] for p in r.get_json()["productos"]]
    assert estados == sorted(estados, key=["agotado", "bajo", "ok"].index)
    assert set(estados) == {"agotado", "bajo", "ok"}
