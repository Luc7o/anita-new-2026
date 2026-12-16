import re
from datetime import datetime, timedelta
from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import get_jwt_identity
from app.extensions import db, limiter
from app.models import ItemCarrito, Pedido, DetallePedido, Usuario
from app.utils.stock import (
    agrupar_por_variante,
    validar_stock_disponible_items,
    descontar_stock,
    restaurar_stock_de_pedido,
)
from app.utils.decorators import requiere_activo
from app.utils.culqi import INCIERTO, culqi_configurado, crear_cargo
from app.utils.boleta import responder_boleta
from app.utils.pedidos_vencidos import (
    METODOS_PAGO_PASARELA,
    cancelar_pedidos_vencidos_del_usuario,
    liberar_vencidos_si_toca,
)
from app.utils.historial import cambiar_estado_pedido
from app.utils.notificaciones import notificar_estado_pedido, notificar_pago_confirmado
from app.models import IntentoPago
from app.utils.sedes import resolver_recojo
from app.utils.zona_entrega import (
    DEPARTAMENTO_ENTREGA,
    MENSAJE_FUERA_DE_ZONA,
    PROVINCIA_ENTREGA,
    distrito_de_entrega,
)

bp = Blueprint("pedidos", __name__, url_prefix="/api/pedidos")

COSTO_ENVIO_DELIVERY = 10.00

# Validaciones de los datos de entrega (el frontend ya filtra lo mismo, pero
# el servidor nunca debe confiar en que el navegador lo hizo).
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
TELEFONO_RE = re.compile(r"^9\d{8}$")  # celular peruano: 9 dígitos, empieza con 9
DOCUMENTO_RE = {
    "dni": re.compile(r"^\d{8}$"),
    "ruc": re.compile(r"^\d{11}$"),
}
DOCUMENTO_ERRORES = {
    "dni": "El DNI debe tener 8 dígitos",
    "ruc": "El RUC debe tener 11 dígitos",
}
# Dirección: letras (con tildes/ñ), números, espacios y SOLO . * ° #
DIRECCION_RE = re.compile(r"^[A-Za-zÀ-ÿñÑ0-9\s.*°#]+$")

@bp.post("/checkout")
@requiere_activo
@limiter.limit("5 per minute")
def checkout():
    usuario_id = int(get_jwt_identity())
    data = request.get_json(force=True) or {}

    # Antes de cualquier lock: devuelve el stock de pedidos ajenos que vencieron
    # sin pagarse, para no rechazar esta compra por stock que ya está libre.
    liberar_vencidos_si_toca()

    # Lock a nivel de usuario: si el mismo usuario dispara dos checkouts casi
    # al mismo tiempo (dos pestañas, doble clic antes de que el botón se
    # deshabilite), la segunda petición espera acá a que la primera termine
    # de hacer commit. Cuando por fin lee el carrito, ya lo encuentra vacío
    # (la primera ya lo vació) y responde "carrito vacío" en vez de crear un
    # segundo pedido duplicado a partir del mismo carrito.
    # of=Usuario: PostgreSQL no deja bloquear filas de tablas unidas por LEFT JOIN (el rol y el
    # distrito del usuario se cargan junto con él), así que se pide bloquear solo la de usuarios.
    db.session.query(Usuario).filter_by(id=usuario_id).with_for_update(of=Usuario).first()

    # Idempotencia: si el cliente ya mandó este mismo checkout antes (doble
    # clic, reintento de red), devolvemos el pedido que ya se creó en vez de
    # crear uno duplicado. La clave la genera el frontend una vez por intento
    # de compra.
    idempotency_key = (data.get("idempotency_key") or "").strip()[:64] or None
    if idempotency_key:
        pedido_existente = Pedido.query.filter_by(
            usuario_id=usuario_id, idempotency_key=idempotency_key
        ).first()
        if pedido_existente:
            return jsonify(pedido_existente.to_dict()), 200

    items = ItemCarrito.query.filter_by(usuario_id=usuario_id).all()
    if not items:
        return jsonify({"error": "Tu carrito está vacío"}), 400

    metodo_pago = data.get("metodo_pago")
    if metodo_pago not in Pedido.METODOS_PAGO_DISPONIBLES:
        return jsonify({"error": "Método de pago inválido"}), 400

    tipo_entrega = data.get("tipo_entrega")
    if tipo_entrega not in Pedido.TIPOS_ENTREGA:
        return jsonify({"error": "Tipo de entrega inválido"}), 400

    # Nombre, documento y teléfono de contacto son obligatorios siempre
    envio_nombre = (data.get("envio_nombre") or "").strip()[:160]
    envio_telefono = (data.get("envio_telefono") or "").strip()[:20]
    if not envio_nombre or not envio_telefono:
        return jsonify({"error": "Falta el nombre o el teléfono de contacto"}), 400
    if not TELEFONO_RE.match(envio_telefono):
        return jsonify({"error": "El teléfono debe tener 9 dígitos y empezar con 9"}), 400

    # Correo de contacto: obligatorio siempre (ahí llega la confirmación del pedido).
    envio_email = (data.get("envio_email") or "").strip().lower()[:120]
    if not envio_email:
        return jsonify({"error": "Falta el correo electrónico"}), 400
    if not EMAIL_RE.match(envio_email):
        return jsonify({"error": "El correo electrónico no es válido"}), 400

    envio_tipo_documento = (data.get("envio_tipo_documento") or "").strip().lower()
    envio_numero_documento = (data.get("envio_numero_documento") or "").strip().upper()
    if envio_tipo_documento not in DOCUMENTO_RE:
        return jsonify({"error": "Elige DNI o RUC"}), 400
    if not DOCUMENTO_RE[envio_tipo_documento].match(envio_numero_documento):
        return jsonify({"error": DOCUMENTO_ERRORES[envio_tipo_documento]}), 400

    # Si es delivery, la dirección (con distrito) y la referencia son
    # obligatorias — si es recojo en tienda, no hacen falta.
    envio_direccion = (data.get("envio_direccion") or "").strip()[:200]
    envio_distrito = (data.get("envio_distrito") or "").strip()[:100]
    envio_referencia = (data.get("envio_referencia") or "").strip()[:200]
    if tipo_entrega == "delivery":
        if not envio_direccion or not envio_distrito:
            return jsonify({"error": "Falta la dirección o el distrito de entrega"}), 400
        if not DIRECCION_RE.match(envio_direccion):
            return jsonify({"error": "La dirección solo puede tener letras, números y los símbolos . * ° #"}), 400
        if not (data.get("envio_provincia") or "").strip():
            return jsonify({"error": "Falta la provincia de entrega"}), 400
        if not envio_referencia:
            return jsonify({"error": "Falta la referencia de la dirección"}), 400
        # Delivery solo en Huancayo. Se valida en el servidor (no basta con lo
        # que muestre el navegador) y se guarda el distrito de la zona.
        distrito_zona = distrito_de_entrega(envio_distrito, data.get("distrito_id"))
        if distrito_zona is None:
            return jsonify({"error": MENSAJE_FUERA_DE_ZONA}), 400
        envio_distrito = distrito_zona.nombre
        data["distrito_id"] = distrito_zona.id
        data["envio_provincia"] = PROVINCIA_ENTREGA
        data["envio_dpto"] = DEPARTAMENTO_ENTREGA

    # Recojo: en qué sede (la principal si no se elige otra). Se valida aquí que exista.
    sede_id, recojo_lugar = None, None
    if tipo_entrega == "recojo":
        try:
            sede_id, recojo_lugar = resolver_recojo(data.get("sede_id"))
        except ValueError as e:
            return jsonify({"error": str(e)}), 400

    # Tarjeta: NUNCA se pide ni se acepta número de tarjeta, CVV ni titular —
    # Culqi tokeniza esos datos directamente en el navegador del cliente y nunca
    # tocan nuestro servidor.

    # Validar stock antes de confirmar — respeta el stock por variante (talla/color)
    # cuando el producto lo usa, o el stock total del producto si no.
    #
    # Esto se hace ACÁ, al momento de pagar (justo antes de crear el pedido
    # y descontar stock de verdad), no solo cuando se agregó al carrito —
    # el carrito puede llevar minutos u horas armado, y mientras tanto otra
    # persona pudo haberse llevado el último stock de alguna variante.
    grupos_stock, variantes_cache = agrupar_por_variante(items)
    problemas_stock = validar_stock_disponible_items(items, grupos_stock, variantes_cache)
    if problemas_stock:
        return jsonify({
            "error": "Algunos productos de tu carrito ya no tienen stock suficiente",
            "items_sin_stock": problemas_stock,
        }), 409

    subtotal = round(sum(item.subtotal for item in items), 2)
    costo_envio = COSTO_ENVIO_DELIVERY if tipo_entrega == "delivery" else 0
    total = round(subtotal + costo_envio, 2)

    # Solo tarjeta/Yape reservan stock sin haber pagado todavía — a esos les
    # ponemos una ventana límite; pasado ese momento el pedido se cancela
    # solo y el stock vuelve (ver app/utils/pedidos_vencidos.py).
    fecha_limite_pago = None
    if metodo_pago in METODOS_PAGO_PASARELA:
        minutos = current_app.config["MINUTOS_LIMITE_PAGO"]
        fecha_limite_pago = datetime.utcnow() + timedelta(minutes=minutos)

    pedido = Pedido(
        numero_pedido=Pedido.generar_numero(),
        usuario_id=usuario_id,
        idempotency_key=idempotency_key,
        metodo_pago=metodo_pago,
        # Tarjeta y Yape se cobran por Culqi: el frontend abre el widget de
        # Culqi justo después de crear el pedido y manda el token a
        # /pagar, así que arrancan "pendiente" hasta que se confirme el cobro.
        estado_pago="pendiente" if metodo_pago in METODOS_PAGO_PASARELA else "no_aplica",
        fecha_limite_pago=fecha_limite_pago,
        tipo_entrega=tipo_entrega,
        subtotal=subtotal,
        costo_envio=costo_envio,
        total=total,
        envio_nombre=envio_nombre,
        envio_tipo_documento=envio_tipo_documento,
        envio_numero_documento=envio_numero_documento,
        envio_telefono=envio_telefono,
        envio_email=envio_email,
        envio_direccion=envio_direccion or None,
        envio_distrito=envio_distrito or None,
        envio_provincia=(data.get("envio_provincia") or "").strip()[:100] or None,
        envio_dpto=(data.get("envio_dpto") or "").strip()[:100] or None,
        envio_referencia=envio_referencia or None,
        # KPIs: id normalizado del distrito, si el frontend lo manda (viene
        # de los selects en cascada de /api/ubicaciones). Es opcional a
        # propósito — envio_distrito (texto libre) sigue siendo la fuente
        # de verdad para mostrar la dirección; distrito_id es solo para
        # poder agrupar KPIs geográficos sin parsear texto.
        distrito_id=data.get("distrito_id") if isinstance(data.get("distrito_id"), int) else None,
        nota=(data.get("nota") or "").strip()[:500] or None,
        sede_id=sede_id,
        recojo_lugar=recojo_lugar,
    )

    db.session.add(pedido)
    db.session.flush()  # para obtener pedido.id

    for item in items:
        detalle = DetallePedido(
            pedido_id=pedido.id,
            producto_id=item.producto_id,
            variante_id=item.variante_id,
            cantidad=item.cantidad,
            precio_unit=item.producto.precio_final,
            talla=item.talla,
            color=item.color,
            subtotal=item.subtotal,
        )
        db.session.add(detalle)
        db.session.delete(item)

    # Descuento de stock ATÓMICO a nivel de base de datos (por variante) — evita
    # sobreventa si dos compras de la misma variante llegan casi al mismo tiempo.
    error_descuento = descontar_stock(grupos_stock, variantes_cache, pedido_id=pedido.id, motivo="Venta online")
    if error_descuento:
        db.session.rollback()
        return jsonify({"error": error_descuento}), 409

    db.session.commit()
    return jsonify(pedido.to_dict()), 201


@bp.get("")
@requiere_activo
def mis_pedidos():
    usuario_id = int(get_jwt_identity())
    cancelar_pedidos_vencidos_del_usuario(usuario_id)
    pedidos = (
        Pedido.query.filter_by(usuario_id=usuario_id)
        .order_by(Pedido.fecha_creacion.desc())
        .all()
    )
    return jsonify([p.to_dict(con_detalles=False) for p in pedidos])


@bp.get("/<int:pedido_id>")
@requiere_activo
def detalle_pedido(pedido_id):
    usuario_id = int(get_jwt_identity())
    cancelar_pedidos_vencidos_del_usuario(usuario_id)
    pedido = Pedido.query.filter_by(id=pedido_id, usuario_id=usuario_id).first_or_404()
    return jsonify(pedido.to_dict(incluir_codigo=True))


@bp.post("/<int:pedido_id>/cancelar")
@requiere_activo
def cancelar_pedido(pedido_id):
    usuario_id = int(get_jwt_identity())
    # Fila bloqueada: si en este momento se está cobrando el pedido (/pagar tiene el lock
    # mientras habla con Culqi), esta cancelación espera y luego ve que ya está pagado, en vez
    # de cancelar un pedido que se acaba de cobrar y devolver su stock.
    pedido = (
        Pedido.query.filter_by(id=pedido_id, usuario_id=usuario_id)
        .with_for_update(of=Pedido)
        .first_or_404()
    )

    if not pedido.puede_pasar_a("cancelado"):
        return jsonify({
            "error": "Este pedido ya no se puede cancelar (ya está enviado, entregado o cancelado)"
        }), 400

    # Un pedido con el pago YA verificado no lo puede cancelar el cliente
    # directamente: eso restauraría el stock (vendible a otro) sin que haya
    # ninguna garantía real de que el dinero se devuelva. El reembolso de un
    # pedido pagado lo gestiona ventas desde el panel admin, que sí
    # dispara el reembolso en Culqi antes de tocar el stock.
    if pedido.estado_pago == "verificado":
        return jsonify({
            "error": "Este pedido ya fue pagado. Contáctanos para cancelarlo y gestionar tu reembolso."
        }), 403

    if pedido.estado_pago == "en_revision":
        return jsonify({
            "error": "Estamos confirmando tu pago con el banco. Espera unos minutos antes de cancelar."
        }), 409

    pedido.motivo_cancelacion = "cliente"
    # Un pago que nunca llegó a cobrarse ya no está "pendiente": así el pedido no vuelve a
    # entrar en el barrido de pedidos vencidos ni suma en "pagos pendientes" del dashboard.
    if pedido.estado_pago == "pendiente":
        pedido.estado_pago = "rechazado"
    cambiar_estado_pedido(pedido, "cancelado", cambiado_por=usuario_id)
    restaurar_stock_de_pedido(pedido, motivo="Cancelado por el cliente")
    db.session.commit()
    notificar_estado_pedido(pedido)
    return jsonify(pedido.to_dict())


@bp.post("/<int:pedido_id>/pagar")
@requiere_activo
@limiter.limit("10 per minute")
def pagar_pedido(pedido_id):
    """
    Cobra el pedido con Culqi usando el token que ya generó el widget en el
    frontend (tarjeta o Yape). A diferencia de TuPay, esto es SÍNCRONO: la
    respuesta de esta misma petición ya trae el resultado final (aprobado o
    rechazado) — no hay redirección ni webhook que esperar.

    Protección contra doble cobro (dos partes):

    1. `with_for_update()` bloquea la fila del pedido durante toda esta
       transacción. Si dos peticiones de pago llegan casi al mismo tiempo
       para el MISMO pedido (doble clic antes de que el botón se
       deshabilite, dos pestañas, reintento de red superpuesto), la segunda
       espera a que la primera termine de hacer commit antes de poder leer
       el estado — así nunca las dos pasan el chequeo "sigue pendiente" a
       la vez ni llaman a Culqi en paralelo por el mismo pedido.
    2. `pago_idempotency_key`: cubre el caso en que el cobro en Culqi SÍ se
       hizo pero la respuesta nunca le llegó al navegador (timeout, se
       cerró la pestaña, etc.) y el frontend reintenta con la misma clave.
       Como el lock de (1) ya se liberó para ese momento (la primera
       petición ya hizo commit), acá no hace falta esperar nada: si la
       clave coincide con la guardada y el pedido quedó "verificado",
       devolvemos ese mismo resultado en vez de volver a cobrar.
    """
    usuario_id = int(get_jwt_identity())
    usuario = Usuario.query.get(usuario_id)

    data = request.get_json(force=True) or {}
    token_id = (data.get("token_id") or "").strip()
    pago_idempotency_key = (data.get("idempotency_key") or "").strip()[:64] or None

    pedido = (
        Pedido.query.filter_by(id=pedido_id, usuario_id=usuario_id)
        .with_for_update(of=Pedido)
        .first_or_404()
    )

    if (
        pago_idempotency_key
        and pedido.estado_pago == "verificado"
        and pedido.pago_idempotency_key == pago_idempotency_key
    ):
        db.session.commit()  # libera el lock; no hubo cambios que guardar
        return jsonify(pedido.to_dict())

    if pedido.metodo_pago not in METODOS_PAGO_PASARELA:
        db.session.rollback()
        return jsonify({"error": "Este pedido no se paga por pasarela"}), 400
    if pedido.estado == "cancelado":
        db.session.rollback()
        return jsonify({"error": "Este pedido está cancelado"}), 400
    if pedido.estado_pago != "pendiente":
        db.session.rollback()
        return jsonify({"error": "Este pedido ya no necesita pago por pasarela"}), 400
    if pedido.esta_vencido:
        # Se pasó el plazo de pago: liberamos el stock que tenía reservado
        # ahora mismo (ya tenemos el lock de la fila) en vez de esperar al
        # cron/chequeo lazy, para no dejarlo "flotando" un rato más.
        pedido.estado_pago = "rechazado"
        # El stock solo vuelve si el pedido de verdad se cancela: uno que ya avanzó (por
        # ejemplo despachado) se queda con su mercadería.
        if pedido.puede_pasar_a("cancelado"):
            pedido.motivo_cancelacion = "vencimiento_pago"
            cambiar_estado_pedido(pedido, "cancelado", cambiado_por=usuario_id)
            restaurar_stock_de_pedido(pedido, motivo="Vencimiento del plazo de pago")
        db.session.commit()
        notificar_estado_pedido(pedido)
        return jsonify({
            "error": "El tiempo para pagar este pedido venció y el stock ya se liberó. Vuelve a intentar la compra."
        }), 410
    if not token_id:
        db.session.rollback()
        return jsonify({"error": "Falta el token de pago generado por el checkout"}), 400
    if not culqi_configurado():
        db.session.rollback()
        return jsonify({"error": "El cobro automático todavía no está disponible, inténtalo más tarde"}), 503

    # Guardamos la clave ANTES de llamar a Culqi. No se persiste todavía
    # (sigue en la misma transacción/lock), pero así queda lista para
    # guardarse junto con el resultado del cobro en el mismo commit de abajo.
    pedido.pago_idempotency_key = pago_idempotency_key

    ok, cargo_id, error = crear_cargo(pedido, usuario, token_id, data.get("email"))
    if ok is INCIERTO:
        # Culqi no respondió a tiempo o respondió algo inesperado: el cobro PUDO hacerse. El
        # pedido pasa a "en revisión" (no vence, no se puede volver a pagar ni cancelar) hasta
        # que alguien del equipo lo confirme o lo rechace mirando el panel de Culqi. Así el
        # cliente no paga dos veces ni pierde un pedido que sí pagó.
        pedido.estado_pago = "en_revision"
        db.session.commit()
        current_app.logger.warning(
            f"Pago del pedido {pedido.id} en revisión: Culqi no confirmó el resultado del cargo."
        )
        return jsonify({
            **pedido.to_dict(),
            "mensaje": "Estamos confirmando tu pago con el banco. Te avisaremos por correo; no vuelvas a pagar.",
        }), 202
    if not ok:
        # Rechazo del banco o de Culqi — el pedido queda "pendiente" tal
        # cual, así el cliente puede intentar de nuevo (otra tarjeta, etc.)
        # sin que quede un pedido fantasma marcado como rechazado.
        # KPIs: el intento igual queda registrado (para tasa de rechazo),
        # en una transacción separada porque el resto del cambio se descarta.
        db.session.rollback()
        db.session.add(IntentoPago(
            pedido_id=pedido.id, monto=pedido.total, estado="rechazado",
            motivo_rechazo=error,
        ))
        db.session.commit()
        return jsonify({"error": error}), 402

    pedido.culqi_cargo_id = cargo_id
    pedido.estado_pago = "verificado"
    pedido.fecha_pago = datetime.utcnow()
    if pedido.estado == "pendiente":
        cambiar_estado_pedido(pedido, "confirmado", cambiado_por=usuario_id)
    db.session.add(IntentoPago(
        pedido_id=pedido.id, monto=pedido.total, estado="aprobado",
        codigo_culqi=cargo_id,
    ))
    db.session.commit()
    notificar_pago_confirmado(pedido)
    return jsonify(pedido.to_dict())

@bp.get("/<int:pedido_id>/boleta")
@requiere_activo
def boleta_pedido(pedido_id):
    usuario_id = int(get_jwt_identity())
    pedido = Pedido.query.filter_by(id=pedido_id, usuario_id=usuario_id).first_or_404()
    return responder_boleta(pedido)
