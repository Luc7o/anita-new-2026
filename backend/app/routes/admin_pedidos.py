import re
from datetime import datetime, timedelta
from flask import Blueprint, request, jsonify, g
from sqlalchemy.orm import selectinload, joinedload
from app.extensions import db, limiter
from app.models import (
    Pedido, DetallePedido, Usuario, Producto, Categoria, EventoAnalitica,
    ItemCarrito, HistorialEstadoPedido, MovimientoStock, PromocionUso,
    LatenciaRequest, UbigeoDistrito,
)
from app.utils.decorators import requiere_roles
from app.roles import (
    PUEDE_VER_PEDIDOS,
    PUEDE_GESTIONAR_PEDIDOS,
    PUEDE_VER_DASHBOARD,
    PUEDE_VER_DASHBOARD_VENTAS,
    PUEDE_VER_DASHBOARD_STOCK,
    PUEDE_GESTIONAR_REEMBOLSOS,
    PUEDE_REGISTRAR_VENTA,
    PUEDE_VER_BOLETA,
    CAJERO,
    ALMACEN,
    SUPERADMIN,
    VENTAS,
)
from app.utils.stock import restaurar_stock_de_pedido, agrupar_por_variante, variante_de, validar_stock_disponible, descontar_stock
from app.utils.boleta import responder_boleta
from app.utils.culqi import INCIERTO, reembolsar_en_culqi
from app.utils.historial import cambiar_estado_pedido
from app.utils.notificaciones import (
    notificar_estado_pedido, notificar_pago_confirmado, notificar_reembolso,
)
from app.models import IntentoPago
from app.utils.busqueda import contiene
from app.utils.pedidos_vencidos import METODOS_PAGO_PASARELA

bp = Blueprint("admin_pedidos", __name__, url_prefix="/api/admin/pedidos")


def _pedido_bloqueado(pedido_id):
    """
    El pedido con su fila BLOQUEADA hasta el commit/rollback. Todo endpoint que cambia el
    estado o el pago de un pedido debe leerlo así: si el cliente está pagando (/pagar tiene el
    lock mientras habla con Culqi), o hay un doble clic en el panel, la segunda petición espera
    a la primera y decide con el estado ya actualizado. Sin esto, dos cancelaciones a la vez
    devolvían el stock dos veces, o se cancelaba un pedido que en ese mismo instante se cobraba.
    """
    pedido = db.session.query(Pedido).filter_by(id=pedido_id).with_for_update(of=Pedido).first()
    if pedido is None:
        from flask import abort
        abort(404)
    return pedido


def _ventas_no_gestiona(pedido):
    """
    El rol Ventas VE todos los pedidos (delivery, recojo en tienda y ventas en
    tienda), pero solo GESTIONA (cambiar estado, datos de envío, revisar pago,
    cancelar, reembolsar) los pedidos online con delivery. Se valida en el
    servidor: ocultar los botones en pantalla no impide llamar a la API.
    """
    return (
        g.usuario.rol == VENTAS
        and (pedido.tipo_entrega != "delivery" or pedido.origen != "online")
    )


# Caja tiene una bandeja SEPARADA: no obtiene acceso a la lista de pedidos,
# a sus detalles, a cancelaciones ni al endpoint genérico de cambio de estado.
@bp.get("/recojos-pendientes")
@requiere_roles(CAJERO, SUPERADMIN)
def recojos_pendientes_cajero():
    """Solo compras online listas para retirar presencialmente."""
    query = Pedido.query.filter(
        Pedido.origen == "online",
        Pedido.tipo_entrega == "recojo",
        Pedido.estado == "listo_recojo",
    )
    busqueda = (request.args.get("q") or "").strip()[:80]
    if busqueda:
        termino = f"%{busqueda}%"
        query = query.filter(db.or_(
            Pedido.numero_pedido.ilike(termino),
            contiene(Pedido.envio_nombre, termino),
        ))

    pagina = max(request.args.get("pagina", 1, type=int) or 1, 1)
    paginado = query.order_by(Pedido.fecha_creacion.asc()).paginate(
        page=pagina, per_page=20, error_out=False
    )
    # Datos mínimos para reconocer al cliente; nunca se devuelve el código.
    return jsonify({
        "pedidos": [{
            "id": p.id,
            "numero_pedido": p.numero_pedido,
            "envio_nombre": p.envio_nombre,
            "fecha_creacion": p.fecha_creacion.isoformat(),
            "estado": p.estado,
            "estado_label": p.estado_label,
            "recojo_lugar": p.recojo_lugar,
        } for p in paginado.items],
        "total": paginado.total,
        "pagina_actual": paginado.page,
        "paginas": paginado.pages,
    })


@bp.put("/recojos-pendientes/<int:pedido_id>/entregar")
@limiter.limit("12 per minute; 100 per hour")
@requiere_roles(CAJERO, SUPERADMIN)
def entregar_recojo_cajero(pedido_id):
    """Única acción del cajero en pedidos online: entregar con código válido."""
    # Bloqueo de fila: dos cajeros no pueden entregar simultáneamente el mismo
    # pedido y crear dos entradas de historial.
    pedido = Pedido.query.filter_by(
        id=pedido_id, origen="online", tipo_entrega="recojo"
    ).with_for_update(of=Pedido).first_or_404()

    if pedido.estado != "listo_recojo" or not pedido.puede_pasar_a("entregado"):
        return jsonify({"error": "Este pedido ya no está listo para recoger"}), 409

    data = request.get_json(silent=True) or {}
    codigo = str(data.get("codigo") or "").strip()
    # El cajero nunca puede omitir el código, incluso para pedidos antiguos.
    if not re.fullmatch(r"[0-9]{6}", codigo) or not pedido.codigo_recojo_coincide(codigo):
        return jsonify({"error": "Código de recojo incorrecto. Solicita los 6 dígitos al cliente."}), 400

    pedido.fecha_entregado = datetime.utcnow()
    cambiar_estado_pedido(pedido, "entregado", cambiado_por=g.usuario.id)
    db.session.commit()
    notificar_estado_pedido(pedido)
    return jsonify({
        "id": pedido.id,
        "numero_pedido": pedido.numero_pedido,
        "estado": pedido.estado,
        "estado_label": pedido.estado_label,
    })


@bp.get("")
@requiere_roles(*PUEDE_VER_PEDIDOS)
def listar():
    query = Pedido.query.options(joinedload(Pedido.cliente))

    estado = request.args.get("estado")
    if estado:
        query = query.filter_by(estado=estado)

    # Cómo se entrega: delivery | recojo (compra web que se retira en tienda,
    # pide código) | mostrador (venta hecha en la tienda física).
    # Ventas puede consultar todos los tipos (solo gestiona los de delivery).
    entrega = request.args.get("entrega")
    if entrega == "delivery":
        query = query.filter(Pedido.tipo_entrega == "delivery")
    elif entrega == "recojo":
        query = query.filter(Pedido.tipo_entrega == "recojo", Pedido.origen == "online")
    elif entrega == "mostrador":
        query = query.filter(Pedido.origen == "presencial")

    # Estado del pago: pendiente | en_revision | verificado | rechazado | ...
    estado_pago = request.args.get("estado_pago")
    if estado_pago:
        query = query.filter(Pedido.estado_pago == estado_pago)

    # Rango de fechas (días en hora de Lima, ambos extremos incluidos).
    try:
        desde_str = (request.args.get("desde") or "").strip()
        hasta_str = (request.args.get("hasta") or "").strip()
        if desde_str:
            query = query.filter(Pedido.fecha_creacion >= datetime.strptime(desde_str, "%Y-%m-%d") + _OFFSET_UTC_LIMA)
        if hasta_str:
            query = query.filter(
                Pedido.fecha_creacion < datetime.strptime(hasta_str, "%Y-%m-%d") + timedelta(days=1) + _OFFSET_UTC_LIMA
            )
    except ValueError:
        return jsonify({"error": "Fechas inválidas, usa el formato YYYY-MM-DD"}), 400

    # Búsqueda: cada palabra debe aparecer en el número de pedido, los datos de
    # entrega (nombre, teléfono, correo, documento) o el nombre/correo del cliente.
    texto = (request.args.get("q") or "").strip()[:80]
    for palabra in texto.split()[:6]:
        patron = "%" + palabra.replace("/", "//").replace("%", "/%").replace("_", "/_") + "%"
        query = query.filter(db.or_(
            Pedido.numero_pedido.ilike(patron, escape="/"),
            contiene(Pedido.envio_nombre, patron, escape="/"),
            Pedido.envio_telefono.ilike(patron, escape="/"),
            Pedido.envio_email.ilike(patron, escape="/"),
            Pedido.envio_numero_documento.ilike(patron, escape="/"),
            Pedido.cliente.has(db.or_(
                contiene(Usuario.nombre, patron, escape="/"),
                contiene(Usuario.apellido, patron, escape="/"),
                Usuario.email.ilike(patron, escape="/"),
            )),
        ))

    orden = {
        "antiguo": Pedido.fecha_creacion.asc(),
        "total_desc": Pedido.total.desc(),
        "total_asc": Pedido.total.asc(),
    }.get(request.args.get("orden"), Pedido.fecha_creacion.desc())

    pagina =max(request.args.get("pagina", 1, type=int) or 1, 1)
    por_pagina = min(max(request.args.get("por_pagina", 20, type=int) or 20, 1), 100)
    paginado = query.order_by(orden).paginate(
        page=pagina, per_page=por_pagina, error_out=False
    )

    resultado = []
    for p in paginado.items:
        data = p.to_dict(con_detalles=False)
        data["cliente"] = p.cliente.nombre_completo if p.cliente else None
        data["cliente_email"] = p.cliente.email if p.cliente else None
        resultado.append(data)

    return jsonify({
        "pedidos": resultado,
        "total": paginado.total,
        "paginas": paginado.pages,
        "pagina_actual": paginado.page,
    })


@bp.get("/<int:pedido_id>")
@requiere_roles(*PUEDE_VER_PEDIDOS)
def detalle(pedido_id):
    pedido = Pedido.query.get_or_404(pedido_id)
    detalles = pedido.detalles.order_by(DetallePedido.id).all()
    data = pedido.to_dict(con_detalles=False)
    data["detalles"] = [d.to_dict() for d in detalles]
    data["cliente"] = pedido.cliente.nombre_completo if pedido.cliente else None
    data["cliente_email"] = pedido.cliente.email if pedido.cliente else None
    data["cliente_telefono"] = pedido.cliente.telefono if pedido.cliente else None
    for linea, d in zip(data["detalles"], detalles):
        linea["producto_imagen"] = _imagen_de_linea(d)
    data["historial"] = [
        {"estado": h.estado_nuevo, "fecha": h.fecha_creacion.isoformat(), "por": nombre}
        for h, nombre in db.session.query(HistorialEstadoPedido, Usuario.nombre)
        .outerjoin(Usuario, Usuario.id == HistorialEstadoPedido.cambiado_por)
        .filter(HistorialEstadoPedido.pedido_id == pedido.id)
        .order_by(HistorialEstadoPedido.id)
    ]
    return jsonify(data)


def _imagen_de_linea(detalle):
    """La foto del color comprado (para no empacar otro); si no hay, la principal."""
    producto = detalle.producto
    if not producto:
        return ""
    color = (detalle.color or "").lower()
    del_color = next((i.url for i in producto.imagenes if color and (i.color or "").lower() == color), None)
    return del_color or producto.imagen_principal


@bp.put("/<int:pedido_id>/estado")
@requiere_roles(*PUEDE_GESTIONAR_PEDIDOS)
def cambiar_estado(pedido_id):
    pedido = _pedido_bloqueado(pedido_id)
    if _ventas_no_gestiona(pedido):
        return jsonify({"error": "Ventas solo puede gestionar pedidos de delivery"}), 403
    data = request.get_json(force=True) or {}
    nuevo_estado = data.get("estado")

    if nuevo_estado not in Pedido.ESTADOS:
        return jsonify({"error": "Estado no válido"}), 400

    # Almacén prepara y despacha, pero no confirma pagos/pedidos ni certifica
    # que el cliente ya recibió el pedido. Este límite debe estar en el backend:
    # ocultar las opciones del selector no impide hacer solicitudes directas.
    if g.usuario.rol == ALMACEN and (pedido.estado, nuevo_estado) not in {
        ("confirmado", "preparando"),
        ("preparando", "enviado"),
        ("preparando", "listo_recojo"),
    }:
        return jsonify({"error": "Almacén solo puede preparar o despachar pedidos"}), 403

    # PUEDE_GESTIONAR_PEDIDOS incluye a Almacén (para preparar/despachar),
    # pero cancelar un pedido implica devolver stock y, si el pago ya estaba
    # verificado, disparar un reembolso — eso es exclusivo de quien puede
    # gestionar reembolsos (Ventas / Super admin). Por eso este chequeo extra
    # aquí, además del que ya hace el decorador.
    if nuevo_estado == "cancelado" and g.usuario.rol not in PUEDE_GESTIONAR_REEMBOLSOS:
        return jsonify({"error": "No tienes permisos para cancelar pedidos"}), 403

    if not pedido.puede_pasar_a(nuevo_estado):
        return jsonify({
            "error": f"No se puede pasar de \"{pedido.estado_label}\" a \"{Pedido.ESTADOS[nuevo_estado]}\""
        }), 400

    # Un pedido de tarjeta/Yape no avanza (confirmar, preparar, despachar...) mientras su pago
    # no esté verificado: se estaría despachando mercadería que nadie pagó, y además el barrido
    # de pedidos vencidos lo cancelaría después aunque ya hubiera salido de la tienda.
    if (
        nuevo_estado != "cancelado"
        and pedido.metodo_pago in METODOS_PAGO_PASARELA
        and pedido.estado_pago != "verificado"
    ):
        return jsonify({
            "error": "Este pedido todavía no tiene el pago verificado. Espera a que el cliente pague antes de avanzarlo."
        }), 409

    # Si se está cancelando y ya se le había confirmado el pago, marcamos que
    # hay que devolverle el dinero.
    if nuevo_estado == "cancelado":
        if pedido.estado_pago == "en_revision":
            # No sabemos todavía si Culqi cobró: primero hay que resolver el pago.
            return jsonify({
                "error": "El pago de este pedido está en revisión. Confírmalo o recházalo en Culqi antes de cancelar."
            }), 409
        restaurar_stock_de_pedido(pedido, usuario_id=g.usuario.id, motivo="Cancelado desde el panel")
        if pedido.estado_pago == "verificado":
            pedido.estado_pago = "reembolso_pendiente"
        elif pedido.estado_pago == "pendiente":
            pedido.estado_pago = "rechazado"
        pedido.motivo_cancelacion = "admin"
    if nuevo_estado == "listo_recojo":
        # El pedido ya está esperando en la tienda: se genera el código que
        # el cliente tendrá que decir para retirarlo.
        pedido.codigo_recojo = Pedido.generar_codigo_recojo()
    if nuevo_estado == "entregado":
        # Un recojo online solo se entrega si el cliente dice su código.
        # (Si no tiene código es un pedido antiguo, de antes de esta
        # verificación, y se deja cerrar como siempre.)
        if pedido.es_recojo_online and pedido.codigo_recojo:
            codigo = str(data.get("codigo") or "").strip()
            if not codigo:
                return jsonify({"error": "Pide al cliente su código de recojo de 6 dígitos"}), 400
            if not pedido.codigo_recojo_coincide(codigo):
                return jsonify({"error": "El código no coincide. Revisa que sea el de este pedido."}), 400
        pedido.fecha_entregado = datetime.utcnow()

    cambiar_estado_pedido(pedido, nuevo_estado, cambiado_por=g.usuario.id)
    db.session.commit()
    notificar_estado_pedido(pedido)
    return jsonify(pedido.to_dict())


@bp.put("/<int:pedido_id>/pago")
@requiere_roles(*PUEDE_GESTIONAR_REEMBOLSOS)
def revisar_pago(pedido_id):
    """Confirma un pago que quedó en revisión, rechaza un pago no cobrado, o completa un reembolso."""
    pedido = _pedido_bloqueado(pedido_id)
    if _ventas_no_gestiona(pedido):
        return jsonify({"error": "Ventas solo puede gestionar pedidos de delivery"}), 403
    data = request.get_json(force=True) or {}
    nuevo_estado_pago = data.get("estado_pago")

    if nuevo_estado_pago not in ("verificado", "rechazado", "reembolsado"):
        return jsonify({
            "error": "Solo puedes marcar el pago como verificado, rechazado o reembolsado"
        }), 400

    # Marcar "reembolsado" es la ÚNICA acción permitida en un pedido ya cancelado
    # (es justamente lo que hay que hacer después de cancelarlo si tenía pago verificado).
    if nuevo_estado_pago == "reembolsado":
        # "reembolsando": ya se le pidió el reembolso a Culqi y no se supo el resultado. Marcarlo
        # ahora NO vuelve a llamar a Culqi: es la confirmación de quien ya lo vio en su panel.
        if pedido.estado_pago == "reembolsando":
            pedido.estado_pago = "reembolsado"
            db.session.add(IntentoPago(
                pedido_id=pedido.id, monto=pedido.total, estado="reembolsado",
                motivo_rechazo="confirmado a mano desde el panel",
            ))
            db.session.commit()
            notificar_reembolso(pedido)
            return jsonify(pedido.to_dict())
        if pedido.estado_pago != "reembolso_pendiente":
            return jsonify({"error": "Este pedido no tiene un reembolso pendiente"}), 400
        # Si se cobró por pasarela (Culqi), el dinero se devuelve de verdad
        # ahí ANTES de marcar el pedido como reembolsado — así este estado
        # no es solo una etiqueta en el panel, refleja un reembolso real.
        if pedido.metodo_pago in ("tarjeta", "yape") and pedido.culqi_cargo_id:
            # Primero se deja constancia (y se guarda) de que el reembolso está en curso. Si
            # Culqi devuelve el dinero pero después algo falla, el pedido queda "reembolsando"
            # y nadie puede volver a pedir el reembolso por error (devolvería el dinero dos veces).
            pedido.estado_pago = "reembolsando"
            db.session.commit()
            ok, reembolso_id, error = reembolsar_en_culqi(pedido)
            pedido = _pedido_bloqueado(pedido_id)
            if ok is INCIERTO:
                db.session.commit()
                return jsonify({
                    **pedido.to_dict(),
                    "error": "Culqi no confirmó el reembolso a tiempo. Revísalo en el panel de Culqi y luego confírmalo aquí.",
                }), 202
            if not ok:
                pedido.estado_pago = "reembolso_pendiente"
                db.session.add(IntentoPago(
                    pedido_id=pedido.id, monto=pedido.total, estado="rechazado",
                    motivo_rechazo=f"reembolso: {error}",
                ))
                db.session.commit()
                return jsonify({"error": f"No se pudo reembolsar en Culqi: {error}"}), 502
            db.session.add(IntentoPago(
                pedido_id=pedido.id, monto=pedido.total, estado="reembolsado",
                codigo_culqi=reembolso_id,
            ))
        pedido.estado_pago = "reembolsado"
        db.session.commit()
        notificar_reembolso(pedido)
        return jsonify(pedido.to_dict())

    if pedido.estado == "cancelado":
        return jsonify({
            "error": "Este pedido ya está cancelado y no se puede modificar"
        }), 400

    es_pasarela = pedido.metodo_pago in METODOS_PAGO_PASARELA

    # Un pago que Culqi YA cobró no se puede "rechazar": eso cancelaba el pedido y devolvía el
    # stock, pero el dinero se quedaba cobrado y el pedido no aparecía en la bandeja de
    # reembolsos. Para devolverlo hay que cancelar el pedido (queda "reembolso pendiente") y
    # luego marcarlo como reembolsado, que sí reembolsa en Culqi.
    if nuevo_estado_pago == "rechazado" and es_pasarela and (
        pedido.estado_pago == "verificado" or pedido.culqi_cargo_id
    ):
        return jsonify({
            "error": "Este pago ya se cobró en Culqi. Cancela el pedido para que quede como reembolso pendiente."
        }), 409

    # Tarjeta y Yape se verifican solos al cobrar en Culqi. A mano solo se confirma un pago que
    # quedó "en revisión" (Culqi no respondió a tiempo) después de revisarlo en el panel de
    # Culqi; nunca un pedido que sigue pendiente y que nadie pagó.
    if nuevo_estado_pago == "verificado" and es_pasarela and pedido.estado_pago != "en_revision":
        return jsonify({
            "error": "Los pagos con tarjeta o Yape se verifican solos al cobrarse. Solo puedes confirmar a mano un pago en revisión."
        }), 409
    if nuevo_estado_pago == "verificado" and pedido.estado_pago == "en_revision":
        cargo_id = (data.get("culqi_cargo_id") or "").strip()[:40]
        if cargo_id:
            pedido.culqi_cargo_id = cargo_id

    pago_ya_estaba_verificado = pedido.estado_pago == "verificado"
    pedido.estado_pago = nuevo_estado_pago

    # Si se verifica el pago y el pedido seguía "pendiente", lo pasamos a "confirmado"
    if nuevo_estado_pago == "verificado" and pedido.estado == "pendiente":
        cambiar_estado_pedido(pedido, "confirmado", cambiado_por=g.usuario.id)

    # REGLA: un pago rechazado implica que el pedido se cancela y el stock que
    # se había descontado en el checkout se devuelve. Sin esto, el stock queda
    # "atrapado" (descontado) indefinidamente hasta que alguien cancele el
    # pedido a mano por separado.
    #
    # restaurar_stock_de_pedido() solo se llama aquí, protegido por
    # puede_pasar_a("cancelado") + el guard de "ya cancelado" de arriba, así
    # que no puede ejecutarse dos veces para el mismo pedido.
    if nuevo_estado_pago == "rechazado":
        if not pedido.puede_pasar_a("cancelado"):
            return jsonify({
                "error": (
                    f"El pago se marcó como rechazado, pero el pedido ya está "
                    f"en estado \"{pedido.estado_label}\" y no admite cancelación "
                    f"automática. Gestiona la cancelación/reembolso manualmente."
                )
            }), 400
        restaurar_stock_de_pedido(pedido, usuario_id=g.usuario.id, motivo="Pago rechazado")
        pedido.motivo_cancelacion = "pago_rechazado"
        cambiar_estado_pedido(pedido, "cancelado", cambiado_por=g.usuario.id)

    db.session.commit()
    if nuevo_estado_pago == "verificado" and not pago_ya_estaba_verificado:
        notificar_pago_confirmado(pedido)
    elif nuevo_estado_pago == "rechazado":
        notificar_estado_pedido(pedido)  # queda cancelado por pago rechazado
    return jsonify(pedido.to_dict())


# Cifras de dinero "completas" (referencia financiera). El rol Ventas ve su
# dashboard de ventas pero sin estas (ver comentario en app/roles.py).
_CLAVES_FINANCIERAS = (
    "monto_pagos_pendientes", "monto_en_revision", "monto_rechazado",
    "monto_reembolsos", "monto_cancelado",
)
# Todo lo que revela ingresos, ventas o tráfico: Almacén no lo recibe.
_CLAVES_DE_VENTAS = _CLAVES_FINANCIERAS + (
    "ventas_total", "ventas_confirmadas", "ventas_por_mes", "top_categorias",
    "pedidos_recientes", "productos_top", "total_clientes",
    "visitas_hoy", "visitantes_hoy", "visitantes_7dias", "visitas_por_dia",
)


def _filtrar_estadisticas_por_rol(data, rol):
    """
    El dashboard lo ven varios roles, cada uno con lo suyo (ver app/roles.py):
      - superadmin / administrativo: todo
      - ventas: todo menos las cifras financieras de referencia
      - almacén: solo conteos operativos y de stock, nada de ingresos
    Se recorta acá, en el servidor, para que el dato ni siquiera salga en la
    respuesta (ocultarlo solo en pantalla no protegería nada).
    """
    if rol in PUEDE_VER_DASHBOARD:
        return data
    if rol in PUEDE_VER_DASHBOARD_VENTAS:
        quitar = _CLAVES_FINANCIERAS
    else:
        quitar = _CLAVES_DE_VENTAS
    return {k: v for k, v in data.items() if k not in quitar}


@bp.get("/resumen/estadisticas")
@requiere_roles(*sorted(set(PUEDE_VER_DASHBOARD + PUEDE_VER_DASHBOARD_VENTAS + PUEDE_VER_DASHBOARD_STOCK)))
def estadisticas():
    total_pedidos = Pedido.query.count()
    pendientes = Pedido.query.filter_by(estado="pendiente").count()
    pagos_por_revisar = Pedido.query.filter_by(estado_pago="en_revision").count()
    reembolsos_pendientes = Pedido.query.filter(Pedido.estado_pago.in_(("reembolso_pendiente", "reembolsando"))).count()

    ventas_confirmadas = db.session.query(db.func.coalesce(db.func.sum(Pedido.total), 0)).filter(
        db.or_(
            Pedido.estado_pago == "verificado",
            db.and_(Pedido.estado_pago == "no_aplica", Pedido.estado == "entregado"),
        )
    ).scalar()

    monto_pagos_pendientes = db.session.query(db.func.coalesce(db.func.sum(Pedido.total), 0)).filter(
        Pedido.estado_pago == "pendiente"
    ).scalar()
    monto_en_revision = db.session.query(db.func.coalesce(db.func.sum(Pedido.total), 0)).filter(
        Pedido.estado_pago == "en_revision"
    ).scalar()
    monto_rechazado = db.session.query(db.func.coalesce(db.func.sum(Pedido.total), 0)).filter(
        Pedido.estado_pago == "rechazado"
    ).scalar()
    monto_reembolsos = db.session.query(db.func.coalesce(db.func.sum(Pedido.total), 0)).filter(
        Pedido.estado_pago.in_(("reembolso_pendiente", "reembolsando", "reembolsado"))
    ).scalar()
    monto_cancelado = db.session.query(db.func.coalesce(db.func.sum(Pedido.total), 0)).filter(
        Pedido.estado == "cancelado"
    ).scalar()

    total_clientes = Usuario.clientes().count()
    total_productos = Producto.query.filter_by(activo=True).count()
    productos_bajo_stock = sum(
        1 for p in Producto.query.filter_by(activo=True).options(selectinload(Producto.variantes)).all()
        if p.stock_total <= (p.stock_minimo if p.stock_minimo is not None else 3)
    )

    hoy = datetime.utcnow()
    meses_es = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]
    ventas_por_mes = []
    for i in range(5, -1, -1):
        mes_idx = (hoy.month - 1 - i) % 12
        anio = hoy.year + ((hoy.month - 1 - i) // 12)
        inicio_mes = datetime(anio, mes_idx + 1, 1)
        fin_mes = datetime(anio + (1 if mes_idx == 11 else 0), (mes_idx % 12) + 2, 1) if mes_idx != 11 else datetime(anio + 1, 1, 1)
        total_mes = db.session.query(db.func.coalesce(db.func.sum(Pedido.total), 0)).filter(
            Pedido.fecha_creacion >= inicio_mes,
            Pedido.fecha_creacion < fin_mes,
            db.or_(
                Pedido.estado_pago == "verificado",
                db.and_(Pedido.estado_pago == "no_aplica", Pedido.estado == "entregado"),
            ),
        ).scalar()
        ventas_por_mes.append({"mes": meses_es[mes_idx], "total": float(total_mes or 0)})

    filas_categoria = (
        db.session.query(Categoria.nombre, db.func.coalesce(db.func.sum(DetallePedido.cantidad), 0))
        .join(Producto, Producto.categoria_id == Categoria.id)
        .join(DetallePedido, DetallePedido.producto_id == Producto.id)
        .group_by(Categoria.id)
        .order_by(db.func.sum(DetallePedido.cantidad).desc())
        .limit(5)
        .all()
    )
    total_unidades_cat = sum(cantidad for _, cantidad in filas_categoria) or 1
    top_categorias = [
        {"nombre": nombre, "porcentaje": round(cantidad / total_unidades_cat * 100)}
        for nombre, cantidad in filas_categoria
    ]

    pedidos_recientes_query = (
        Pedido.query.options(joinedload(Pedido.cliente))
        .order_by(Pedido.fecha_creacion.desc())
        .limit(5)
        .all()
    )
    pedidos_recientes = []
    for p in pedidos_recientes_query:
        primer_detalle = p.detalles.first()
        cantidad_items = p.detalles.count()
        producto_resumen = primer_detalle.producto.nombre if primer_detalle and primer_detalle.producto else "—"
        if cantidad_items > 1:
            producto_resumen += f" y {cantidad_items - 1} más"
        pedidos_recientes.append({
            "numero_pedido": p.numero_pedido,
            "cliente": p.cliente.nombre_completo if p.cliente else (p.envio_nombre or "—"),
            "producto_resumen": producto_resumen,
            "total": float(p.total),
            "estado": p.estado,
            "estado_label": p.estado_label,
        })

    filas_top_productos = (
        db.session.query(
            Producto.id, Producto.nombre, Categoria.nombre,
            db.func.coalesce(db.func.sum(DetallePedido.subtotal), 0),
            db.func.coalesce(db.func.sum(DetallePedido.cantidad), 0),
        )
        .join(DetallePedido, DetallePedido.producto_id == Producto.id)
        .join(Categoria, Producto.categoria_id == Categoria.id)
        .group_by(Producto.id, Categoria.nombre)
        .order_by(db.func.sum(DetallePedido.subtotal).desc())
        .limit(5)
        .all()
    )
    productos_top = [
        {
            "id": pid, "nombre": nombre, "categoria": categoria,
            "ingresos": float(ingresos), "unidades": int(unidades),
        }
        for pid, nombre, categoria, ingresos, unidades in filas_top_productos
    ]

    # --- Visitas de usuario (KPI de negocio, tabla evento_analitica) ---
    # "Visita" = evento vista_pagina disparado por la tienda pública (el
    # frontend no lo dispara dentro de /admin, para no inflar esto con la
    # navegación del propio equipo). "Visitantes" cuenta sesion_id
    # distintos, no filas: una persona que ve 5 páginas es 1 visitante y
    # 5 visitas.
    hoy_inicio = datetime(hoy.year, hoy.month, hoy.day)

    def _query_vistas(desde, hasta):
        return EventoAnalitica.query.filter(
            EventoAnalitica.tipo_evento == "vista_pagina",
            EventoAnalitica.creado_en >= desde,
            EventoAnalitica.creado_en < hasta,
        )

    def _visitantes_unicos(desde, hasta):
        return db.session.query(
            db.func.count(db.func.distinct(EventoAnalitica.sesion_id))
        ).filter(
            EventoAnalitica.tipo_evento == "vista_pagina",
            EventoAnalitica.creado_en >= desde,
            EventoAnalitica.creado_en < hasta,
        ).scalar() or 0

    manana = hoy_inicio + timedelta(days=1)
    visitas_hoy = _query_vistas(hoy_inicio, manana).count()
    visitantes_hoy = _visitantes_unicos(hoy_inicio, manana)
    visitantes_7dias = _visitantes_unicos(hoy_inicio - timedelta(days=6), manana)

    visitas_por_dia = []
    dias_es = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]
    for i in range(6, -1, -1):
        dia = hoy_inicio - timedelta(days=i)
        siguiente = dia + timedelta(days=1)
        visitas_por_dia.append({
            "dia": dias_es[dia.weekday()],
            "visitas": _query_vistas(dia, siguiente).count(),
            "visitantes": _visitantes_unicos(dia, siguiente),
        })

    data = {
        "total_pedidos": total_pedidos,
        "pedidos_pendientes": pendientes,
        "pagos_por_revisar": pagos_por_revisar,
        "reembolsos_pendientes": reembolsos_pendientes,
        "ventas_total": float(ventas_confirmadas or 0),
        "ventas_confirmadas": float(ventas_confirmadas or 0),
        "monto_pagos_pendientes": float(monto_pagos_pendientes or 0),
        "monto_en_revision": float(monto_en_revision or 0),
        "monto_rechazado": float(monto_rechazado or 0),
        "monto_reembolsos": float(monto_reembolsos or 0),
        "monto_cancelado": float(monto_cancelado or 0),
        "total_clientes": total_clientes,
        "total_productos": total_productos,
        "productos_bajo_stock": productos_bajo_stock,
        "ventas_por_mes": ventas_por_mes,
        "top_categorias": top_categorias,
        "pedidos_recientes": pedidos_recientes,
        "productos_top": productos_top,
        "visitas_hoy": visitas_hoy,
        "visitantes_hoy": visitantes_hoy,
        "visitantes_7dias": visitantes_7dias,
        "visitas_por_dia": visitas_por_dia,
    }
    return jsonify(_filtrar_estadisticas_por_rol(data, g.usuario.rol))


_CLAVES_TECNICAS = (
    "total_intentos_pago", "tasa_rechazo_pago", "motivos_rechazo_pago",
    "latencia_promedio_ms", "tasa_error_24h", "total_requests_24h",
    "promociones_usadas", "monto_descuento_total",
)


_OFFSET_UTC_LIMA = timedelta(hours=5)
_MESES_CORTO = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]
_ETIQUETA_METODO = {"efectivo": "Efectivo", "yape": "Yape", "tarjeta": "Tarjeta"}


@bp.get("/resumen/ventas-periodo")
@requiere_roles(*sorted(set(PUEDE_VER_DASHBOARD_VENTAS)))
def ventas_periodo():
    """
    Ventas confirmadas de un periodo cualquiera (?desde=YYYY-MM-DD&hasta=YYYY-MM-DD,
    ambos opcionales e inclusivos; sin ninguno = total histórico).
    Mismo criterio de "venta confirmada" que el dashboard y los reportes PDF,
    y los días se toman en hora de Lima (UTC-5) como en los reportes.
    """
    desde_str = (request.args.get("desde") or "").strip() or None
    hasta_str = (request.args.get("hasta") or "").strip() or None
    try:
        desde = datetime.strptime(desde_str, "%Y-%m-%d") if desde_str else None
        hasta = datetime.strptime(hasta_str, "%Y-%m-%d") if hasta_str else None
    except ValueError:
        return jsonify({"error": "Fechas inválidas, usa el formato YYYY-MM-DD"}), 400
    if desde and hasta and desde > hasta:
        return jsonify({"error": "La fecha \"desde\" no puede ser posterior a \"hasta\""}), 400

    query = db.session.query(
        Pedido.fecha_creacion, Pedido.total, Pedido.origen, Pedido.metodo_pago
    ).filter(
        db.or_(
            Pedido.estado_pago == "verificado",
            db.and_(Pedido.estado_pago == "no_aplica", Pedido.estado == "entregado"),
        )
    )
    if desde:
        query = query.filter(Pedido.fecha_creacion >= desde + _OFFSET_UTC_LIMA)
    if hasta:
        query = query.filter(Pedido.fecha_creacion < hasta + timedelta(days=1) + _OFFSET_UTC_LIMA)
    filas = query.all()

    total = 0.0
    por_mes = {}
    por_origen = {}
    por_metodo = {}
    for fecha, monto, origen, metodo in filas:
        monto = float(monto or 0)
        total += monto
        lima = fecha - _OFFSET_UTC_LIMA
        for grupo, clave in (
            (por_mes, (lima.year, lima.month)),
            (por_origen, origen or "online"),
            (por_metodo, metodo or "—"),
        ):
            acc = grupo.setdefault(clave, {"total": 0.0, "pedidos": 0})
            acc["total"] += monto
            acc["pedidos"] += 1

    # Todos los meses del rango (incluso los que no tuvieron ventas), para que el gráfico no tenga huecos.
    meses = []
    if filas:
        ahora_lima = datetime.utcnow() - _OFFSET_UTC_LIMA
        primero = min(por_mes)
        ultimo = max(por_mes)
        inicio = (desde.year, desde.month) if desde else primero
        fin = (hasta.year, hasta.month) if hasta else max(ultimo, (ahora_lima.year, ahora_lima.month))
        anio, mes = inicio
        while (anio, mes) <= fin and len(meses) < 240:
            acc = por_mes.get((anio, mes), {"total": 0.0, "pedidos": 0})
            meses.append({
                "clave": f"{anio}-{mes:02d}",
                "etiqueta": f"{_MESES_CORTO[mes - 1]} {anio}",
                "total": round(acc["total"], 2),
                "pedidos": acc["pedidos"],
            })
            mes += 1
            if mes == 13:
                anio, mes = anio + 1, 1

    # Ventas día por día cuando el rango es corto (hasta ~2 meses): el gráfico se
    # ve mucho mejor por días que con una sola barra de mes.
    por_dia = None
    if desde and hasta and (hasta - desde).days <= 61:
        acumulado = {}
        for fecha, monto, _origen, _metodo in filas:
            dia = (fecha - _OFFSET_UTC_LIMA).date()
            acc = acumulado.setdefault(dia, {"total": 0.0, "pedidos": 0})
            acc["total"] += float(monto or 0)
            acc["pedidos"] += 1
        por_dia = []
        dia = desde.date()
        while dia <= hasta.date():
            acc = acumulado.get(dia, {"total": 0.0, "pedidos": 0})
            por_dia.append({
                "fecha": dia.isoformat(),
                "etiqueta": f"{dia.day} {_MESES_CORTO[dia.month - 1].lower()}",
                "total": round(acc["total"], 2),
                "pedidos": acc["pedidos"],
            })
            dia += timedelta(days=1)

    n = len(filas)
    mejor = max(meses, key=lambda m: m["total"]) if meses and total > 0 else None
    return jsonify({
        "desde": desde_str,
        "hasta": hasta_str,
        "total": round(total, 2),
        "pedidos": n,
        "ticket_promedio": round(total / n, 2) if n else 0,
        "por_mes": meses,
        "por_dia": por_dia,
        "mejor_mes": mejor,
        "por_origen": [
            {"origen": k, "label": Pedido.ORIGENES.get(k, k), "total": round(v["total"], 2), "pedidos": v["pedidos"]}
            for k, v in sorted(por_origen.items(), key=lambda kv: -kv[1]["total"])
        ],
        "por_metodo": [
            {"metodo": k, "label": _ETIQUETA_METODO.get(k, k), "total": round(v["total"], 2), "pedidos": v["pedidos"]}
            for k, v in sorted(por_metodo.items(), key=lambda kv: -kv[1]["total"])
        ],
    })


@bp.get("/resumen/kpis-avanzados")
@requiere_roles(*PUEDE_VER_DASHBOARD)
def kpis_avanzados():
    """
    El resto de los KPIs de negocio que la migración 030-037 dejó listos
    (esquema + registro) pero que todavía no tenían una sección en el
    Dashboard. Separado de estadisticas() para no seguir inflando esa
    función — el frontend pide ambos endpoints en paralelo.
    """
    ahora = datetime.utcnow()
    hace_30_dias = ahora - timedelta(days=30)
    hace_24h = ahora - timedelta(hours=24)

    # --- 1. Embudo de conversión (evento_analitica, últimos 30 días) ---
    conteos_evento = dict(
        db.session.query(EventoAnalitica.tipo_evento, db.func.count(EventoAnalitica.id))
        .filter(EventoAnalitica.creado_en >= hace_30_dias)
        .group_by(EventoAnalitica.tipo_evento)
        .all()
    )
    pasos_embudo = [
        ("vista_producto", "Vista de producto"),
        ("agregar_carrito", "Agregado al carrito"),
        ("inicio_checkout", "Inicio de checkout"),
        ("compra_completada", "Compra completada"),
    ]
    embudo_conversion = []
    anterior = None
    for clave, label in pasos_embudo:
        cantidad = conteos_evento.get(clave, 0)
        tasa_desde_anterior = round(cantidad / anterior * 100, 1) if anterior else None
        embudo_conversion.append({"paso": label, "cantidad": cantidad, "tasa_desde_anterior": tasa_desde_anterior})
        anterior = cantidad or anterior

    # --- 2. Abandono de carrito (carrito.fecha_creacion) ---
    # Las filas de "carrito" que siguen ahí AHORA son justamente lo que
    # nunca se compró ni se quitó — no hay forma de reconstruir cuánto
    # tardaron los ítems que SÍ se compraron, porque esos se borran al
    # completar el pedido (ver checkout). Esto mide lo que sigue pendiente.
    fechas_carrito = [f for (f,) in db.session.query(ItemCarrito.fecha_creacion).all()]
    antiguedad_promedio_carrito_horas = (
        round(sum((ahora - f).total_seconds() / 3600 for f in fechas_carrito) / len(fechas_carrito), 1)
        if fechas_carrito else None
    )
    carritos_abandonados_48h = sum(1 for f in fechas_carrito if (ahora - f) >= timedelta(hours=48))

    # --- 3. Tiempos entre estados de pedido (historial_estado_pedido) ---
    filas_historial = (
        HistorialEstadoPedido.query
        .order_by(HistorialEstadoPedido.pedido_id, HistorialEstadoPedido.fecha_creacion)
        .all()
    )
    duraciones_por_transicion = {}
    fila_anterior_por_pedido = {}
    for h in filas_historial:
        previa = fila_anterior_por_pedido.get(h.pedido_id)
        if previa is not None:
            horas = (h.fecha_creacion - previa.fecha_creacion).total_seconds() / 3600
            clave = f"{h.estado_anterior} → {h.estado_nuevo}"
            duraciones_por_transicion.setdefault(clave, []).append(horas)
        fila_anterior_por_pedido[h.pedido_id] = h
    orden_preferido = [
        "pendiente → confirmado", "confirmado → preparando",
        "preparando → enviado", "enviado → entregado",
    ]
    claves_ordenadas = [c for c in orden_preferido if c in duraciones_por_transicion] + [
        c for c in duraciones_por_transicion if c not in orden_preferido
    ]
    tiempos_entre_estados = [
        {"transicion": clave, "horas_promedio": round(sum(duraciones_por_transicion[clave]) / len(duraciones_por_transicion[clave]), 1)}
        for clave in claves_ordenadas
    ]

    # --- 4. Tiempo de pago y de entrega (pedidos.fecha_pago/fecha_entregado) ---
    pares_pago = Pedido.query.filter(Pedido.fecha_pago.isnot(None)).with_entities(
        Pedido.fecha_creacion, Pedido.fecha_pago
    ).all()
    tiempo_pago_promedio_horas = (
        round(sum((fp - fc).total_seconds() / 3600 for fc, fp in pares_pago) / len(pares_pago), 1)
        if pares_pago else None
    )
    pares_entrega = Pedido.query.filter(Pedido.fecha_entregado.isnot(None)).with_entities(
        Pedido.fecha_creacion, Pedido.fecha_entregado
    ).all()
    tiempo_entrega_promedio_horas = (
        round(sum((fe - fc).total_seconds() / 3600 for fc, fe in pares_entrega) / len(pares_entrega), 1)
        if pares_entrega else None
    )

    # --- 5. Motivos de cancelación (pedidos.motivo_cancelacion) ---
    MOTIVO_CANCELACION_LABELS = {
        "vencimiento_pago": "Venció el plazo de pago",
        "cliente": "Cancelado por el cliente",
        "sin_stock": "Sin stock",
        "pago_rechazado": "Pago rechazado",
    }
    filas_motivo_cancelacion = (
        db.session.query(Pedido.motivo_cancelacion, db.func.count(Pedido.id))
        .filter(Pedido.estado == "cancelado", Pedido.motivo_cancelacion.isnot(None))
        .group_by(Pedido.motivo_cancelacion)
        .order_by(db.func.count(Pedido.id).desc())
        .all()
    )
    motivos_cancelacion = [
        {"motivo": MOTIVO_CANCELACION_LABELS.get(m, m), "cantidad": c}
        for m, c in filas_motivo_cancelacion
    ]

    # --- 6. Ventas por zona (pedidos.distrito_id -> ubigeo_distritos) ---
    filas_zona = (
        db.session.query(
            UbigeoDistrito.nombre,
            db.func.count(Pedido.id),
            db.func.coalesce(db.func.sum(Pedido.total), 0),
        )
        .join(Pedido, Pedido.distrito_id == UbigeoDistrito.id)
        .filter(
            db.or_(
                Pedido.estado_pago == "verificado",
                db.and_(Pedido.estado_pago == "no_aplica", Pedido.estado == "entregado"),
            )
        )
        .group_by(UbigeoDistrito.id)
        .order_by(db.func.sum(Pedido.total).desc())
        .limit(8)
        .all()
    )
    ventas_por_zona = [
        {"distrito": nombre, "pedidos": cantidad, "total": float(total)}
        for nombre, cantidad, total in filas_zona
    ]

    # --- 7. Movimientos de stock (movimiento_stock, últimos 30 días) ---
    unidades_vendidas_30d = db.session.query(db.func.coalesce(db.func.sum(MovimientoStock.cantidad), 0)).filter(
        MovimientoStock.tipo == "venta", MovimientoStock.fecha_creacion >= hace_30_dias
    ).scalar()
    unidades_restauradas_30d = db.session.query(db.func.coalesce(db.func.sum(MovimientoStock.cantidad), 0)).filter(
        MovimientoStock.tipo == "restauracion", MovimientoStock.fecha_creacion >= hace_30_dias
    ).scalar()
    productos_sin_stock = sum(
        1 for p in Producto.query.filter_by(activo=True).options(selectinload(Producto.variantes)).all()
        if p.stock_total <= 0
    )

    # --- 8. Intentos de pago con Culqi (intento_pago) ---
    total_intentos_pago = IntentoPago.query.filter(IntentoPago.estado.in_(("aprobado", "rechazado"))).count()
    intentos_rechazados = IntentoPago.query.filter_by(estado="rechazado").count()
    tasa_rechazo_pago = round(intentos_rechazados / total_intentos_pago * 100, 1) if total_intentos_pago else None
    filas_motivo_rechazo = (
        db.session.query(IntentoPago.motivo_rechazo, db.func.count(IntentoPago.id))
        .filter(IntentoPago.estado == "rechazado", IntentoPago.motivo_rechazo.isnot(None))
        .group_by(IntentoPago.motivo_rechazo)
        .order_by(db.func.count(IntentoPago.id).desc())
        .limit(5)
        .all()
    )
    motivos_rechazo_pago = [{"motivo": m, "cantidad": c} for m, c in filas_motivo_rechazo]

    # --- 9. Latencia de requests (latencia_requests, últimas 24h) ---
    total_requests_24h = LatenciaRequest.query.filter(LatenciaRequest.fecha_creacion >= hace_24h).count()
    latencia_promedio_ms = db.session.query(db.func.avg(LatenciaRequest.latencia_ms)).filter(
        LatenciaRequest.fecha_creacion >= hace_24h
    ).scalar()
    errores_5xx_24h = LatenciaRequest.query.filter(
        LatenciaRequest.fecha_creacion >= hace_24h, LatenciaRequest.status_code >= 500
    ).count()
    tasa_error_24h = round(errores_5xx_24h / total_requests_24h * 100, 1) if total_requests_24h else None

    # --- 10. Uso de promociones (promocion_uso) ---
    # Sin datos todavía: el checkout no aplica cupones/descuentos hoy (ver
    # comentario en la migración 036). Se deja listo para cuando exista.
    promociones_usadas = PromocionUso.query.count()
    monto_descuento_total = float(
        db.session.query(db.func.coalesce(db.func.sum(PromocionUso.monto_descuento), 0)).scalar() or 0
    )

    data = {
        "embudo_conversion": embudo_conversion,
        "antiguedad_promedio_carrito_horas": antiguedad_promedio_carrito_horas,
        "carritos_abandonados_48h": carritos_abandonados_48h,
        "tiempos_entre_estados": tiempos_entre_estados,
        "tiempo_pago_promedio_horas": tiempo_pago_promedio_horas,
        "tiempo_entrega_promedio_horas": tiempo_entrega_promedio_horas,
        "motivos_cancelacion": motivos_cancelacion,
        "ventas_por_zona": ventas_por_zona,
        "unidades_vendidas_30d": int(unidades_vendidas_30d or 0),
        "unidades_restauradas_30d": int(unidades_restauradas_30d or 0),
        "productos_sin_stock": productos_sin_stock,
        "total_intentos_pago": total_intentos_pago,
        "tasa_rechazo_pago": tasa_rechazo_pago,
        "motivos_rechazo_pago": motivos_rechazo_pago,
        "latencia_promedio_ms": round(float(latencia_promedio_ms), 0) if latencia_promedio_ms is not None else None,
        "tasa_error_24h": tasa_error_24h,
        "total_requests_24h": total_requests_24h,
        "promociones_usadas": promociones_usadas,
        "monto_descuento_total": monto_descuento_total,
    }
    # Datos técnicos (rendimiento del servidor, pagos con Culqi, promociones):
    # solo el Super administrador los necesita. El resto del equipo con acceso
    # al dashboard no los recibe.
    if g.usuario.rol != SUPERADMIN:
        for clave in _CLAVES_TECNICAS:
            data.pop(clave, None)
    return jsonify(data)

class _ItemVentaPresencial:
    """
    Envoltorio mínimo con la misma forma que ItemCarrito (producto_id, talla,
    color, cantidad, .producto, .subtotal) — así se reutilizan tal cual
    agrupar_por_variante/validar_stock_disponible/descontar_stock, que ya
    están probadas por el checkout público, en vez de duplicar esa lógica
    de stock para la venta presencial.
    """
    def __init__(self, producto_id, cantidad, talla, color, producto):
        self.producto_id = producto_id
        self.cantidad = cantidad
        self.talla = talla
        self.color = color
        self.producto = producto

    @property
    def subtotal(self):
        return round(self.producto.precio_final * self.cantidad, 2)


@bp.post("/venta-presencial")
@requiere_roles(*PUEDE_REGISTRAR_VENTA)
def venta_presencial():
    """
    Registra una venta hecha físicamente en la tienda (mostrador): el pago ya
    se recibió ahí mismo, así que el pedido se crea directamente como
    confirmado y con el pago verificado — a diferencia del checkout público,
    acá no hay pasarela ni nada que esperar.
    """
    data = request.get_json(force=True) or {}

    productos_data = data.get("productos") or []
    if not productos_data:
        return jsonify({"error": "Agrega al menos un producto a la venta"}), 400

    metodo_pago = data.get("metodo_pago")
    if metodo_pago not in Pedido.METODOS_PAGO:
        return jsonify({"error": "Método de pago inválido"}), 400

    # DNI del cliente (opcional): si viene, debe tener exactamente 8 dígitos
    dni = (data.get("cliente_dni") or "").strip()
    if dni and not re.fullmatch(r"\d{8}", dni):
        return jsonify({"error": "El DNI debe tener 8 dígitos"}), 400

    items = []
    for p in productos_data:
        producto_id = p.get("producto_id")
        cantidad = p.get("cantidad")
        if not producto_id or not isinstance(cantidad, int) or cantidad < 1:
            return jsonify({"error": "Cada producto necesita un id y una cantidad válida"}), 400

        producto = Producto.query.get(producto_id)
        if not producto:
            return jsonify({"error": f"El producto con id {producto_id} ya no existe"}), 400
        if not producto.activo:
            return jsonify({"error": f"«{producto.nombre}» está desactivado y no se puede vender"}), 400

        items.append(_ItemVentaPresencial(
            producto_id=producto_id,
            cantidad=cantidad,
            talla=(p.get("talla") or None),
            color=(p.get("color") or None),
            producto=producto,
        ))

    grupos_stock, variantes_cache = agrupar_por_variante(items)
    error_stock = validar_stock_disponible(grupos_stock, variantes_cache)
    if error_stock:
        return jsonify({"error": error_stock}), 400

    subtotal = round(sum(item.subtotal for item in items), 2)

    pedido = Pedido(
        numero_pedido=Pedido.generar_numero(),
        usuario_id=None,
        origen="presencial",
        metodo_pago=metodo_pago,
        estado_pago="verificado",
        estado="confirmado",
        tipo_entrega="recojo",
        subtotal=subtotal,
        costo_envio=0,
        total=subtotal,
        envio_nombre=(data.get("cliente_nombre") or "").strip()[:160] or None,
        envio_tipo_documento="dni" if dni else None,
        envio_numero_documento=dni or None,
        envio_telefono=(data.get("cliente_telefono") or "").strip()[:20] or None,
    )
    db.session.add(pedido)
    db.session.flush()  # para obtener pedido.id

    for item in items:
        variante = variante_de(item)
        db.session.add(DetallePedido(
            pedido_id=pedido.id,
            producto_id=item.producto_id,
            variante_id=variante.id,
            cantidad=item.cantidad,
            precio_unit=item.producto.precio_final,
            talla=variante.talla,
            color=variante.color,
            subtotal=item.subtotal,
        ))

    error_descuento = descontar_stock(
        grupos_stock, variantes_cache, pedido_id=pedido.id,
        usuario_id=g.usuario.id, motivo="Venta en tienda",
    )
    if error_descuento:
        db.session.rollback()
        return jsonify({"error": error_descuento}), 409

    db.session.commit()
    return jsonify(pedido.to_dict())


@bp.get("/<int:pedido_id>/boleta")
@requiere_roles(*PUEDE_VER_BOLETA)
def boleta_pedido(pedido_id):
    pedido = Pedido.query.get_or_404(pedido_id)
    # El cajero solo descarga boletas de ventas en tienda, no de pedidos en línea.
    if g.usuario.rol == CAJERO and pedido.origen != "presencial":
        return jsonify({"error": "No tienes permiso para ver este pedido"}), 403
    return responder_boleta(pedido)