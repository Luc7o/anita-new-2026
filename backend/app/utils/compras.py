"""
Lógica de compras a proveedores: registrar una compra (sube el stock y deja su
movimiento en el kardex) y anularla (revierte el stock si todavía alcanza).

Las dos funciones no hacen commit: lo hace quien las llama, así el stock, el
kardex y la compra se guardan juntos o no se guarda nada.
"""
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from sqlalchemy import text

from app.extensions import db
from app.models import Categoria, Compra, DetalleCompra, MovimientoStock, Producto, Proveedor, ProveedorProducto, VarianteProducto
from app.utils.sku import asignar_sku_si_falta
from app.utils.stock import _stock_actual

MAX_ITEMS = 100
MAX_CANTIDAD = 100000
MAX_COSTO = Decimal("99999999.99")
MAX_NUEVOS = 20       # productos nuevos que se pueden dar de alta en una sola compra
MAX_OPCIONES = 30     # tallas o colores de un producto nuevo
CENTAVO = Decimal("0.01")


class ErrorCompra(Exception):
    """Error de validación o de regla de negocio, con un mensaje apto para mostrar."""

    def __init__(self, mensaje, status=400):
        super().__init__(mensaje)
        self.mensaje = mensaje
        self.status = status


def _entero(valor, campo, minimo, maximo):
    try:
        if isinstance(valor, bool) or (isinstance(valor, float) and not valor.is_integer()):
            raise ValueError
        n = int(valor)
    except (TypeError, ValueError):
        raise ErrorCompra(f"{campo} no es un número entero válido")
    if n < minimo or n > maximo:
        raise ErrorCompra(f"{campo} debe estar entre {minimo} y {maximo}")
    return n


def _costo(valor):
    try:
        if isinstance(valor, bool):
            raise InvalidOperation
        c = Decimal(str(valor)).quantize(CENTAVO, rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError, TypeError):
        raise ErrorCompra("El costo unitario no es un número válido")
    if c < 0 or c > MAX_COSTO:
        raise ErrorCompra("El costo unitario no puede ser negativo")
    return c


def _etiqueta_variante(talla, color):
    partes = [p for p in (f"talla {talla}" if talla else None, color or None) if p]
    return " (" + ", ".join(partes) + ")" if partes else ""


def _validar_cabecera(data):
    proveedor_id = _entero(data.get("proveedor_id"), "El proveedor", 1, 2**31 - 1) if data.get("proveedor_id") else None
    if not proveedor_id:
        raise ErrorCompra("Elige el proveedor de la compra")
    proveedor = db.session.get(Proveedor, proveedor_id)
    if not proveedor:
        raise ErrorCompra("El proveedor no existe")
    if not proveedor.activo:
        raise ErrorCompra("El proveedor está desactivado")

    tipo = (str(data.get("tipo_documento") or "")).strip().lower() or None
    if tipo and tipo not in Compra.TIPOS_DOCUMENTO:
        raise ErrorCompra("Tipo de documento no válido")

    numero_doc = (str(data.get("numero_documento") or "")).strip() or None
    if numero_doc and len(numero_doc) > 40:
        raise ErrorCompra("El número de documento es demasiado largo (máximo 40 caracteres)")

    fecha_txt = data.get("fecha_compra")
    if fecha_txt:
        try:
            fecha = datetime.strptime(str(fecha_txt)[:10], "%Y-%m-%d").date()
        except ValueError:
            raise ErrorCompra("La fecha de la compra no es válida")
        if fecha > date.today() + timedelta(days=1):
            raise ErrorCompra("La fecha de la compra no puede ser futura")
    else:
        fecha = date.today()

    notas = (str(data.get("notas") or "")).strip() or None
    if notas and len(notas) > 1000:
        raise ErrorCompra("Las notas son demasiado largas (máximo 1000 caracteres)")

    # El mismo documento de un proveedor no se registra dos veces: duplicaría el
    # ingreso de stock. Una compra anulada no cuenta (se puede volver a registrar).
    # La base también lo exige (migración 059): esta revisión solo da el mensaje claro.
    if tipo and numero_doc:
        repetida = Compra.query.filter(
            Compra.proveedor_id == proveedor.id,
            Compra.tipo_documento == tipo,
            Compra.numero_documento == numero_doc,
            Compra.estado == "recibida",
        ).first()
        if repetida:
            raise ErrorCompra(
                f"Ya registraste el documento {numero_doc} de este proveedor (compra #{repetida.id}). "
                "Si fue un error, anula esa compra y vuelve a registrarla."
            )

    return proveedor, tipo, numero_doc, fecha, notas


def _textos(valor, que, nombre):
    """Lista de tallas o colores escrita a mano: sin vacíos ni repetidos."""
    if valor in (None, ""):
        return []
    if not isinstance(valor, list):
        raise ErrorCompra(f"Las {que} de {nombre} no son válidas")
    salida, vistos = [], set()
    for v in valor:
        t = " ".join(str(v or "").split())[:30]
        if t and t.lower() not in vistos:
            vistos.add(t.lower())
            salida.append(t)
    if len(salida) > MAX_OPCIONES:
        raise ErrorCompra(f"{nombre} admite hasta {MAX_OPCIONES} {que}")
    return salida


def _clave(talla, color):
    return (" ".join(str(talla or "").split()).lower(), " ".join(str(color or "").split()).lower())


def _crear_productos_nuevos(raws):
    """
    Da de alta los productos que llegan por primera vez en esta compra. Solo se pide lo que se
    sabe al recibir la mercadería (nombre, categoría y, si tiene, tallas y colores). Quedan
    ocultos en la tienda y con precio 0 hasta que alguien les ponga precio y fotos en Catálogo:
    la bandeja del Inicio los muestra como pendientes («por completar»).
    Devuelve {ref: (producto, {(talla, color): variante})}.
    """
    if raws in (None, []):
        return {}
    if not isinstance(raws, list):
        raise ErrorCompra("Los productos nuevos no son válidos")
    if len(raws) > MAX_NUEVOS:
        raise ErrorCompra(f"Una compra admite hasta {MAX_NUEVOS} productos nuevos")

    creados = {}
    for i, raw in enumerate(raws, start=1):
        if not isinstance(raw, dict):
            raise ErrorCompra(f"El producto nuevo {i} no es válido")
        ref = str(raw.get("ref") or "").strip()
        if not ref or ref in creados:
            raise ErrorCompra(f"El producto nuevo {i} no es válido")
        nombre = " ".join(str(raw.get("nombre") or "").split())[:150]
        if len(nombre) < 2:
            raise ErrorCompra("Escribe el nombre del producto nuevo")
        if not raw.get("categoria_id"):
            raise ErrorCompra(f"Elige la categoría de {nombre}")
        categoria_id = _entero(raw.get("categoria_id"), f"La categoría de {nombre}", 1, 2**31 - 1)
        if not db.session.get(Categoria, categoria_id):
            raise ErrorCompra(f"La categoría de {nombre} no existe")
        tallas = _textos(raw.get("tallas"), "tallas", nombre)
        colores = _textos(raw.get("colores"), "colores", nombre)

        producto = Producto(
            nombre=nombre, descripcion="", precio=Decimal("0"), categoria_id=categoria_id,
            activo=False, es_nuevo=True,
        )
        db.session.add(producto)
        db.session.flush()
        asignar_sku_si_falta(producto)

        variantes = {}
        for t in tallas or [None]:
            for c in colores or [None]:
                v = VarianteProducto(producto_id=producto.id, talla=t, color=c, stock=0)
                db.session.add(v)
                variantes[_clave(t, c)] = v
        db.session.flush()
        creados[ref] = (producto, variantes)
    return creados


def _validar_items(items_raw, nuevos=None):
    if not isinstance(items_raw, list) or not items_raw:
        raise ErrorCompra("Agrega al menos un producto a la compra")
    if len(items_raw) > MAX_ITEMS:
        raise ErrorCompra(f"Una compra admite hasta {MAX_ITEMS} líneas")

    items = []
    for i, raw in enumerate(items_raw, start=1):
        if not isinstance(raw, dict):
            raise ErrorCompra(f"La línea {i} no es válida")
        if raw.get("nuevo") is not None:
            producto, variantes = (nuevos or {}).get(str(raw["nuevo"]), (None, None))
            if not producto:
                raise ErrorCompra(f"El producto nuevo de la línea {i} no es válido")
            variante = variantes.get(_clave(raw.get("talla"), raw.get("color")))
            if not variante:
                raise ErrorCompra(f"La talla o el color de la línea {i} no son de {producto.nombre}")
            items.append({
                "producto": producto,
                "variante": variante,
                "cantidad": _entero(raw.get("cantidad"), f"La cantidad de la línea {i}", 1, MAX_CANTIDAD),
                "costo": _costo(raw.get("costo_unitario")),
            })
            continue
        producto_id = _entero(raw.get("producto_id"), f"Producto de la línea {i}", 1, 2**31 - 1)
        producto = db.session.get(Producto, producto_id)
        if not producto:
            raise ErrorCompra(f"El producto de la línea {i} no existe")

        if producto.usa_variantes:
            if not raw.get("variante_id"):
                raise ErrorCompra(f"Elige talla y color de {producto.nombre} (línea {i})")
            vid = _entero(raw.get("variante_id"), f"Variante de la línea {i}", 1, 2**31 - 1)
            variante = db.session.get(VarianteProducto, vid)
            if not variante or variante.producto_id != producto.id:
                raise ErrorCompra(f"La variante de la línea {i} no pertenece a {producto.nombre}")
        elif raw.get("variante_id"):
            raise ErrorCompra(f"{producto.nombre} no maneja tallas ni colores (línea {i})")
        else:
            variante = producto.variante_unica  # producto simple: su única variante

        items.append({
            "producto": producto,
            "variante": variante,
            "cantidad": _entero(raw.get("cantidad"), f"La cantidad de la línea {i}", 1, MAX_CANTIDAD),
            "costo": _costo(raw.get("costo_unitario")),
        })
    return items


def _costo_promedio_nuevo(producto_id, cantidad, costo):
    """
    Costo promedio ponderado: mezcla lo que ya hay en stock (al costo promedio
    que tenía) con lo que entra (al costo de esta compra). Bloquea la fila del
    producto para que dos compras simultáneas no se pisen.
    """
    fila = db.session.execute(
        text("SELECT costo_promedio FROM productos WHERE id = :pid FOR UPDATE"),
        {"pid": producto_id},
    ).first()
    stock_total = int(db.session.execute(
        text("SELECT COALESCE(SUM(stock), 0) FROM variantes_producto WHERE producto_id = :pid"),
        {"pid": producto_id},
    ).scalar())

    if fila.costo_promedio is not None and stock_total > 0:
        nuevo = (Decimal(stock_total) * Decimal(fila.costo_promedio) + Decimal(cantidad) * costo) / Decimal(stock_total + cantidad)
    else:
        nuevo = costo
    return nuevo.quantize(CENTAVO, rounding=ROUND_HALF_UP)


def registrar_compra(data, usuario_id):
    """Valida y registra una compra. Devuelve la Compra (sin commit). Lanza ErrorCompra."""
    proveedor, tipo, numero_doc, fecha, notas = _validar_cabecera(data)
    # Si algo de abajo falla, quien llama hace rollback y estos productos tampoco quedan.
    nuevos = _crear_productos_nuevos(data.get("productos_nuevos"))
    items = _validar_items(data.get("items"), nuevos)
    if nuevos and {id(p) for p, _ in nuevos.values()} - {id(it["producto"]) for it in items}:
        raise ErrorCompra("Escribe cuántas unidades llegaron de cada producto nuevo, o quítalo de la compra")

    compra = Compra(
        proveedor_id=proveedor.id, tipo_documento=tipo, numero_documento=numero_doc,
        fecha_compra=fecha, notas=notas, usuario_id=usuario_id, estado="recibida",
        total=sum((it["costo"] * it["cantidad"] for it in items), Decimal("0")),
    )
    db.session.add(compra)
    db.session.flush()

    # Siempre en el mismo orden, así dos compras simultáneas no se traban entre sí.
    items.sort(key=lambda it: (it["producto"].id, it["variante"].id if it["variante"] else 0))

    for it in items:
        producto, variante, cantidad, costo = it["producto"], it["variante"], it["cantidad"], it["costo"]

        nuevo_costo = _costo_promedio_nuevo(producto.id, cantidad, costo)

        db.session.execute(
            text("UPDATE variantes_producto SET stock = stock + :c WHERE id = :vid AND producto_id = :pid"),
            {"c": cantidad, "vid": variante.id, "pid": producto.id},
        )
        db.session.execute(
            text("UPDATE productos SET costo_promedio = :v WHERE id = :pid"),
            {"v": nuevo_costo, "pid": producto.id},
        )

        stock_despues = _stock_actual(variante.id)

        db.session.add(DetalleCompra(
            compra_id=compra.id, producto_id=producto.id,
            variante_id=variante.id,
            talla=variante.talla,
            color=variante.color,
            cantidad=cantidad, costo_unitario=costo, subtotal=costo * cantidad,
        ))
        db.session.add(MovimientoStock(
            variante_id=variante.id,
            producto_id=producto.id,
            tipo="ingreso_compra",
            cantidad=cantidad,
            usuario_id=usuario_id,
            motivo=f"Compra {compra.numero}",
            stock_antes=(stock_despues - cantidad) if stock_despues is not None else None,
            stock_despues=stock_despues,
            costo_unitario=costo,
            proveedor_id=proveedor.id,
            compra_id=compra.id,
        ))

    # Lo nuevo queda en el surtido del proveedor, con lo que costó: en la próxima compra sale
    # en «De este proveedor» y con el costo sugerido.
    costos = {}
    for it in items:
        costos.setdefault(it["producto"].id, it["costo"])
    for producto, _ in nuevos.values():
        db.session.add(ProveedorProducto(
            proveedor_id=proveedor.id, producto_id=producto.id, precio_compra=costos[producto.id], activo=True,
        ))

    db.session.flush()
    return compra


def anular_compra(compra, usuario_id, motivo):
    """
    Anula una compra y descuenta lo que ingresó. Solo se puede si el stock de
    cada línea todavía alcanza (si ya se vendió parte de esa mercadería, hay
    que corregirla con un ajuste, no anulando). Lanza ErrorCompra.

    El costo promedio del producto no se recalcula al anular.
    """
    motivo = (motivo or "").strip()
    if len(motivo) < 3:
        raise ErrorCompra("Escribe el motivo de la anulación")
    if len(motivo) > 200:
        raise ErrorCompra("El motivo es demasiado largo (máximo 200 caracteres)")
    if compra.estado == "anulada":
        raise ErrorCompra("Esta compra ya está anulada", status=409)

    detalles = sorted(compra.detalles, key=lambda d: (d.producto_id, d.variante_id or 0))
    for d in detalles:
        producto = db.session.get(Producto, d.producto_id)
        variante_id = d.variante_id
        if variante_id is None:
            variante = producto.variante_para(d.talla, d.color)
            variante_id = variante.id if variante else None
            if variante_id is None:
                raise ErrorCompra(
                    f"No se puede anular: la variante{_etiqueta_variante(d.talla, d.color)} de "
                    f"{producto.nombre} ya no existe.", status=409,
                )

        resultado = db.session.execute(
            text("UPDATE variantes_producto SET stock = stock - :c WHERE id = :vid AND stock >= :c"),
            {"c": d.cantidad, "vid": variante_id},
        )
        if resultado.rowcount == 0:
            actual = _stock_actual(variante_id)
            raise ErrorCompra(
                f"No se puede anular: de {producto.nombre}{_etiqueta_variante(d.talla, d.color)} ingresaron "
                f"{d.cantidad} unidades y ahora solo quedan {actual}. Ya se vendió parte de esa mercadería, "
                f"corrígelo con un ajuste de stock.", status=409,
            )

        stock_despues = _stock_actual(variante_id)
        db.session.add(MovimientoStock(
            variante_id=variante_id,
            producto_id=d.producto_id,
            tipo="anulacion_compra",
            cantidad=-d.cantidad,
            usuario_id=usuario_id,
            motivo=f"Anulación de {compra.numero}: {motivo}"[:255],
            stock_antes=(stock_despues + d.cantidad) if stock_despues is not None else None,
            stock_despues=stock_despues,
            costo_unitario=d.costo_unitario,
            proveedor_id=compra.proveedor_id,
            compra_id=compra.id,
        ))

    compra.estado = "anulada"
    compra.anulada_por = usuario_id
    compra.fecha_anulacion = datetime.utcnow()
    compra.motivo_anulacion = motivo
    db.session.flush()
