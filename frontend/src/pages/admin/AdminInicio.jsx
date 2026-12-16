import React, { useCallback, useEffect, useRef, useState } from "react";
import { publicarBandeja } from "../../components/admin/notificaciones.js";
import { Link } from "react-router-dom";
import { api } from "../../api/client.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useConfirm } from "../../components/ConfirmDialog.jsx";
import ErrorCarga from "../../components/ErrorCarga.jsx";
import { SkeletonPanelAdmin } from "../../components/admin/EsqueletosAdmin.jsx";
import GraficoBarras from "../../components/admin/GraficoBarras.jsx";
import { IconBook, IconClock, IconPackage, IconReceipt, IconStore, IconTruck, IconWarehouse } from "../../components/Icons.jsx";
import { CAJA, Cifras, ComoTePagan, ENLACE, MasVendidos, PorCategoria, Tarjeta } from "../../components/admin/Tarjetas.jsx";
import { rutaAdmin } from "../../lib/appMode.js";
import { fechaServidor, soles } from "../../formato.js";
import {
  PUEDE_GESTIONAR_PRODUCTOS, PUEDE_GESTIONAR_REEMBOLSOS, PUEDE_REGISTRAR_COMPRAS, PUEDE_VER_ALMACEN,
  PUEDE_VER_DASHBOARD, PUEDE_VER_DASHBOARD_VENTAS,
} from "../../roles.js";

// Inicio del panel, en tarjetas: arriba las cifras del periodo, luego las ventas por día y cómo
// te pagan, y abajo la bandeja de pendientes junto a lo más vendido. Cada pendiente se resuelve
// AHÍ MISMO: reembolsar, confirmar un pago que quedó en revisión, entregar un recojo con su
// código, ocultar un producto agotado… Cada rol ve solo lo suyo (lo decide el servidor).

const fechaCorta = (iso) => fechaServidor(iso).toLocaleDateString("es-PE", { day: "numeric", month: "short" });
const METODO = { tarjeta: "tarjeta", yape: "Yape", efectivo: "efectivo" };

const PERIODOS = [7, 30, 60];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function rango(dias) {
  const hoy = new Date();
  return { desde: iso(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - dias + 1)), hasta: iso(hoy) };
}

export default function AdminInicio() {
  const { usuario } = useAuth();
  const toast = useToast();
  const rol = usuario?.rol;
  const verVentas = PUEDE_VER_DASHBOARD_VENTAS.includes(rol);
  const [bandeja, setBandeja] = useState(null);
  const [ventas, setVentas] = useState(null);
  const [dias, setDias] = useState(30);
  const [cambiando, setCambiando] = useState(false);
  const [error, setError] = useState(false);
  const diasRef = useRef(30);
  const turno = useRef(0); // solo vale la última respuesta si se cambia rápido de periodo

  const cargar = useCallback(async () => {
    const t = ++turno.current;
    setError(false);
    try {
      const [b, v] = await Promise.all([api.adminBandeja(), verVentas ? api.adminNegocio(rango(diasRef.current)) : null]);
      setBandeja(b);
      publicarBandeja(b); // la campanita se actualiza con esto, sin pedirlo de nuevo
      if (t === turno.current) setVentas(v);
    } catch {
      setError(true);
    }
  }, [verVentas]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const elegirPeriodo = async (d) => {
    if (d === dias) return;
    const t = ++turno.current;
    diasRef.current = d;
    setDias(d);
    setCambiando(true);
    try {
      const v = await api.adminNegocio(rango(d));
      if (t === turno.current) setVentas(v);
    } catch {
      if (t === turno.current) {
        diasRef.current = dias;
        setDias(dias);
        toast.error("No se pudieron cargar las ventas de ese periodo");
      }
    } finally {
      if (t === turno.current) setCambiando(false);
    }
  };

  if (error) return <ErrorCarga onReintentar={cargar} />;
  if (!bandeja) return <SkeletonPanelAdmin etiqueta="Cargando tu inicio" />;

  const grupos = armarGrupos(bandeja);
  const total = grupos.reduce((n, g) => n + cuenta(g.items), 0);
  const fecha = new Date().toLocaleDateString("es-PE", { weekday: "long", day: "numeric", month: "long" });
  const tenue = `transition-opacity duration-200 ${cambiando ? "opacity-50" : ""}`;
  const tarjetaBandeja = <Bandeja grupos={grupos} total={total} rol={rol} alTerminar={cargar} />;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-plum">Inicio</h1>
          <p className="mt-0.5 text-sm text-plum-soft first-letter:uppercase">
            {fecha}
            {bandeja.hoy && <> · Hoy: <b className="text-plum">{soles(bandeja.hoy.ventas)}</b> en {bandeja.hoy.pedidos} {bandeja.hoy.pedidos === 1 ? "pedido" : "pedidos"}</>}
          </p>
        </div>
        {ventas && (
          <div role="group" aria-label="Periodo de las ventas" className="flex rounded-full border border-plum/15 bg-[var(--admin-surface)] p-1">
            {PERIODOS.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={d === dias}
                onClick={() => elegirPeriodo(d)}
                className={`min-h-9 rounded-full px-4 text-sm font-semibold transition-colors ${d === dias ? "bg-plum text-ivory" : "text-plum-soft hover:text-plum"}`}
              >
                {d} días
              </button>
            ))}
          </div>
        )}
      </div>

      {!ventas ? <div className="mt-5">{tarjetaBandeja}</div> : (
        <>
          <div className={tenue} aria-busy={cambiando}>
            <Cifras datos={ventas} dias={dias} total={total} urgentes={cuenta(grupos[0].items)} />
            <div className={`mt-4 ${COLUMNAS}`}>
              <Tarjeta titulo="Ventas por día" accion={PUEDE_VER_DASHBOARD.includes(rol) && <Link to={rutaAdmin("/negocio")} className={ENLACE}>Ver Negocio</Link>}>
                <GraficoBarras puntos={ventas.serie} alto="h-[230px] xl:h-[314px]" />
              </Tarjeta>
              <ComoTePagan datos={ventas} />
            </div>
          </div>
          <div className={`mt-4 items-start ${COLUMNAS}`}>
            {tarjetaBandeja}
            <div className={`grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)] ${tenue}`}>
              <MasVendidos productos={ventas.productos} />
              <PorCategoria categorias={ventas.categorias} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const COLUMNAS = "grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]";
// Cada pago o recojo cuenta como un pendiente, aunque se muestren juntos en un solo bloque.
const cuenta = (items) => items.reduce((m, it) => m + (it.cuenta || 1), 0);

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
  if (b.por_completar?.length) hoy.push({ clave: "por-completar", tipo: "por_completar", productos: b.por_completar, total: b.por_completar_total, cuenta: b.por_completar_total });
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

const TONO_GRUPO = { urgente: "bg-peligro/10 text-peligro", hoy: "bg-berry/10 text-berry", semana: "bg-plum/[0.07] text-plum" };

// La tarjeta de pendientes: se filtra por urgencia con los botones de arriba.
function Bandeja({ grupos, total, rol, alTerminar }) {
  const [filtro, setFiltro] = useState("todo");
  const conAlgo = grupos.filter((g) => g.items.length > 0);
  // Si se resolvió el último pendiente del filtro elegido, se vuelve a «Todos».
  const elegido = conAlgo.some((g) => g.id === filtro) ? filtro : "todo";
  const visibles = elegido === "todo" ? conAlgo : conAlgo.filter((g) => g.id === elegido);
  const filtros = [{ id: "todo", titulo: "Todos", n: total }, ...conAlgo.map((g) => ({ id: g.id, titulo: g.titulo, n: cuenta(g.items) }))];

  return (
    <section id="pendientes" aria-labelledby="titulo-pendientes" className={`${CAJA} scroll-mt-20 lg:scroll-mt-6`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-plum/10 px-5 py-4">
        <h2 id="titulo-pendientes" className="text-base font-bold text-plum">Pendientes</h2>
        {total > 0 && (
          <div role="group" aria-label="Filtrar pendientes" className="-mx-1 flex flex-wrap gap-1">
            {filtros.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={t.id === elegido}
                onClick={() => setFiltro(t.id)}
                className={`min-h-9 rounded-full px-3 text-sm font-semibold transition-colors ${t.id === elegido ? "bg-plum text-ivory" : "text-plum-soft hover:bg-plum/[0.06] hover:text-plum"}`}
              >
                {t.titulo} <span className="ml-0.5 tabular-nums">{t.n}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {total === 0 ? (
        <div className="px-5 py-12 text-center">
          <svg viewBox="0 0 64 64" width="52" height="52" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mx-auto text-exito">
            <circle cx="32" cy="32" r="29" /><path d="M19 33l9 9 17-19" />
          </svg>
          <p className="mt-4 font-bold text-plum">Todo al día</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-plum-soft">Cuando entre algo nuevo por resolver aparece aquí, ordenado por urgencia.</p>
        </div>
      ) : (
        <div className="divide-y divide-plum/10 px-5">
          {visibles.flatMap((g) => g.items.map((item) => (
            <Pendiente key={item.clave} item={item} grupo={g.id} rol={rol} alTerminar={alTerminar} />
          )))}
        </div>
      )}
    </section>
  );
}

function IconoFila({ icono: Icono, grupo }) {
  return <span aria-hidden="true" className={`grid h-10 w-10 shrink-0 place-items-center rounded-[10px] ${TONO_GRUPO[grupo]}`}><Icono size={18} /></span>;
}

function Fila({ icono, grupo, etiqueta, titulo, detalle, children }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
      <div className="flex min-w-0 flex-[1_1_18rem] gap-3.5">
        <IconoFila icono={icono} grupo={grupo} />
        <div className="min-w-0">
          <p className={`text-xs font-bold ${grupo === "urgente" ? "text-peligro" : "text-plum-soft"}`}>{etiqueta}</p>
          <p className="mt-0.5 font-semibold text-plum">{titulo}</p>
          {detalle && <p className="mt-0.5 text-sm text-plum-soft">{detalle}</p>}
        </div>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

const BTN = "inline-flex min-h-10 items-center justify-center rounded-full border border-plum/25 bg-[var(--admin-surface)] px-4 text-sm font-semibold text-plum transition-colors hover:border-plum disabled:cursor-not-allowed disabled:opacity-50";
const BTN_N = "inline-flex min-h-10 items-center justify-center rounded-full border border-plum bg-plum px-4 text-sm font-semibold text-ivory transition-colors hover:bg-plum/85 disabled:cursor-not-allowed disabled:opacity-50";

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

// Varios pendientes del mismo tipo: se ven los 3 primeros y el resto se despliega.
function Bloque({ icono, grupo, titulo, detalle, lista, fila, pie }) {
  const [todos, setTodos] = useState(false);
  return (
    <div className="py-4">
      <div className="flex gap-3.5">
        <IconoFila icono={icono} grupo={grupo} />
        <div className="min-w-0">
          <p className="font-semibold text-plum">{titulo}</p>
          <p className="mt-0.5 text-sm text-plum-soft">{detalle}</p>
        </div>
      </div>
      <div className="mt-3 divide-y divide-plum/10 rounded-[10px] bg-plum/[0.04] px-4">{(todos ? lista : lista.slice(0, 3)).map(fila)}</div>
      <div className="mt-1 flex flex-wrap gap-4">
        {lista.length > 3 && (
          <button type="button" aria-expanded={todos} onClick={() => setTodos((v) => !v)} className={`${ENLACE} min-h-9`}>
            {todos ? "Ver menos" : `Ver ${lista.length - 3} más`}
          </button>
        )}
        {pie}
      </div>
    </div>
  );
}

function SubFila({ children, acciones }) {
  return (
    <div className="flex flex-wrap items-center gap-3 py-3">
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
      <b>{p.cliente || "Cliente"}</b> · <span className="font-mono">{p.numero_pedido}</span> · <b className="whitespace-nowrap">{soles(p.total)}</b>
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
            className="h-10 w-28 rounded-full border border-plum/30 bg-[var(--admin-surface)] px-4 font-mono text-base tracking-[0.2em] text-plum"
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

function Pendiente({ item, grupo, rol, alTerminar }) {
  const confirmar = useConfirm();
  const { ocupado, hacer } = useAccion(alTerminar);

  const verPedido = (p) => <Link to={rutaAdmin(`/pedidos/${p.id}`)} className={BTN}>Ver pedido</Link>;

  switch (item.tipo) {
    case "reembolso": {
      const p = item.pedido;
      const pasarela = p.metodo_pago === "tarjeta" || p.metodo_pago === "yape";
      return (
        <Fila
          icono={IconReceipt}
          grupo={grupo}
          etiqueta={p.reembolsando ? "Reembolso en proceso" : "Reembolso por devolver"}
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
        <Fila icono={IconPackage} grupo={grupo} etiqueta="Agotado" titulo={pr.nombre} detalle={<>Sigue visible en la tienda con 0 unidades{pr.sku && <> · <span className="font-mono">{pr.sku}</span></>}</>}>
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
          {PUEDE_REGISTRAR_COMPRAS.includes(rol) && <Link to={`${rutaAdmin("/compras/nueva")}?q=${encodeURIComponent(pr.sku || pr.nombre)}`} className={BTN_N}>Registrar compra</Link>}
        </Fila>
      );
    }
    case "reclamo": {
      const r = item.reclamo;
      const plazo = r.dias_restantes < 0 ? `venció hace ${-r.dias_restantes} ${-r.dias_restantes === 1 ? "día" : "días"}` : r.dias_restantes === 0 ? "vence hoy" : `vence en ${r.dias_restantes} ${r.dias_restantes === 1 ? "día" : "días"}`;
      return (
        <Fila
          icono={IconBook}
          grupo={grupo}
          etiqueta={`${r.tipo === "queja" ? "Queja" : "Reclamo"} · ${plazo}`}
          titulo={`«${r.detalle}»`}
          detalle={<><span className="font-mono">{r.codigo}</span> · {r.bien}{r.pedido_consumidor && <> · pide: {r.pedido_consumidor}</>}</>}
        >
          <Link to={rutaAdmin("/reclamaciones")} className={BTN_N}>Responder</Link>
        </Fila>
      );
    }
    case "revisiones":
      return (
        <Bloque
          icono={IconReceipt}
          grupo={grupo}
          titulo={`${item.total} ${item.total === 1 ? "pago en revisión" : "pagos en revisión"}`}
          detalle="Culqi no confirmó estos cobros a tiempo. Mira en tu panel de Culqi si entraron: confírmalos, o recházalos si no hay cobro (el pedido se cancela y su stock vuelve)."
          lista={item.pedidos}
          fila={(p) => <FilaRevision key={p.id} pedido={p} rol={rol} alTerminar={alTerminar} />}
          pie={item.total > item.pedidos.length && <Link to={rutaAdmin("/pedidos")} className={`${ENLACE} inline-flex min-h-9 items-center`}>Ver los {item.total} en Pedidos</Link>}
        />
      );
    case "recojos":
      return (
        <Bloque
          icono={IconStore}
          grupo={grupo}
          titulo={`${item.total} ${item.total === 1 ? "recojo esperando en tienda" : "recojos esperando en tienda"}`}
          detalle="Pide al cliente su código de 6 dígitos y entrégale su pedido."
          lista={item.pedidos}
          fila={(p) => <FilaRecojo key={p.id} pedido={p} alTerminar={alTerminar} />}
          pie={item.total > item.pedidos.length && <Link to={rutaAdmin("/pedidos/recojos")} className={`${ENLACE} inline-flex min-h-9 items-center`}>Ver los {item.total} en Recojos</Link>}
        />
      );
    case "preparar": {
      const d = item.datos;
      return (
        <Fila
          icono={IconTruck}
          grupo={grupo}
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
          icono={IconWarehouse}
          grupo={grupo}
          etiqueta={`Poco stock · ${lista.length} ${lista.length === 1 ? "producto" : "productos"}`}
          titulo={lista.slice(0, 3).map((x) => `${x.nombre} (${x.stock})`).join(" · ") + (lista.length > 3 ? ` y ${lista.length - 3} más` : "")}
          detalle="Quedan en su mínimo o por debajo."
        >
          {PUEDE_VER_ALMACEN.includes(rol) && <Link to={rutaAdmin("/almacen")} className={BTN}>Ver inventario</Link>}
          {PUEDE_REGISTRAR_COMPRAS.includes(rol) && <Link to={rutaAdmin("/compras/nueva")} className={BTN_N}>Registrar compra</Link>}
        </Fila>
      );
    }
    case "por_completar": {
      const lista = item.productos;
      const uno = item.total === 1 ? lista[0] : null;
      const gestiona = PUEDE_GESTIONAR_PRODUCTOS.includes(rol);
      if (uno) {
        return (
          <Fila
            icono={IconPackage}
            grupo={grupo}
            etiqueta="Producto nuevo comprado"
            titulo={uno.nombre}
            detalle={<>Ya hay {uno.stock} en el almacén. Ingresa su precio, sus datos y sus fotos para que salga a la venta{uno.sku && <> · <span className="font-mono">{uno.sku}</span></>}</>}
          >
            {gestiona && <Link to={rutaAdmin(`/productos/${uno.id}`)} className={BTN_N}>Completar datos</Link>}
          </Fila>
        );
      }
      return (
        <Bloque
          icono={IconPackage}
          grupo={grupo}
          titulo={`${item.total} productos nuevos comprados`}
          detalle="Ya están en el almacén. Ingresa su precio, sus datos y sus fotos para que salgan a la venta."
          lista={lista}
          fila={(x) => (
            <SubFila key={x.id} acciones={gestiona && <Link to={rutaAdmin(`/productos/${x.id}`)} className={BTN}>Completar datos</Link>}>
              <b className="font-semibold">{x.nombre}</b> · {x.stock} en el almacén
            </SubFila>
          )}
          pie={item.total > lista.length && <Link to={rutaAdmin("/productos")} className={`${ENLACE} inline-flex min-h-9 items-center`}>Ver todos en Catálogo</Link>}
        />
      );
    }
    case "sin_pagar":
      return (
        <Fila
          icono={IconClock}
          grupo={grupo}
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
