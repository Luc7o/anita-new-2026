from datetime import datetime
from app.extensions import db


class Sede(db.Model):
    """Una sede adicional de la tienda física (la principal es la dirección de
    ConfiguracionTienda). Se editan desde Configuración en el panel y, en el checkout,
    el cliente que recoge en tienda elige en cuál (ver migración 009)."""
    __tablename__ = "sedes"

    id = db.Column(db.Integer, primary_key=True)
    nombre = db.Column(db.String(80), nullable=False)
    direccion = db.Column(db.String(200), nullable=False)
    referencia = db.Column(db.String(200))
    ciudad = db.Column(db.String(80))
    horario_atencion = db.Column(db.String(120))
    maps_url = db.Column(db.String(400))
    orden = db.Column(db.Integer, nullable=False, default=0)
    creado_en = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)

    @property
    def lugar(self):
        """Texto que se guarda en el pedido: «Sede Centro — Jr. Real 123, Huancayo»."""
        direccion = ", ".join(p for p in (self.direccion, self.ciudad) if p)
        return f"{self.nombre} — {direccion}"[:300]

    def to_dict(self):
        return {
            "id": self.id,
            "nombre": self.nombre,
            "direccion": self.direccion,
            "referencia": self.referencia or "",
            "ciudad": self.ciudad or "",
            "horario_atencion": self.horario_atencion or "",
            "maps_url": self.maps_url or "",
        }

    def __repr__(self):
        return f"<Sede {self.nombre}>"
