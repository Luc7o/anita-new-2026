"""Promociones del panel: una promoción ligada a un producto no debe romper la lista."""
import pytest

from app.extensions import db
from app.models import Promocion

pytestmark = pytest.mark.db


def test_lista_con_promocion_ligada_a_un_producto(fabrica, cliente):
    p = fabrica.producto(precio=80, stock=5)
    db.session.add(Promocion(titulo="Día de la Madre", imagen_url="https://x.test/a.webp", producto_id=p.id))
    db.session.commit()
    r = cliente.get("/api/admin/promociones", headers=fabrica.cabeceras(fabrica.usuario("superadmin")))
    assert r.status_code == 200, r.get_json()
    producto = r.get_json()[0]["producto"]
    assert producto["id"] == p.id
    assert producto["precio"] == 80
    assert producto["precio_final"] == 80
    assert "imagen_url" in producto
