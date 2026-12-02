from datetime import datetime, timedelta
from app.extensions import db


class Promocion(db.Model):
    """
    Banner de temporada para el carrusel del inicio (Día de la Madre, Día
    del Niño, Navidad, etc). `activo` es un apagador manual; fecha_inicio/
    fecha_fin acotan además una ventana de vigencia opcional — si están
    vacías, la promoción se considera vigente mientras esté activa.
    """
    __tablename__ = "promociones"

    id = db.Column(db.Integer, primary_key=True)
    etiqueta = db.Column(db.String(60), default="")  # ej. "TEMPORADA 2026", "DÍA DE LA MADRE"
    titulo = db.Column(db.String(150), nullable=False)
    descripcion = db.Column(db.String(400), default="")
    imagen_url = db.Column(db.String(400), default="")
    boton_texto = db.Column(db.String(60), default="Ver Todo")
    boton_link = db.Column(db.String(200), default="/tienda")
    # Opcional: si la promoción está pensada para un producto puntual (no
    # "toda la tienda" ni una categoría), esto guarda cuál. boton_link se
    # sigue guardando por separado y es lo que de verdad decide a dónde
    # lleva el botón — este campo es solo para mostrar el producto
    # vinculado en el admin y, si se quiere en el futuro, enriquecer el
    # banner con su precio/nombre sin otra consulta.
    producto_id = db.Column(db.Integer, db.ForeignKey("productos.id", ondelete="SET NULL"), nullable=True)
    producto = db.relationship("Producto", lazy="joined")

    fecha_inicio = db.Column(db.Date, nullable=True)
    fecha_fin = db.Column(db.Date, nullable=True)

    activo = db.Column(db.Boolean, default=True, nullable=False)
    orden = db.Column(db.Integer, default=0)

    fecha_creacion = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)
    fecha_actualizacion = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    @property
    def vigente(self):
        if not self.activo:
            return False
        # Día de Lima (UTC-5): el servidor corre en UTC y, con date.today(), una
        # promoción que termina hoy se apagaría a las 7 pm hora de Perú.
        hoy = (datetime.utcnow() - timedelta(hours=5)).date()
        if self.fecha_inicio and hoy < self.fecha_inicio:
            return False
        if self.fecha_fin and hoy > self.fecha_fin:
            return False
        return True

    def to_dict(self):
        return {
            "id": self.id,
            "etiqueta": self.etiqueta,
            "titulo": self.titulo,
            "descripcion": self.descripcion,
            "imagen_url": self.imagen_url,
            "boton_texto": self.boton_texto,
            "boton_link": self.boton_link,
            "producto_id": self.producto_id,
            "producto": {
                "id": self.producto.id,
                "nombre": self.producto.nombre,
                "imagen_url": self.producto.imagen_principal,
                "precio": float(self.producto.precio),
                "precio_final": self.producto.precio_final,
            } if self.producto else None,
            "fecha_inicio": self.fecha_inicio.isoformat() if self.fecha_inicio else None,
            "fecha_fin": self.fecha_fin.isoformat() if self.fecha_fin else None,
            "activo": self.activo,
            "vigente": self.vigente,
            "orden": self.orden,
        }

    def __repr__(self):
        return f"<Promocion {self.titulo}>"
