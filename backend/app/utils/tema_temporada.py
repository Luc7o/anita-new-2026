"""Tema de temporada (tabla tema_temporada, migración 010)."""
from datetime import date
from sqlalchemy.exc import SQLAlchemyError
from app.extensions import db
from app.models import TemaTemporada

SIN_TEMA = {"tema": "ninguno", "franja": "", "nieve": True, "hasta": ""}


def leer_tema():
    """El tema guardado, o SIN_TEMA si no hay registro o falta la migración 010."""
    try:
        fila = db.session.get(TemaTemporada, 1)
    except SQLAlchemyError:
        db.session.rollback()
        return dict(SIN_TEMA)
    return fila.to_dict() if fila else dict(SIN_TEMA)


def guardar_tema(datos):
    """Valida y guarda el tema. Lanza ValueError con el mensaje para el admin."""
    if not isinstance(datos, dict):
        raise ValueError("El tema de temporada no es válido")
    tema = (datos.get("tema") or "ninguno").strip().lower()
    if tema not in TemaTemporada.TEMAS:
        raise ValueError("Ese tema de temporada no existe")
    franja = (datos.get("franja") or "").strip()
    if len(franja) > 160:
        raise ValueError("El texto de la franja no puede pasar de 160 caracteres")
    hasta = (datos.get("hasta") or "").strip()
    try:
        hasta = date.fromisoformat(hasta) if hasta else None
    except ValueError:
        raise ValueError("La fecha de fin del tema no es válida")

    try:
        fila = db.session.get(TemaTemporada, 1)
    except SQLAlchemyError:
        db.session.rollback()
        raise ValueError("Falta aplicar la migración 010 (tema de temporada) en la base de datos")
    if not fila:
        fila = TemaTemporada(id=1)
        db.session.add(fila)
    fila.tema = tema
    fila.franja = franja or None
    fila.nieve = bool(datos.get("nieve", True))
    fila.hasta = hasta
