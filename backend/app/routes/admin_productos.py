from flask import Blueprint, request, jsonify, g
from sqlalchemy.orm import joinedload, selectinload
from sqlalchemy.exc import IntegrityError
from sqlalchemy import or_, case
from app.extensions import db
from app.models.producto import GENEROS
from app.models import Producto, Categoria, ImagenProducto, VarianteProducto
from app.utils.decorators import requiere_roles
from app.roles import PUEDE_VER_PRODUCTOS, PUEDE_GESTIONAR_PRODUCTOS, PUEDE_GESTIONAR_STOCK
from app.utils.sku import asignar_sku_si_falta
from app.utils.stock import foto_stock, registrar_cambios_de_stock
from app.utils.busqueda import contiene
from app.utils.codigo_barras import codigo_de_variante, variante_id_de_codigo

bp = Blueprint("admin_productos", __name__, url_prefix="/api/admin/productos")

MINIMO_IMAGENES = 4

# Campos que Almacén SÍ puede tocar en el PUT de un producto (todo lo demás
# — precio, nombre, categoría, imágenes, etc. — es exclusivo de quien
# gestiona el producto completo, no solo su stock).
CAMPOS_PERMITIDOS_SOLO_STOCK = {"stock", "stock_original", "tallas", "colores", "variantes", "motivo_stock"}

MOTIVO_STOCK_POR_DEFECTO = "Edición de stock desde Productos"


def _validar_imagenes(imagenes):
    if not isinstance(imagenes, list) or len(imagenes) < MINIMO_IMAGENES:
        return f"El producto necesita al menos {MINIMO_IMAGENES} imágenes"
    for img in imagenes:
        if not img.get("url"):
            return "Una de las imágenes no tiene URL"
    return None


def _falta_para_publicar(producto):
    """Un producto dado de alta desde una compra llega sin precio ni fotos: no se publica así."""
    try:
        precio = float(producto.precio or 0)
    except (TypeError, ValueError):
        precio = 0
    if precio <= 0:
        return "Ponle precio antes de mostrarlo en la tienda"
    if ImagenProducto.query.filter_by(producto_id=producto.id).count() < MINIMO_IMAGENES:
        return f"Sube al menos {MINIMO_IMAGENES} fotos antes de mostrarlo en la tienda"
    return None


def _guardar_imagenes(producto, imagenes):
    ImagenProducto.query.filter_by(producto_id=producto.id).delete()
    for i, img in enumerate(imagenes):
        db.session.add(ImagenProducto(
            producto_id=producto.id,
            url=img["url"],
            color=img.get("color") or None,
            orden=i,
        ))


def _validar_precio_stock(data):
    if "precio" in data and data["precio"] not in (None, ""):
        try:
            if float(data["precio"]) < 0:
                return "El precio no puede ser negativo"
        except (TypeError, ValueError):
            return "El precio no es un número válido"

    if data.get("precio_oferta") not in (None, ""):
        try:
            oferta = float(data["precio_oferta"])
        except (TypeError, ValueError):
            return "El precio de oferta no es un número válido"
        if oferta < 0:
            return "El precio de oferta no puede ser negativo"
        precio_actual = data.get("precio")
        if precio_actual not in (None, "") and oferta >= float(precio_actual):
            return "El precio de oferta debe ser menor al precio normal"

    if "stock" in data and data["stock"] not in (None, ""):
        try:
            if int(data["stock"]) < 0:
                return "El stock no puede ser negativo"
        except (TypeError, ValueError):
            return "El stock no es un número válido"

    return None


def _combos_esperados(tallas, colores):
    """Calcula qué combinaciones de talla/color debería tener el producto."""
    if tallas and colores:
        return {(t, c) for t in tallas for c in colores}
    if tallas:
        return {(t, "") for t in tallas}
    if colores:
        return {("", c) for c in colores}
    return set()


def _validar_variantes(tallas, colores, variantes):
    """
    Si el producto tiene tallas y/o colores, exige que venga el stock de
    CADA combinación posible — ni una de más, ni una de menos.
    Si no tiene tallas ni colores, no debería mandarse ninguna variante
    (ese producto usa el campo "stock" simple, que se guarda en su única variante).
    """
    combos_esperados = _combos_esperados(tallas, colores)

    if not combos_esperados:
        return None  # producto simple, no necesita variantes

    if not isinstance(variantes, list) or len(variantes) == 0:
        return "Este producto tiene tallas y/o colores: define el stock de cada combinación"

    combos_recibidos = set()
    for v in variantes:
        if not isinstance(v.get("stock"), int) or v["stock"] < 0:
            return "El stock de cada variante debe ser un número entero mayor o igual a 0"
        combos_recibidos.add((v.get("talla") or "", v.get("color") or ""))

    if combos_recibidos != combos_esperados:
        return "Las variantes no coinciden con las tallas/colores del producto — revisa que estén todas"

    return None


def _stock_simple(data):
    """El "stock" suelto que manda el panel para un producto sin tallas ni colores
    (None si no lo mandó)."""
    valor = data.get("stock")
    return None if valor in (None, "") else int(valor)


MENSAJE_STOCK_CAMBIO = (
    "Mientras editabas se vendieron unidades de este producto y el stock que pusiste ya no "
    "alcanza. Cierra el formulario, vuelve a abrirlo y revisa el stock."
)


def _entero_o_none(valor):
    try:
        return int(valor) if valor not in (None, "") else None
    except (TypeError, ValueError):
        return None


def _aplicar_ventas_concurrentes(data, stock_actual):
    """
    El formulario del panel manda, junto con el stock nuevo, el stock que mostraba al abrirse
    (`stock_original`, por producto simple o por variante). Si mientras tanto hubo ventas, el
    stock de la base ya es menor: escribir el valor del formulario tal cual crearía unidades
    fantasma. Por eso se aplica solo la DIFERENCIA que pidió el admin sobre el stock actual:

        stock_nuevo = stock_actual + (stock_del_formulario - stock_original)

    `stock_actual` es foto_stock() con las variantes ya bloqueadas. Modifica `data` en el
    lugar. Devuelve un mensaje de error si el resultado quedaría negativo, o None.
    Un cliente que no manda stock_original (versión vieja del panel) sigue funcionando igual.
    """
    original = _entero_o_none(data.get("stock_original"))
    if original is not None and data.get("stock") not in (None, ""):
        actual = stock_actual.get(("", ""))
        if actual is not None:
            nuevo = actual + (int(data["stock"]) - original)
            if nuevo < 0:
                return MENSAJE_STOCK_CAMBIO
            data["stock"] = nuevo

    for v in data.get("variantes") or []:
        original = _entero_o_none(v.get("stock_original"))
        clave = (v.get("talla") or "", v.get("color") or "")
        if original is None or clave not in stock_actual or not isinstance(v.get("stock"), int):
            continue
        nuevo = stock_actual[clave] + (v["stock"] - original)
        if nuevo < 0:
            return MENSAJE_STOCK_CAMBIO
        v["stock"] = nuevo
    return None


def _guardar_variantes(producto, tallas, colores, variantes, stock_simple=None):
    """
    Sincroniza las variantes del producto con las recibidas, ACTUALIZANDO las
    que ya existen (misma talla+color) en vez de borrarlas y recrearlas.
    Todo producto queda con al menos una variante: uno sin tallas ni colores tiene
    una sola, sin talla ni color, con `stock_simple` como stock.

    Antes se borraban todas y se volvían a crear en cada guardado: eso les
    cambiaba el id y dejaba en NULL la referencia de cada pedido y de cada
    movimiento de stock anterior. Con el kardex hace falta que el id de una
    variante se conserve mientras la variante exista.
    """
    existentes = {
        (v.talla or "", v.color or ""): v
        for v in VarianteProducto.query.filter_by(producto_id=producto.id).all()
    }

    if not _combos_esperados(tallas, colores):
        # Producto simple: una única variante sin talla ni color. Si antes tenía tallas
        # o colores, esas variantes se eliminan.
        unica = existentes.pop(("", ""), None)
        for v in existentes.values():
            db.session.delete(v)
        if unica is None:
            db.session.add(VarianteProducto(producto_id=producto.id, stock=stock_simple or 0))
        elif stock_simple is not None:
            unica.stock = stock_simple
        return

    claves_recibidas = set()
    for v in variantes:
        clave = (v.get("talla") or "", v.get("color") or "")
        claves_recibidas.add(clave)
        if clave in existentes:
            existentes[clave].stock = v["stock"]
        else:
            db.session.add(VarianteProducto(
                producto_id=producto.id,
                talla=clave[0],
                color=clave[1],
                stock=v["stock"],
            ))

    for clave, variante in existentes.items():
        if clave not in claves_recibidas:
            db.session.delete(variante)


@bp.get("")
@requiere_roles(*PUEDE_VER_PRODUCTOS)
def listar():
    query = Producto.query.options(
        joinedload(Producto.categoria),
        selectinload(Producto.imagenes),
        selectinload(Producto.variantes),
        selectinload(Producto.resenas),
    )

    categoria_slug = request.args.get("categoria")
    if categoria_slug:
        query = query.join(Categoria).filter(Categoria.slug == categoria_slug)

    activo_param = request.args.get("activo")
    if activo_param in ("true", "false"):
        query = query.filter(Producto.activo == (activo_param == "true"))

    busqueda = (request.args.get("q") or "")[:100] or None
    if busqueda:
        # Busca por nombre o por código SKU (parcial, sin distinguir mayúsculas)
        query = query.filter(or_(
            contiene(Producto.nombre, f"%{busqueda}%"),
            Producto.sku.ilike(f"%{busqueda}%"),
        ))

    orden = request.args.get("orden")
    if busqueda and not orden:
        # Una coincidencia exacta de SKU va primero (lectores de código / tecleo rápido)
        query = query.order_by(
            case((Producto.sku.ilike(busqueda), 0), else_=1),
            Producto.nombre.asc(),
        )
    elif orden == "precio_asc":
        query = query.order_by(Producto.precio.asc())
    elif orden == "precio_desc":
        query = query.order_by(Producto.precio.desc())
    elif orden == "nombre":
        query = query.order_by(Producto.nombre.asc())
    else:
        query = query.order_by(Producto.fecha_creacion.desc())

    pagina = max(request.args.get("pagina", 1, type=int) or 1, 1)
    por_pagina = min(max(request.args.get("por_pagina", 20, type=int) or 20, 1), 100)
    paginado = query.paginate(page=pagina, per_page=por_pagina, error_out=False)

    return jsonify({
        "productos": [
            {
                **p.to_dict(resumen=True), "sku": p.sku, "variantes": p.variantes_lista, "estado_stock": p.estado_stock,
                "codigo_barras": codigo_de_variante(p.variante_unica.id) if p.variante_unica else None,
            }
            for p in paginado.items
        ],
        "total": paginado.total,
        "paginas": paginado.pages,
        "pagina_actual": paginado.page,
    })


@bp.get("/codigo/<codigo>")
@requiere_roles(*PUEDE_VER_PRODUCTOS)
def por_codigo(codigo):
    """
    Producto y variante de un código de barras de la tienda (lo que manda el lector al
    escanear la etiqueta). Devuelve el producto como la lista del panel, más la talla y el
    color de esa etiqueta.
    """
    variante_id = variante_id_de_codigo(codigo)
    variante = db.session.get(VarianteProducto, variante_id) if variante_id else None
    if not variante:
        return jsonify({"error": "Ese código no es de ningún producto de la tienda"}), 404
    p = variante.producto
    return jsonify({
        "producto": {**p.to_dict(resumen=True), "sku": p.sku, "variantes": p.variantes_lista, "estado_stock": p.estado_stock},
        "talla": variante.talla,
        "color": variante.color,
        "stock": variante.stock,
    })


@bp.get("/<int:producto_id>")
@requiere_roles(*PUEDE_VER_PRODUCTOS)
def detalle(producto_id):
    producto = Producto.query.get_or_404(producto_id)
    return jsonify(producto.to_dict())


@bp.post("")
@requiere_roles(*PUEDE_GESTIONAR_PRODUCTOS)
def crear():
    data = request.get_json(force=True) or {}

    campos_requeridos = ["nombre", "precio", "categoria_id"]
    faltantes = [c for c in campos_requeridos if data.get(c) in (None, "")]
    if faltantes:
        return jsonify({"error": f"Faltan campos: {', '.join(faltantes)}"}), 400

    if not Categoria.query.get(data["categoria_id"]):
        return jsonify({"error": "Categoría no válida"}), 400

    error_precio = _validar_precio_stock(data)
    if error_precio:
        return jsonify({"error": error_precio}), 400

    error_imagenes = _validar_imagenes(data.get("imagenes"))
    if error_imagenes:
        return jsonify({"error": error_imagenes}), 400

    if (data.get("genero") or None) not in (None, *GENEROS):
        return jsonify({"error": "Género no válido"}), 400

    tallas = data.get("tallas") or []
    colores = data.get("colores") or []
    error_variantes = _validar_variantes(tallas, colores, data.get("variantes"))
    if error_variantes:
        return jsonify({"error": error_variantes}), 400

    producto = Producto(
        nombre=data["nombre"],
        descripcion=data.get("descripcion", ""),
        precio=data["precio"],
        precio_oferta=data.get("precio_oferta") or None,
        categoria_id=data["categoria_id"],
        destacado=bool(data.get("destacado", False)),
        es_nuevo=bool(data.get("es_nuevo", True)),
        genero=data.get("genero") or None,
        activo=bool(data.get("activo", True)),
    )
    db.session.add(producto)

    try:
        db.session.flush()  # para tener producto.id antes de guardar imágenes/variantes y generar el SKU
        asignar_sku_si_falta(producto)
        db.session.flush()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "No se pudo generar un SKU único, intenta de nuevo"}), 409

    _guardar_imagenes(producto, data["imagenes"])
    _guardar_variantes(producto, tallas, colores, data.get("variantes") or [], stock_simple=_stock_simple(data))

    # Kardex: lo que se carga al crear el producto es su stock inicial.
    registrar_cambios_de_stock(
        producto, {}, usuario_id=g.usuario.id,
        motivo="Stock inicial al crear el producto", tipo="stock_inicial",
    )

    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "No se pudo generar un SKU único, intenta de nuevo"}), 409

    return jsonify(producto.to_dict()), 201


@bp.put("/<int:producto_id>")
@requiere_roles(*PUEDE_GESTIONAR_STOCK)
def actualizar(producto_id):
    producto = Producto.query.get_or_404(producto_id)
    data = request.get_json(force=True) or {}

    # Almacén (que no está en PUEDE_GESTIONAR_PRODUCTOS) solo puede tocar
    # stock/variantes por esta vía — si manda cualquier otro campo (precio,
    # nombre, categoría, imágenes, etc.), se rechaza la petición completa
    # para no dejarle editar nada del producto en sí.
    if g.usuario.rol not in PUEDE_GESTIONAR_PRODUCTOS:
        campos_no_permitidos = set(data.keys()) - CAMPOS_PERMITIDOS_SOLO_STOCK
        if campos_no_permitidos:
            return jsonify({
                "error": (
                    "Tu rol solo puede actualizar el stock de este producto, no "
                    f"estos campos: {', '.join(sorted(campos_no_permitidos))}"
                )
            }), 403

    if "categoria_id" in data and not Categoria.query.get(data["categoria_id"]):
        return jsonify({"error": "Categoría no válida"}), 400

    error_precio = _validar_precio_stock(data)
    if error_precio:
        return jsonify({"error": error_precio}), 400
    if "genero" in data and (data["genero"] or None) not in (None, *GENEROS):
        return jsonify({"error": "Género no válido"}), 400

    # Bloquea las variantes del producto hasta el commit: una compra que llegue ahora espera a
    # que termine esta edición (y viceversa), así el stock leído abajo es el real.
    # of=VarianteProducto: la talla y el color se cargan con LEFT JOIN y PostgreSQL no deja
    # bloquear esas tablas; se bloquean solo las filas de variantes.
    db.session.query(VarianteProducto).filter_by(producto_id=producto.id).with_for_update(
        of=VarianteProducto
    ).populate_existing().all()
    db.session.expire(producto, ["variantes"])

    # Foto del stock ANTES de aplicar cualquier cambio, para registrar en el
    # kardex solo lo que realmente cambió.
    stock_antes = foto_stock(producto)
    estaba_activo = producto.activo

    error_concurrencia = _aplicar_ventas_concurrentes(data, stock_antes)
    if error_concurrencia:
        db.session.rollback()
        return jsonify({"error": error_concurrencia, "code": "stock_cambio"}), 409

    campos_directos = [
        "nombre", "descripcion", "precio", "precio_oferta",
        "categoria_id", "destacado", "es_nuevo", "genero", "activo",
    ]
    for campo in campos_directos:
        if campo in data:
            setattr(producto, campo, data[campo] if data[campo] != "" else None)

    # El SKU no se edita a mano (cambiarlo rompería referencias en proveedores
    # y reportes). Si es un producto antiguo sin SKU, se le genera uno ahora.
    asignar_sku_si_falta(producto)

    tallas = data["tallas"] if "tallas" in data else producto.tallas_lista
    colores = data["colores"] if "colores" in data else producto.colores_lista

    # tallas/colores ya no se guardan en producto (columna redundante):
    # se derivan de las variantes reales, que es lo que _guardar_variantes
    # de abajo va a crear/actualizar.
    # Si cambian tallas/colores, o si mandan variantes explícitamente, revalidamos
    if "tallas" in data or "colores" in data or "variantes" in data:
        error_variantes = _validar_variantes(tallas, colores, data.get("variantes"))
        if error_variantes:
            return jsonify({"error": error_variantes}), 400
        _guardar_variantes(producto, tallas, colores, data.get("variantes") or [], stock_simple=_stock_simple(data))
    elif "stock" in data and not producto.usa_variantes:
        # Producto simple: su stock vive en su única variante
        producto.variante_unica.stock = _stock_simple(data) or 0

    if "imagenes" in data:
        error_imagenes = _validar_imagenes(data["imagenes"])
        if error_imagenes:
            return jsonify({"error": error_imagenes}), 400
        _guardar_imagenes(producto, data["imagenes"])

    if producto.activo and not estaba_activo:
        db.session.flush()
        falta = _falta_para_publicar(producto)
        if falta:
            db.session.rollback()
            return jsonify({"error": falta}), 400

    motivo = (str(data.get("motivo_stock") or "").strip()[:255]) or MOTIVO_STOCK_POR_DEFECTO
    registrar_cambios_de_stock(
        producto, stock_antes, usuario_id=g.usuario.id, motivo=motivo, tipo="ajuste_manual",
    )

    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "No se pudo guardar el producto: el SKU generado ya existe, intenta de nuevo"}), 409

    return jsonify(producto.to_dict())


@bp.patch("/<int:producto_id>/activo")
@requiere_roles(*PUEDE_GESTIONAR_PRODUCTOS)
def cambiar_activo(producto_id):
    """Activa o desactiva un producto (visible o no en la tienda)."""
    producto = Producto.query.get_or_404(producto_id)
    data = request.get_json(force=True) or {}
    if not isinstance(data.get("activo"), bool):
        return jsonify({"error": "Indica si el producto debe quedar activo (true/false)"}), 400
    if data["activo"] and not producto.activo:
        falta = _falta_para_publicar(producto)
        if falta:
            return jsonify({"error": falta}), 400
    producto.activo = data["activo"]
    db.session.commit()
    return jsonify({
        "mensaje": "Producto activado" if producto.activo else "Producto desactivado",
        "activo": producto.activo,
    })
