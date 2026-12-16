from sqlalchemy import func

# Letras con tilde (y ñ, ç) y su versión sin tilde, en el mismo orden. Se usa translate de
# PostgreSQL en vez de la extensión unaccent, que no está instalada en todas las bases.
CON_TILDE = "áàäâãéèëêíìïîóòöôõúùüûñçÁÀÄÂÃÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇ"
SIN_TILDE = "aaaaaeeeeiiiiooooouuuuncaaaaaeeeeiiiiooooouuuunc"


def sin_tildes(valor):
    """Texto en minúsculas y sin tildes, calculado en la base."""
    return func.lower(func.translate(func.coalesce(valor, ""), CON_TILDE, SIN_TILDE))


def contiene(columna, patron, escape=None):
    """Búsqueda de texto que ignora mayúsculas Y tildes ("cinturon" encuentra "Cinturón")."""
    return sin_tildes(columna).like(sin_tildes(patron), escape=escape)
