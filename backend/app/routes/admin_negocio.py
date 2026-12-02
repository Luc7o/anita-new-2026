"""
Sección «Negocio» del panel: cómo va la tienda en un periodo cualquiera.

Un solo endpoint con todo lo que la pantalla responde, ordenado en cuatro preguntas:
¿cuánto vendí?, ¿qué se vende?, ¿de dónde vienen?, ¿dónde se pierden? (más los tiempos de
atención). El mismo resumen alimenta el bloque «Tus ventas» del Inicio (últimos 30 días).

Criterios iguales al resto del panel y a los reportes:
- «Venta confirmada» = pago verificado, o pago que no aplica y pedido entregado.
- Los días se cuentan en hora de Lima (UTC-5).
- Cada cifra se compara con el periodo anterior del mismo largo.
"""
from datetime import datetime, timedelta

from flask import Blueprint, jsonify, request

from app.extensions import db
from app.models import Categoria, DetallePedido, EventoAnalitica, ItemCarrito, Pedido, Producto, UbigeoDistrito
from app.roles import PUEDE_VER_DASHBOARD_VENTAS
from app.utils.decorators import requiere_roles

bp = Blueprint("admin_negocio", __name__, url_prefix="/api/admin/negocio")

LIMA = timedelta(hours=5)
MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]
METODOS = {"efectivo": "Efectivo", "yape": "Yape", "tarjeta": "Tarjeta"}
MOTIVOS_CANCELACION = {
    "vencimiento_pago": "Venció el plazo de pago",
    "cliente": "Lo canceló el cliente",
    "sin_stock": "Sin stock",
    "pago_rechazado": "Pago rechazado",
}
PASOS_EMBUDO = [
    ("vista_producto", "Vieron un producto"),
    ("agregar_carrito", "Agregaron al carrito"),
    ("inicio_checkout", "Empezaron a pagar"),
    ("compra_completada", "Compraron"),
]


def venta_confirmada():
    return db.or_(
        Pedido.estado_pago == "verificado",
        db.and_(Pedido.estado_pago == "no_aplica", Pedido.estado == "entregado"),
    )


def _rango():
    """(desde, hasta) como fechas de Lima, ambos inclusive. Por defecto, los últimos 30 días."""
    hoy = (datetime.utcnow() - LIMA).date()
    try:
        desde = datetime.strptime(request.args["desde"], "%Y-%m-%d").date() if request.args.get("desde") else hoy - timedelta(days=29)
        hasta = datetime.strptime(request.args["hasta"], "%Y-%m-%d").date() if request.args.get("hasta") else hoy
    except ValueError:
        return None
    if desde > hasta:
        return None
    return desde, hasta


def _utc(fecha):
    """Medianoche de Lima de esa fecha, en UTC (como se guardan los pedidos)."""
    return datetime(fecha.year, fecha.month, fecha.day) + LIMA


def _ventas(desde, hasta):
    return Pedido.query.filter(
        venta_confirmada(),
        Pedido.fecha_creacion >= _utc(desde),
        Pedido.fecha_creacion < _utc(hasta + timedelta(days=1)),
    )


def _suma(filas):
    total = round(sum(float(p.total or 0) for p in filas), 2)
    return {"total": total, "pedidos": len(filas), "ticket_promedio": round(total / len(filas), 2) if filas else 0}


def _agrupar(filas, clave, etiqueta=lambda k: k):
    acc = {}
    for p in filas:
        k = clave(p)
        g = acc.setdefault(k, {"clave": k, "label": etiqueta(k), "total": 0.0, "pedidos": 0})
        g["total"] += float(p.total or 0)
        g["pedidos"] += 1
    return sorted(({**g, "total": round(g["total"], 2)} for g in acc.values()), key=lambda g: -g["total"])


def _meses_atras(hoy, n):
    indice = hoy.year * 12 + hoy.month - 1 - n
    return indice // 12, indice % 12 + 1


@bp.get("/resumen")
@requiere_roles(*PUEDE_VER_DASHBOARD_VENTAS)
def resumen():
    rango = _rango()
    if not rango:
        return jsonify({"error": "Fechas inválidas: usa YYYY-MM-DD y que «desde» no sea posterior a «hasta»"}), 400
    desde, hasta = rango
    dias = (hasta - desde).days + 1
    antes_hasta = desde - timedelta(days=1)
    antes_desde = antes_hasta - timedelta(days=dias - 1)

    filas = _ventas(desde, hasta).all()
    previas = _ventas(antes_desde, antes_hasta).all()

    # --- ¿Cuánto vendí? -----------------------------------------------------------------
    if dias <= 62:
        por_dia = {}
        for p in filas:
            d = (p.fecha_creacion - LIMA).date()
            por_dia[d] = por_dia.get(d, 0.0) + float(p.total or 0)
        serie = []
        d = desde
        while d <= hasta:
            serie.append({"clave": d.isoformat(), "etiqueta": f"{d.day} {MESES[d.month - 1].lower()}", "total": round(por_dia.get(d, 0.0), 2)})
            d += timedelta(days=1)
        unidad = "dia"
    else:
        por_mes = {}
        for p in filas:
            l = p.fecha_creacion - LIMA
            por_mes[(l.year, l.month)] = por_mes.get((l.year, l.month), 0.0) + float(p.total or 0)
        serie = []
        a, m = desde.year, desde.month
        while (a, m) <= (hasta.year, hasta.month):
            serie.append({"clave": f"{a}-{m:02d}", "etiqueta": MESES[m - 1], "total": round(por_mes.get((a, m), 0.0), 2)})
            m += 1
            if m == 13:
                a, m = a + 1, 1
        unidad = "mes"

    # Los últimos 6 meses COMPLETOS más el mes en curso (aparte, marcado «en_curso»): es la
    # tendencia de fondo. El mes en curso no se dibuja en la línea para que no parezca una caída.
    hoy = (datetime.utcnow() - LIMA).date()
    a0, m0 = _meses_atras(hoy, 6)
    inicio_6m = datetime(a0, m0, 1).date()
    por_mes6 = {}
    for p in _ventas(inicio_6m, hoy).with_entities(Pedido.fecha_creacion, Pedido.total).all():
        l = p.fecha_creacion - LIMA
        por_mes6[(l.year, l.month)] = por_mes6.get((l.year, l.month), 0.0) + float(p.total or 0)
    meses6 = []
    for n in range(6, -1, -1):
        a, m = _meses_atras(hoy, n)
        meses6.append({"clave": f"{a}-{m:02d}", "etiqueta": MESES[m - 1], "total": round(por_mes6.get((a, m), 0.0), 2), "en_curso": n == 0})

    # --- ¿Qué se vende? -----------------------------------------------------------------
    ids = [p.id for p in filas]
    categorias, productos = [], []
    if ids:
        categorias = [
            {"nombre": nombre, "total": round(float(total), 2), "unidades": int(unidades)}
            for nombre, total, unidades in db.session.query(
                Categoria.nombre, db.func.sum(DetallePedido.subtotal), db.func.sum(DetallePedido.cantidad)
            )
            .join(Producto, Producto.categoria_id == Categoria.id)
            .join(DetallePedido, DetallePedido.producto_id == Producto.id)
            .filter(DetallePedido.pedido_id.in_(ids))
            .group_by(Categoria.id)
            .order_by(db.func.sum(DetallePedido.subtotal).desc())
            .all()
        ]
        top = (
            db.session.query(Producto, db.func.sum(DetallePedido.cantidad), db.func.sum(DetallePedido.subtotal))
            .join(DetallePedido, DetallePedido.producto_id == Producto.id)
            .filter(DetallePedido.pedido_id.in_(ids))
            .group_by(Producto.id)
            .order_by(db.func.sum(DetallePedido.subtotal).desc())
            .limit(5)
            .all()
        )
        productos = [
            {"id": pr.id, "nombre": pr.nombre, "sku": pr.sku, "imagen_url": pr.imagen_principal,
             "unidades": int(u), "total": round(float(t), 2)}
            for pr, u, t in top
        ]

    # --- ¿De dónde vienen? --------------------------------------------------------------
    distritos = {}
    nombres = dict(db.session.query(UbigeoDistrito.id, UbigeoDistrito.nombre).filter(
        UbigeoDistrito.id.in_({p.distrito_id for p in filas if p.distrito_id})
    ).all()) if any(p.distrito_id for p in filas) else {}
    for p in filas:
        if p.distrito_id and p.tipo_entrega == "delivery":
            g = distritos.setdefault(p.distrito_id, {"nombre": nombres.get(p.distrito_id, "—"), "total": 0.0, "pedidos": 0})
            g["total"] += float(p.total or 0)
            g["pedidos"] += 1
    en_linea = [p for p in filas if (p.origen or "online") == "online"]

    # --- ¿Dónde se pierden? -------------------------------------------------------------
    conteos = dict(
        db.session.query(EventoAnalitica.tipo_evento, db.func.count(EventoAnalitica.id))
        .filter(EventoAnalitica.creado_en >= _utc(desde), EventoAnalitica.creado_en < _utc(hasta + timedelta(days=1)))
        .group_by(EventoAnalitica.tipo_evento)
        .all()
    )
    visitantes = db.session.query(db.func.count(db.func.distinct(EventoAnalitica.sesion_id))).filter(
        EventoAnalitica.tipo_evento == "vista_pagina",
        EventoAnalitica.creado_en >= _utc(desde),
        EventoAnalitica.creado_en < _utc(hasta + timedelta(days=1)),
    ).scalar() or 0
    cancelados = (
        db.session.query(Pedido.motivo_cancelacion, db.func.count(Pedido.id))
        .filter(
            Pedido.estado == "cancelado",
            Pedido.fecha_creacion >= _utc(desde),
            Pedido.fecha_creacion < _utc(hasta + timedelta(days=1)),
        )
        .group_by(Pedido.motivo_cancelacion)
        .order_by(db.func.count(Pedido.id).desc())
        .all()
    )
    ahora = datetime.utcnow()
    carritos = [f for (f,) in db.session.query(ItemCarrito.fecha_creacion).all()]

    # --- Tiempos de atención ------------------------------------------------------------
    pagados = [p for p in filas if p.fecha_pago and p.origen == "online"]
    entregados = [p for p in filas if p.fecha_entregado]
    horas = lambda pares: round(sum(pares) / len(pares), 1) if pares else None

    return jsonify({
        "desde": desde.isoformat(),
        "hasta": hasta.isoformat(),
        "dias": dias,
        "actual": _suma(filas),
        "anterior": {**_suma(previas), "desde": antes_desde.isoformat(), "hasta": antes_hasta.isoformat()},
        "serie": serie,
        "unidad": unidad,
        "meses": meses6,
        "categorias": categorias,
        "productos": productos,
        "por_origen": _agrupar(filas, lambda p: p.origen or "online", lambda k: Pedido.ORIGENES.get(k, k)),
        "por_metodo": _agrupar(filas, lambda p: p.metodo_pago or "—", lambda k: METODOS.get(k, k)),
        "por_entrega": _agrupar(en_linea, lambda p: p.tipo_entrega or "—", lambda k: Pedido.TIPOS_ENTREGA.get(k, k)),
        "distritos": sorted(({**g, "total": round(g["total"], 2)} for g in distritos.values()), key=lambda g: -g["total"])[:8],
        "visitas": {"vistas": int(conteos.get("vista_pagina", 0)), "visitantes": int(visitantes)},
        "embudo": [{"clave": c, "paso": label, "cantidad": int(conteos.get(c, 0))} for c, label in PASOS_EMBUDO],
        "cancelaciones": [
            {"motivo": MOTIVOS_CANCELACION.get(m, m or "Sin motivo"), "cantidad": int(n)} for m, n in cancelados
        ],
        "carritos_abandonados": {
            "total": len(carritos),
            "mas_de_48h": sum(1 for f in carritos if ahora - f >= timedelta(hours=48)),
        },
        "tiempos": {
            "pago_horas": horas([(p.fecha_pago - p.fecha_creacion).total_seconds() / 3600 for p in pagados]),
            "entrega_horas": horas([(p.fecha_entregado - p.fecha_creacion).total_seconds() / 3600 for p in entregados]),
        },
    })
