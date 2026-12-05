"""
Código de barras de cada variante (talla y color) de un producto, en formato EAN-13.

No se guarda: se calcula del id de la variante, que no cambia mientras la variante exista
(ver _guardar_variantes). Empieza con "20", el rango que GS1 reserva para uso interno de
una tienda, así no choca con el código de fábrica de ningún producto:

    20 + id de la variante en 10 dígitos + dígito de control

Un producto simple (sin tallas ni colores) tiene una única variante y por lo tanto un
único código. La misma cuenta está en frontend/src/utils/codigoBarras.js.
"""
import re

PREFIJO = "20"


def digito_control(doce):
    """Dígito de control EAN-13 de los 12 primeros dígitos."""
    suma = sum(int(d) * (3 if i % 2 else 1) for i, d in enumerate(doce))
    return str((10 - suma % 10) % 10)


def codigo_de_variante(variante_id):
    if not variante_id:
        return None
    doce = f"{PREFIJO}{int(variante_id):010d}"
    return doce + digito_control(doce)


def variante_id_de_codigo(codigo):
    """El id de variante de un código de la tienda, o None si no es uno válido."""
    codigo = re.sub(r"\s+", "", str(codigo or ""))
    if not re.fullmatch(r"\d{13}", codigo) or not codigo.startswith(PREFIJO):
        return None
    if digito_control(codigo[:12]) != codigo[12]:
        return None
    variante_id = int(codigo[2:12])
    return variante_id or None
