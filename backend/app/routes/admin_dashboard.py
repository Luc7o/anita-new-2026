"""
Panel "Necesita tu atención" del dashboard.

A diferencia de las estadísticas (que son números para mirar), esto es una
lista corta de cosas pendientes que alguien tiene que hacer hoy, con enlace
directo. Cada rol recibe SOLO los pendientes de las áreas que puede ver:
un Almacén no ve reclamos, un Ventas no ve proveedores, etc. (permisos en
app/roles.py). Por eso este endpoint está abierto a todos los roles del panel
y es el servidor quien decide qué entra en la respuesta.
"""
from datetime import datetime, timedelta

from flask import Blueprint, g, jsonify
from sqlalchemy.orm import joinedload, selectinload

from app.extensions import db
from app.models import Compra, DetalleCompra, Pedido, Producto, Reclamacion
from app.roles import (
    ROLES_ADMIN,
    CAJERO,
    PUEDE_VER_PEDIDOS,
    PUEDE_VER_PRODUCTOS,
    PUEDE_VER_RECLAMACIONES,
    PUEDE_VER_ALMACEN,
    PUEDE_VER_DASHBOARD_VENTAS,
    SUPERADMIN,
)
from app.utils.decorators import requiere_roles

bp = Blueprint("admin_dashboard", __name__, url_prefix="/api/admin/dashboard")

# Un reclamo "por vencer" es uno cuyo plazo legal termina en esta cantidad de
# días corridos o menos.
DIAS_AVISO_RECLAMO = 3


def _item(clave, cantidad, singular, plural, enlace, urgente):
    return {
        "clave": clave,
        "cantidad": cantidad,
        "texto": f"{cantidad} {singular if cantidad == 1 else plural}",
        "enlace": enlace,
        "urgente": urgente,
    }


@bp.get("/atencion")
@requiere_roles(*[r for r in ROLES_ADMIN if r != CAJERO])
def atencion():
    rol = g.usuario.rol
    items = []

    if rol in PUEDE_VER_RECLAMACIONES:
        hoy = (datetime.utcnow() - timedelta(hours=5)).date()  # hora de Perú
        pendientes = Reclamacion.query.filter_by(estado="pendiente").all()
        vencidos = sum(1 for r in pendientes if r.fecha_limite < hoy)
        por_vencer = sum(
            1 for r in pendientes
            if 0 <= (r.fecha_limite - hoy).days <= DIAS_AVISO_RECLAMO
        )
        al_dia = len(pendientes) - vencidos - por_vencer
        link = "/admin/reclamaciones"
        if vencidos:
            items.append(_item("reclamos_vencidos", vencidos,
                               "reclamo con el plazo vencido", "reclamos con el plazo vencido", link, True))
        if por_vencer:
            items.append(_item("reclamos_por_vencer", por_vencer,
                               "reclamo por vencer (3 días o menos)", "reclamos por vencer (3 días o menos)", link, True))
        if al_dia:
            items.append(_item("reclamos_pendientes", al_dia,
                               "reclamo por responder", "reclamos por responder", link, False))

    if rol in PUEDE_VER_PEDIDOS:
        link = "/admin/pedidos"
        pedidos_query = Pedido.query
        if rol == "ventas":
            pedidos_query = pedidos_query.filter(Pedido.origen == "online", Pedido.tipo_entrega == "delivery")
        reembolsos = pedidos_query.filter(Pedido.estado_pago.in_(("reembolso_pendiente", "reembolsando"))).count()
        revisar = pedidos_query.filter_by(estado_pago="en_revision").count()
        pendientes = pedidos_query.filter_by(estado="pendiente").count()
        if reembolsos:
            items.append(_item("reembolsos_pendientes", reembolsos,
                               "reembolso pendiente", "reembolsos pendientes", link, True))
        if revisar:
            items.append(_item("pagos_por_revisar", revisar,
                               "pago por revisar", "pagos por revisar", link, False))
        if pendientes:
            items.append(_item("pedidos_pendientes", pendientes,
                               "pedido pendiente", "pedidos pendientes", link, False))

    if rol in PUEDE_VER_PRODUCTOS:
        link = "/admin/almacen?vista=stock" if rol in PUEDE_VER_ALMACEN else "/admin/productos"
        estados = [
            p.estado_stock
            for p in Producto.query.filter_by(activo=True).options(selectinload(Producto.variantes)).all()
        ]
        sin_stock = estados.count("agotado")
        bajo_stock = estados.count("bajo")
        if sin_stock:
            items.append(_item("productos_sin_stock", sin_stock,
                               "producto sin stock", "productos sin stock", link, True))
        if bajo_stock:
            items.append(_item("productos_bajo_stock", bajo_stock,
                               "producto con poco stock", "productos con poco stock", link, False))

    # Lo urgente primero; dentro de cada grupo se respeta el orden de arriba.
    items.sort(key=lambda i: not i["urgente"])
    return jsonify({"items": items})


# ---------------------------------------------------------------------------
# Bandeja de pendientes (Inicio del panel)
# ---------------------------------------------------------------------------
# Como /atencion, pero con el DETALLE de cada pendiente para resolverlo desde el
# Inicio sin entrar a otra pantalla: qué pedido reembolsar, qué pago confirmar,
# qué recojo entregar, qué reclamo responder, qué producto se agotó. Cada rol
# recibe solo sus áreas (mismos permisos que las pantallas de cada cosa).

LIMITE_LISTA = 8
VENTA_CONFIRMADA = db.or_(
    Pedido.estado_pago == "verificado",
    db.and_(Pedido.estado_pago == "no_aplica", Pedido.estado == "entregado"),
)


def _resumen_pedido(p):
    return {
        "id": p.id,
        "numero_pedido": p.numero_pedido,
        "cliente": p.cliente.nombre_completo if p.cliente else (p.envio_nombre or None),
        "total": float(p.total or 0),
        "metodo_pago": p.metodo_pago,
        "tipo_entrega": p.tipo_entrega,
        "fecha_creacion": p.fecha_creacion.isoformat(),
    }


@bp.get("/bandeja")
@requiere_roles(*[r for r in ROLES_ADMIN if r != CAJERO])
def bandeja():
    rol = g.usuario.rol
    ahora = datetime.utcnow()
    hoy_lima = (ahora - timedelta(hours=5)).date()
    data = {"rol": rol}

    if rol in PUEDE_VER_PEDIDOS:
        q = Pedido.query.options(joinedload(Pedido.cliente))
        if rol == "ventas":  # Ventas gestiona solo los pedidos online de delivery
            q = q.filter(Pedido.origen == "online", Pedido.tipo_entrega == "delivery")
        reembolsos = q.filter(Pedido.estado_pago.in_(("reembolso_pendiente", "reembolsando"))).order_by(Pedido.fecha_creacion).all()
        revision = q.filter(Pedido.estado_pago == "en_revision").order_by(Pedido.fecha_creacion).all()
        # Las ventas en tienda quedan "confirmado", pero se entregan en el momento: no hay nada que preparar.
        por_preparar = q.filter(Pedido.origen == "online", Pedido.estado.in_(("confirmado", "preparando")))
        data["reembolsos"] = [
            {**_resumen_pedido(p), "reembolsando": p.estado_pago == "reembolsando"} for p in reembolsos[:LIMITE_LISTA]
        ]
        data["reembolsos_total"] = len(reembolsos)
        data["pagos_revision"] = [_resumen_pedido(p) for p in revision[:LIMITE_LISTA]]
        data["pagos_revision_total"] = len(revision)
        filas = por_preparar.with_entities(Pedido.tipo_entrega, Pedido.fecha_creacion).all()
        data["por_preparar"] = {
            "total": len(filas),
            "delivery": sum(1 for t, _ in filas if t == "delivery"),
            "recojo": sum(1 for t, _ in filas if t == "recojo"),
            "mas_antiguo": min(f for _, f in filas).isoformat() if filas else None,
        }
        data["pendientes_pago"] = q.filter(Pedido.estado == "pendiente").count()

    if rol == SUPERADMIN:  # recojos listos: los entregan caja y superadmin (la caja no usa el Inicio)
        recojos = (
            Pedido.query.options(joinedload(Pedido.cliente))
            .filter(Pedido.origen == "online", Pedido.tipo_entrega == "recojo", Pedido.estado == "listo_recojo")
            .order_by(Pedido.fecha_creacion).all()
        )
        data["recojos"] = [_resumen_pedido(p) for p in recojos[:LIMITE_LISTA]]
        data["recojos_total"] = len(recojos)

    if rol in PUEDE_VER_RECLAMACIONES:
        reclamos = Reclamacion.query.filter_by(estado="pendiente").order_by(Reclamacion.fecha_limite).all()
        data["reclamos"] = [{
            "id": r.id,
            "codigo": r.codigo,
            "tipo": r.tipo,
            "bien": r.bien_descripcion,
            "detalle": (r.detalle or "")[:160],
            "pedido_consumidor": (r.pedido_consumidor or "")[:120],
            "fecha_limite": r.fecha_limite.isoformat(),
            "dias_restantes": (r.fecha_limite - hoy_lima).days,
        } for r in reclamos[:LIMITE_LISTA]]
        data["reclamos_total"] = len(reclamos)

    if rol in PUEDE_VER_PRODUCTOS:
        activos = Producto.query.filter_by(activo=True).options(selectinload(Producto.variantes)).all()
        resumen = lambda p: {"id": p.id, "nombre": p.nombre, "sku": p.sku, "stock": p.stock_total, "minimo": p.stock_minimo}
        data["agotados"] = [resumen(p) for p in activos if p.estado_stock == "agotado"][:LIMITE_LISTA]
        data["poco_stock"] = sorted(
            (resumen(p) for p in activos if p.estado_stock == "bajo"), key=lambda x: x["stock"]
        )[:LIMITE_LISTA]
        # Dados de alta al registrar una compra: ya están en el almacén, pero no se venden hasta
        # que alguien les ponga precio y fotos (se publican al guardarlos en Catálogo). Si su
        # compra se anuló y no tiene otra vigente, no hay nada que completar.
        con_compra_vigente = (
            db.session.query(DetalleCompra.id)
            .join(Compra, Compra.id == DetalleCompra.compra_id)
            .filter(DetalleCompra.producto_id == Producto.id, Compra.estado != "anulada")
            .exists()
        )
        por_completar = (
            Producto.query.filter(Producto.activo.is_(False), Producto.precio <= 0, con_compra_vigente)
            .options(selectinload(Producto.variantes)).order_by(Producto.fecha_creacion).all()
        )
        data["por_completar"] = [resumen(p) for p in por_completar[:LIMITE_LISTA]]
        data["por_completar_total"] = len(por_completar)

    if rol in PUEDE_VER_DASHBOARD_VENTAS:
        inicio_hoy = datetime(hoy_lima.year, hoy_lima.month, hoy_lima.day) + timedelta(hours=5)
        fila = db.session.query(db.func.coalesce(db.func.sum(Pedido.total), 0), db.func.count(Pedido.id)).filter(
            VENTA_CONFIRMADA, Pedido.fecha_creacion >= inicio_hoy
        ).one()
        data["hoy"] = {"ventas": float(fila[0] or 0), "pedidos": int(fila[1] or 0)}

    return jsonify(data)
