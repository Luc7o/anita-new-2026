from datetime import datetime
from app.extensions import db


class TemaTemporada(db.Model):
    """Tema de temporada de la tienda (registro único, id = 1; migración 010). Lo edita el
    admin en Configuración y la tienda lo lee para ponerse, por ejemplo, navideña.
    «nieve» es el efecto que cae: copos en Navidad, confeti dorado en Año Nuevo."""
    __tablename__ = "tema_temporada"

    TEMAS = ("ninguno", "navidad", "ano_nuevo")  # ano_nuevo: migración 011

    id = db.Column(db.Integer, primary_key=True, default=1)
    tema = db.Column(db.String(20), nullable=False, default="ninguno")
    franja = db.Column(db.String(160))
    nieve = db.Column(db.Boolean, nullable=False, default=True)
    hasta = db.Column(db.Date)
    actualizado_en = db.Column(db.DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    def to_dict(self):
        return {
            "tema": self.tema,
            "franja": self.franja or "",
            "nieve": bool(self.nieve),
            "hasta": self.hasta.isoformat() if self.hasta else "",
        }
