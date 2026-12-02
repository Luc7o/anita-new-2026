import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useConfirm } from "../../components/ConfirmDialog.jsx";
import ErrorCarga from "../../components/ErrorCarga.jsx";
import { SkeletonPanelAdmin } from "../../components/admin/EsqueletosAdmin.jsx";
import GraficoLinea from "../../components/admin/GraficoLinea.jsx";
import { rutaAdmin } from "../../lib/appMode.js";
import {
  PUEDE_GESTIONAR_PRODUCTOS, PUEDE_GESTIONAR_REEMBOLSOS, PUEDE_REGISTRAR_COMPRAS, PUEDE_VER_ALMACEN,
  PUEDE_VER_DASHBOARD, PUEDE_VER_DASHBOARD_VENTAS,
} from "../../roles.js";

// Inicio del panel: arriba «Tus ventas» (últimos 30 días, con el gráfico de línea) y debajo la
// bandeja de pendientes, ordenada por urgencia. Cada pendiente se resuelve AHÍ MISMO: reembolsar,
// confirmar un pago que quedó en revisión, entregar un recojo con su código, ocultar un producto
// agotado… Sin pendientes, «Todo al día». Cada rol ve solo lo suyo (lo decide el servidor).

const soles = (n) => `S/ ${Number(n || 0).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const solesCorto = (n) => `S/ ${Number(n || 0).toLocaleString("es-PE", { maximumFractionDigits: 0 })}`;
const fechaCorta = (iso) => new Date(iso).toLocaleDateString("es-PE", { day: "numeric", month: "short" });
const METODO = { tarjeta: "tarjeta", yape: "Yape", efectivo: "efectivo" };
const porcentaje = (actual, anterior) => (anterior > 0 ? ((actual - anterior) / anterior) * 100 : null);

export default function AdminInicio() {
  const { usuario } = useAuth();
  const rol = usuario?.rol;
  const verVentas = PUEDE_VER_DASHBOARD_VENTAS.includes(rol);
  const [bandeja, setBandeja] = useState(null);
  const [ventas, setVentas] = useState(null);
  const [error, setError] = useState(false);

  const cargar = useCallback(async () => {
    setError(false);
    try {
      const [b, v] = await Promise.all([api.adminBandeja(), verVentas ? api.adminNegocio() : null]);
      setBandeja(b);
      setVentas(v);
    } catch {
      setError(true);
    }
  }, [verVentas]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  if (error) return <ErrorCarga onReintentar={cargar} />;
  if (!bandeja) return <SkeletonPanelAdmin etiqueta="Cargando tu inicio" />;

  const grupos = armarGrupos(bandeja);
  // Cada pago o recojo cuenta como un pendiente, aunque se muestren juntos en un solo bloque.
  const cuenta = (items) => items.reduce((m, it) => m + (it.cuenta || 1), 0);
  const total = grupos.reduce((n, g) => n + cuenta(g.items), 0);
  const fecha = new Date().toLocaleDateString("es-PE", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="mx-auto max-w-5xl">
      <p className="ceja first-letter:uppercase">{fecha}</p>
      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="titulo-revista text-4xl text-plum sm:text-5xl">
          {total ? `${total} ${total === 1 ? "pendiente" : "pendientes"}` : <>Todo <em>al día.</em></>}
        </h1>
        {bandeja.hoy && (
          <p className="text-sm text-plum-soft">
            Hoy: <b className="text-plum">{soles(bandeja.hoy.ventas)}</b> vendidos · <b className="text-plum">{bandeja.hoy.pedidos}</b>{" "}
            {bandeja.hoy.pedidos === 1 ? "pedido" : "pedidos"}
          </p>
        )}
      </div>

      {ventas && <TusVentas datos={ventas} verNegocio={PUEDE_VER_DASHBOARD.includes(rol)} />}

      {total === 0 ? (
        <div className="mt-10 border-t border-plum/15 py-12 text-center">
          <svg viewBox="0 0 64 64" width="56" height="56" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mx-auto text-berry">
            <circle cx="32" cy="32" r="29" /><path d="M19 33l9 9 17-19" />
          </svg>
          <p className="mx-auto mt-4 max-w-md text-plum-soft">
            No hay pagos por revisar, reembolsos, recojos ni reclamos abiertos. Cuando entre algo nuevo aparece aquí, ordenado por urgencia.
          </p>
        </div>
      ) : (
        grupos.map((g) => g.items.length > 0 && (
          <section key={g.id} aria-labelledby={`grupo-${g.id}`} className="mt-10">
            <h2 id={`grupo-${g.id}`} className={`ceja border-b-2 pb-2.5 ${g.id === "urgente" ? "border-peligro !text-peligro" : "border-plum !text-plum"}`}>
              {g.titulo} · {cuenta(g.items)}
            </h2>
            {g.items.map((item) => (
              <Pendiente key={item.clave} item={item} rol={rol} alTerminar={cargar} />
            ))}
          </section>
        ))
      )}
    </div>
  );
}

// --- Tus ventas -------------------------------------------------------------------------

function TusVentas({ datos, verNegocio }) {
  const { actual, anterior, serie, por_metodo: metodos, categorias, por_origen: origenes } = datos;
  const cambio = porcentaje(actual.total, anterior.total);
  const enLinea = origenes.find((o) => o.clave === "online");
  const pctLinea = actual.total ? Math.round(((enLinea?.total || 0) / actual.total) * 100) : 0;
  const totalCat = categorias.reduce((s, c) => s + c.total, 0) || 1;
  const COLORES = ["bg-plum", "bg-berry", "bg-[#d9b48c]", "bg-plum/40"];

  return (
    <section aria-labelledby="tus-ventas" className="mt-8 border-y border-plum/15 py-6" style={{ borderTopWidth: 2, borderTopColor: "rgb(var(--c-plum))" }}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="tus-ventas" className="ceja !text-plum">Tus ventas · últimos 30 días</h2>
        {verNegocio && <Link to={rutaAdmin("/negocio")} className="text-sm font-bold text-berry hover:underline">Ver todo en Negocio →</Link>}
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-8">
        <div className="min-w-[15rem] flex-1">
          <p className="text-5xl font-extrabold tracking-tight text-plum">{solesCorto(actual.total)}</p>
          {cambio != null && (
            <p className={`mt-2 text-sm font-semibold ${cambio >= 0 ? "text-exito" : "text-peligro"}`}>
              {cambio >= 0 ? "▲" : "▼"} {Math.abs(Math.round(cambio))}% frente a los 30 días anteriores
            </p>
          )}
          <div className="mt-4 flex gap-6 text-xs text-plum-soft">
            <span><b className="block text-xl font-extrabold text-plum">{actual.pedidos}</b>pedidos</span>
            <span><b className="block text-xl font-extrabold text-plum">{solesCorto(actual.ticket_promedio)}</b>ticket promedio</span>
            <span><b className="block text-xl font-extrabold text-plum">{pctLinea}%</b>en línea</span>
          </div>
        </div>
        <div className="min-w-[18rem] flex-[2]">
          <GraficoLinea puntos={serie} cambio={cambio} textoCambio="vs. 30 días antes" modo="dias" alto={170} etiquetaFinal={solesCorto(actual.total)} />
        </div>
      </div>
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-8 sm:grid-cols-2">
        <div>
          <p className="ceja">Cómo te pagan</p>
          {actual.total ? (
            <>
              <div className="mt-2.5 flex h-3 overflow-hidden" role="img" aria-label={metodos.map((m) => `${m.label} ${Math.round((m.total / actual.total) * 100)}%`).join(", ")}>
                {metodos.map((m, i) => <span key={m.clave} className={COLORES[i % COLORES.length]} style={{ width: `${(m.total / actual.total) * 100}%` }} />)}
              </div>
              <div className="mt-2.5 flex flex-wrap gap-4 text-sm text-plum">
                {metodos.map((m, i) => (
                  <span key={m.clave} className="inline-flex items-center gap-1.5">
                    <span className={`h-2.5 w-2.5 ${COLORES[i % COLORES.length]}`} aria-hidden="true" />
                    {m.label} <b>{Math.round((m.total / actual.total) * 100)}%</b>
                  </span>
                ))}
              </div>
            </>
          ) : <p className="mt-2 text-sm text-plum-soft">Sin ventas en este periodo.</p>}
        </div>
        <div>
          <p className="ceja">Qué se vende</p>
          <div className="mt-2 grid gap-1.5 text-sm text-plum">
            {categorias.slice(0, 4).map((c) => (
              <div key={c.nombre} className="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-2.5">
                <span className="truncate">{c.nombre}</span>
                <span className="h-2 bg-plum" style={{ width: `${(c.total / categorias[0].total) * 100}%` }} aria-hidden="true" />
                <b className="text-right">{Math.round((c.total / totalCat) * 100)}%</b>
              </div>
            ))}
            {!categorias.length && <p className="text-plum-soft">Sin ventas en este periodo.</p>}
          </div>
        </div>
      </div>
    </section>
  );
}

// --- Bandeja ------------------------------------------------------------------------------

function armarGrupos(b) {
  const urgente = [];
  const hoy = [];
  const semana = [];
  (b.reembolsos || []).forEach((p) => urgente.push({ clave: `reembolso-${p.id}`, tipo: "reembolso", pedido: p }));
  (b.agotados || []).forEach((p) => urgente.push({ clave: `agotado-${p.id}`, tipo: "agotado", producto: p }));
  (b.reclamos || []).forEach((r) =>
    (r.dias_restantes <= 3 ? urgente : semana).push({ clave: `reclamo-${r.id}`, tipo: "reclamo", reclamo: r }),
  );
  if (b.pagos_revision?.length) hoy.push({ clave: "revisiones", tipo: "revisiones", pedidos: b.pagos_revision, total: b.pagos_revision_total, cuenta: b.pagos_revision_total });
  if (b.recojos?.length) hoy.push({ clave: "recojos", tipo: "recojos", pedidos: b.recojos, total: b.recojos_total, cuenta: b.recojos_total });
  if (b.por_preparar?.total) hoy.push({ clave: "por-preparar", tipo: "preparar", datos: b.por_preparar });
  if (b.poco_stock?.length) semana.push({ clave: "poco-stock", tipo: "poco_stock", productos: b.poco_stock });
  if (b.pendientes_pago) semana.push({ clave: "sin-pagar", tipo: "sin_pagar", cantidad: b.pendientes_pago });
  return [
    { id: "urgente", titulo: "Urgente", items: urgente },
    { id: "hoy", titulo: "Para hoy", items: hoy },
    { id: "semana", titulo: "Esta semana", items: semana },
  ];
}

function Fila({ etiqueta, tono = "", titulo, detalle, children }) {
  return (
    <div className="flex flex-wrap items-center gap-4 border-b border-plum/12 py-4">
      <div className="min-w-0 flex-[1_1_18rem]">
        <p className={`ceja ${tono}`}>{etiqueta}</p>
        <p className="mt-1.5 font-bold text-plum">{titulo}</p>
        {detalle && <p className="mt-0.5 text-sm text-plum-soft">{detalle}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

const BTN = "inline-flex min-h-10 items-center justify-center border border-plum px-4 text-sm font-bold text-plum transition-colors hover:bg-plum hover:text-ivory disabled:cursor-not-allowed disabled:opacity-50";
const BTN_N = "inline-flex min-h-10 items-center justify-center border border-plum bg-plum px-4 text-sm font-bold text-ivory transition-colors hover:bg-plum/85 disabled:cursor-not-allowed disabled:opacity-50";

// Acción con su estado de «ocupado» y su aviso: la usan todas las filas de la bandeja.
function useAccion(alTerminar) {
  const toast = useToast();
  const [ocupado, setOcupado] = useState(false);
  const hacer = async (accion, exito) => {
    setOcupado(true);
    try {
      const r = await accion();
      if (r?.error) toast.warning(r.error);
      else toast.success(exito);
      await alTerminar();
    } catch (e) {
      toast.error(e.message || "No se pudo completar la acción");
    } finally {
      setOcupado(false);
    }
  };
  return { ocupado, hacer, toast };
}

function SubFila({ children, acciones }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-dashed border-plum/15 py-3 first:border-t-0">
      <div className="min-w-0 flex-[1_1_16rem] text-sm text-plum">{children}</div>
      <div className="flex flex-wrap gap-2">{acciones}</div>
    </div>
  );
}

function FilaRevision({ pedido: p, rol, alTerminar }) {
  const confirmar = useConfirm();
  const { ocupado, hacer } = useAccion(alTerminar);
  return (
    <SubFila
      acciones={
        <>
          <Link to={rutaAdmin(`/pedidos/${p.id}`)} className={BTN}>Ver</Link>
          {PUEDE_GESTIONAR_REEMBOLSOS.includes(rol) && (
            <>
              <button
                type="button"
                disabled={ocupado}
                className={BTN}
                onClick={async () => {
                  const ok = await confirmar({ title: "¿Rechazar este pago?", message: "El pedido se cancela y su stock vuelve al inventario. Hazlo solo si en Culqi no hay cobro.", tone: "danger", confirmText: "Sí, rechazar" });
                  if (ok) hacer(() => api.adminRevisarPago(p.id, "rechazado"), "Pago rechazado: el pedido quedó cancelado");
                }}
              >
                Rechazar…
              </button>
              <button
                type="button"
                disabled={ocupado}
                className={BTN_N}
                onClick={async () => {
                  const ok = await confirmar({ title: `¿Confirmar el pago de ${soles(p.total)}?`, message: "Hazlo solo si ya viste el cobro en tu panel de Culqi. El pedido pasa a «por preparar» y el cliente recibe su correo.", confirmText: "Sí, confirmar" });
                  if (ok) hacer(() => api.adminRevisarPago(p.id, "verificado"), "Pago confirmado");
                }}
              >
                Confirmar pago
              </button>
            </>
          )}
        </>
      }
    >
      <b>{p.cliente || "Cliente"}</b> · <span className="font-mono">{p.numero_pedido}</span> · <b>{soles(p.total)}</b>
      <span className="text-plum-soft"> · {METODO[p.metodo_pago] || p.metodo_pago} · {fechaCorta(p.fecha_creacion)}</span>
    </SubFila>
  );
}

function FilaRecojo({ pedido: p, alTerminar }) {
  const { ocupado, hacer, toast } = useAccion(alTerminar);
  const [codigo, setCodigo] = useState("");
  return (
    <SubFila
      acciones={
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (codigo.trim().length < 6) return toast.warning("El código tiene 6 dígitos");
            hacer(() => api.adminEntregarRecojoCajero(p.id, codigo.trim()), "Pedido entregado");
          }}
        >
          <label htmlFor={`codigo-${p.id}`} className="sr-only">Código de recojo de {p.numero_pedido}</label>
          <input
            id={`codigo-${p.id}`}
            inputMode="numeric"
            maxLength={6}
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
            placeholder="000000"
            className="h-10 w-28 border border-plum/30 bg-transparent px-3 font-mono text-base tracking-[0.2em] text-plum"
          />
          <button type="submit" disabled={ocupado} className={BTN_N}>Entregar</button>
        </form>
      }
    >
      <b>{p.cliente || "Cliente"}</b> · <span className="font-mono">{p.numero_pedido}</span>
      <span className="text-plum-soft"> · listo desde el {fechaCorta(p.fecha_creacion)}</span>
    </SubFila>
  );
}

function Pendiente({ item, rol, alTerminar }) {
  const confirmar = useConfirm();
  const { ocupado, hacer } = useAccion(alTerminar);

  const verPedido = (p) => <Link to={rutaAdmin(`/pedidos/${p.id}`)} className={BTN}>Ver pedido</Link>;

  switch (item.tipo) {
    case "reembolso": {
      const p = item.pedido;
      const pasarela = p.metodo_pago === "tarjeta" || p.metodo_pago === "yape";
      return (
        <Fila
          etiqueta={p.reembolsando ? "Reembolso en proceso" : "Reembolso por devolver"}
          tono="!text-peligro"
          titulo={`${p.cliente || "Un cliente"} canceló un pedido ya pagado`}
          detalle={<><span className="font-mono">{p.numero_pedido}</span> · pagó con {METODO[p.metodo_pago] || p.metodo_pago} el {fechaCorta(p.fecha_creacion)} · devolver <b className="text-plum">{soles(p.total)}</b></>}
        >
          {verPedido(p)}
          {PUEDE_GESTIONAR_REEMBOLSOS.includes(rol) && (
            <button
              type="button"
              disabled={ocupado}
              className={BTN_N}
              onClick={async () => {
                const ok = await confirmar({
                  title: p.reembolsando ? "¿Ya ves el reembolso en Culqi?" : `¿Devolver ${soles(p.total)}?`,
                  message: p.reembolsando
                    ? "Confírmalo solo si en tu panel de Culqi el reembolso aparece hecho."
                    : pasarela
                      ? "Se devuelve el dinero en Culqi de inmediato y se avisa al cliente por correo. No se puede deshacer."
                      : "Marca el pedido como reembolsado: devuelves el dinero en la tienda.",
                  tone: "danger",
                  confirmText: p.reembolsando ? "Sí, ya está hecho" : "Sí, reembolsar",
                });
                if (ok) hacer(() => api.adminRevisarPago(p.id, "reembolsado"), "Reembolso registrado");
              }}
            >
              {p.reembolsando ? "Confirmar reembolso" : `Reembolsar ${soles(p.total)}`}
            </button>
          )}
        </Fila>
      );
    }
    case "agotado": {
      const pr = item.producto;
      return (
        <Fila etiqueta="Agotado" tono="!text-peligro" titulo={pr.nombre} detalle={<>Sigue visible en la tienda con 0 unidades{pr.sku && <> · <span className="font-mono">{pr.sku}</span></>}</>}>
          {PUEDE_GESTIONAR_PRODUCTOS.includes(rol) && (
            <button
              type="button"
              disabled={ocupado}
              className={BTN}
              onClick={() => hacer(() => api.adminCambiarActivoProducto(pr.id, false), `«${pr.nombre}» ya no se muestra en la tienda`)}
            >
              Ocultar de la tienda
            </button>
          )}
          {PUEDE_REGISTRAR_COMPRAS.includes(rol) && <Link to={rutaAdmin("/compras/nueva")} className={BTN_N}>Registrar compra</Link>}
        </Fila>
      );
    }
    case "reclamo": {
      const r = item.reclamo;
      const plazo = r.dias_restantes < 0 ? `venció hace ${-r.dias_restantes} ${-r.dias_restantes === 1 ? "día" : "días"}` : r.dias_restantes === 0 ? "vence hoy" : `vence en ${r.dias_restantes} ${r.dias_restantes === 1 ? "día" : "días"}`;
      return (
        <Fila
          etiqueta={`${r.tipo === "queja" ? "Queja" : "Reclamo"} · ${plazo}`}
          tono={r.dias_restantes <= 3 ? "!text-peligro" : ""}
          titulo={`«${r.detalle}»`}
          detalle={<><span className="font-mono">{r.codigo}</span> · {r.bien}{r.pedido_consumidor && <> · pide: {r.pedido_consumidor}</>}</>}
        >
          <Link to={rutaAdmin("/reclamaciones")} className={BTN_N}>Responder</Link>
        </Fila>
      );
    }
    case "revisiones": {
      const lista = item.pedidos;
      return (
        <div className="border-b border-plum/12 py-4">
          <p className="ceja">Pagos en revisión · {item.total}</p>
          <p className="mt-1.5 text-sm text-plum-soft">
            Culqi no confirmó estos cobros a tiempo. Revisa en tu panel de Culqi si entraron: confírmalos para que pasen a «por preparar», o recházalos si no hay cobro (el pedido se cancela y su stock vuelve).
          </p>
          <div className="mt-2">
            {lista.map((p) => <FilaRevision key={p.id} pedido={p} rol={rol} alTerminar={alTerminar} />)}
          </div>
          {item.total > lista.length && (
            <Link to={rutaAdmin("/pedidos")} className="mt-3 inline-block text-sm font-bold text-berry hover:underline">Ver los {item.total} en Pedidos →</Link>
          )}
        </div>
      );
    }
    case "recojos": {
      const lista = item.pedidos;
      return (
        <div className="border-b border-plum/12 py-4">
          <p className="ceja">Recojos esperando en tienda · {item.total}</p>
          <p className="mt-1.5 text-sm text-plum-soft">Pide al cliente su código de 6 dígitos y entrégale su pedido.</p>
          <div className="mt-2">
            {lista.map((p) => <FilaRecojo key={p.id} pedido={p} alTerminar={alTerminar} />)}
          </div>
          {item.total > lista.length && (
            <Link to={rutaAdmin("/pedidos/recojos")} className="mt-3 inline-block text-sm font-bold text-berry hover:underline">Ver los {item.total} recojos →</Link>
          )}
        </div>
      );
    }
    case "preparar": {
      const d = item.datos;
      return (
        <Fila
          etiqueta={`Por preparar · ${d.total} ${d.total === 1 ? "pagado" : "pagados"}`}
          titulo={[d.delivery && `${d.delivery} para delivery`, d.recojo && `${d.recojo} para recojo`].filter(Boolean).join(", ")}
          detalle={d.mas_antiguo && `El más antiguo es del ${fechaCorta(d.mas_antiguo)}`}
        >
          <Link to={rutaAdmin("/pedidos")} className={BTN_N}>Ir a pedidos</Link>
        </Fila>
      );
    }
    case "poco_stock": {
      const lista = item.productos;
      return (
        <Fila
          etiqueta={`Poco stock · ${lista.length} ${lista.length === 1 ? "producto" : "productos"}`}
          titulo={lista.slice(0, 3).map((x) => `${x.nombre} (${x.stock})`).join(" · ") + (lista.length > 3 ? ` y ${lista.length - 3} más` : "")}
          detalle="Quedan en su mínimo o por debajo."
        >
          {PUEDE_VER_ALMACEN.includes(rol) && <Link to={rutaAdmin("/almacen")} className={BTN}>Ver inventario</Link>}
          {PUEDE_REGISTRAR_COMPRAS.includes(rol) && <Link to={rutaAdmin("/compras/nueva")} className={BTN_N}>Registrar compra</Link>}
        </Fila>
      );
    }
    case "sin_pagar":
      return (
        <Fila
          etiqueta="Esperando pago"
          titulo={`${item.cantidad} ${item.cantidad === 1 ? "pedido espera" : "pedidos esperan"} que el cliente pague`}
          detalle="Se cancelan solos si vence el plazo de pago y su stock vuelve al inventario."
        >
          <Link to={rutaAdmin("/pedidos")} className={BTN}>Ver pedidos</Link>
        </Fila>
      );
    default:
      return null;
  }
}
