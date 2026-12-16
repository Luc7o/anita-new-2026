"""Sedes de la tienda física: la principal (dirección de ConfiguracionTienda) y las
adicionales (tabla sedes, migración 009)."""
import re
from sqlalchemy.exc import SQLAlchemyError
from app.extensions import db
from app.models import ConfiguracionTienda, Sede

MAX_SEDES = 20
_LARGOS = {"nombre": 80, "direccion": 200, "referencia": 200, "ciudad": 80, "horario_atencion": 120, "maps_url": 400}


def listar_sedes():
    """Sedes adicionales en el orden que eligió el admin. [] si la migración 009 falta."""
    try:
        return Sede.query.order_by(Sede.orden, Sede.id).all()
    except SQLAlchemyError:
        db.session.rollback()
        return []


def lugar_principal(config):
    """Texto del lugar de recojo de la sede principal."""
    direccion = ", ".join(p for p in (config.direccion, config.ciudad) if p)
    return (f"Tienda principal — {direccion}" if direccion else "Tienda principal")[:300]


def resolver_recojo(sede_id):
    """Para un pedido con recojo: devuelve (sede_id, recojo_lugar) o lanza ValueError con el
    mensaje para el cliente. sede_id vacío o None = sede principal."""
    if sede_id in (None, "", 0, "0", "principal"):
        return None, lugar_principal(ConfiguracionTienda.obtener())
    try:
        sede = db.session.get(Sede, int(sede_id))
    except (TypeError, ValueError, SQLAlchemyError):
        db.session.rollback()
        sede = None
    if not sede:
        raise ValueError("Esa sede ya no está disponible. Elige otra para recoger tu pedido.")
    return sede.id, sede.lugar


def guardar_sedes(lista):
    """Reemplaza las sedes adicionales por `lista` (lo que manda el panel): edita las que traen
    id, crea las nuevas y borra las que ya no vienen. Los pedidos viejos conservan su
    recojo_lugar. Lanza ValueError con un mensaje si algo no es válido. No hace commit."""
    if not isinstance(lista, list):
        raise ValueError("Lista de sedes inválida")
    if len(lista) > MAX_SEDES:
        raise ValueError(f"Puedes tener hasta {MAX_SEDES} sedes adicionales")

    actuales = {s.id: s for s in Sede.query.all()}
    vistas = set()
    for posicion, cruda in enumerate(lista, start=1):
        if not isinstance(cruda, dict):
            raise ValueError("Sede inválida")
        datos = {campo: re.sub(r"\s+", " ", str(cruda.get(campo) or "")).strip()[:largo] for campo, largo in _LARGOS.items()}
        if not datos["nombre"]:
            raise ValueError(f"Ponle un nombre a la sede {posicion}")
        if not datos["direccion"]:
            raise ValueError(f"Falta la dirección de la sede «{datos['nombre']}»")
        if datos["maps_url"] and not datos["maps_url"].lower().startswith(("https://", "http://")):
            raise ValueError(f"El enlace de Google Maps de «{datos['nombre']}» debe empezar con https://")

        sede = actuales.get(cruda.get("id")) if isinstance(cruda.get("id"), int) else None
        if sede is None:
            sede = Sede()
            db.session.add(sede)
        else:
            vistas.add(sede.id)
        for campo, valor in datos.items():
            setattr(sede, campo, valor or None)
        sede.orden = posicion

    for sede_id, sede in actuales.items():
        if sede_id not in vistas:
            db.session.delete(sede)
