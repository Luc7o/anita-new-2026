import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Select } from "@base-ui/react/select";
import { api } from "../../api/client.js";
import ErrorCarga from "../../components/ErrorCarga.jsx";
import { SkeletonPanelAdmin } from "../../components/admin/EsqueletosAdmin.jsx";
import GraficoBarras from "../../components/admin/GraficoBarras.jsx";
import GraficoLinea from "../../components/admin/GraficoLinea.jsx";
import { Cifra, ComoTePagan, ListaBarras, MasVendidos, porcentaje, PorCategoria, SinVentas, solesCorto, Tarjeta } from "../../components/admin/Tarjetas.jsx";
import { IconBag, IconReport, IconTag, IconUsers } from "../../components/Icons.jsx";

// Negocio: cómo va la tienda en un periodo, en tarjetas — cuánto se vendió, qué se vende, por
// dónde entra y en qué paso se pierden las compras — más los tiempos de atención. Cada cifra se
// compara con el periodo anterior del mismo largo.

const soles = (n) => `S/ ${Number(n || 0).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (parte, todo) => (todo ? Math.round((parte / todo) * 100) : 0);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function periodos() {
  const hoy = new Date();
  const a = hoy.getFullYear();
  const m = hoy.getMonth();
  const menos = (dias) => new Date(a, m, hoy.getDate() - dias);
  return [
    { id: "30d", label: "Últimos 30 días", desde: iso(menos(29)), hasta: iso(hoy) },
    { id: "mes", label: "Este mes", desde: iso(new Date(a, m, 1)), hasta: iso(hoy) },
    { id: "mes_ant", label: "Mes anterior", desde: iso(new Date(a, m - 1, 1)), hasta: iso(new Date(a, m, 0)) },
    { id: "3m", label: "Últimos 3 meses", desde: iso(new Date(a, m - 2, 1)), hasta: iso(hoy) },
    { id: "anio", label: "Este año", desde: `${a}-01-01`, hasta: iso(hoy) },
  ];
}

export default function AdminNegocio() {
  const opciones = useMemo(periodos, []);
  const [periodo, setPeriodo] = useState(opciones[0]);
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(false);

  const turno = useRef(0); // solo vale la última respuesta si se cambia rápido de periodo

  const cargar = useCallback(async () => {
    const t = ++turno.current;
    setCargando(true);
    setError(false);
    try {
      const d = await api.adminNegocio({ desde: periodo.desde, hasta: periodo.hasta });
      if (t === turno.current) setDatos(d);
    } catch {
      if (t === turno.current) setError(true);
    } finally {
      if (t === turno.current) setCargando(false);
    }
  }, [periodo]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-plum">Negocio</h1>
          <p className="mt-0.5 text-sm text-plum-soft">Cómo va la tienda en el periodo que elijas.</p>
        </div>
        <SelectorPeriodo opciones={opciones} periodo={periodo} alCambiar={setPeriodo} />
      </div>

      {error ? (
        <ErrorCarga className="mt-5" onReintentar={cargar} />
      ) : !datos ? (
        <div className="mt-5"><SkeletonPanelAdmin etiqueta="Cargando los números" /></div>
      ) : (
        <div className={`transition-opacity duration-200 ${cargando ? "opacity-50" : ""}`} aria-busy={cargando}>
          <Contenido datos={datos} />
        </div>
      )}
    </div>
  );
}

const corto = (f) => new Date(`${f}T12:00`).toLocaleDateString("es-PE", { day: "numeric", month: "short", year: "numeric" });

// Periodo: un desplegable con los rangos de siempre y, al lado, las dos fechas. Elegir un rango
// rellena las fechas; tocar una fecha cambia el desplegable a «Fechas elegidas».
function SelectorPeriodo({ opciones, periodo, alCambiar }) {
  const cambiarFecha = (campo, valor) => {
    const r = { desde: periodo.desde, hasta: periodo.hasta, [campo]: valor };
    if (!r.desde || !r.hasta || r.desde > r.hasta) return;
    alCambiar({ id: "fechas", label: `${corto(r.desde)} – ${corto(r.hasta)}`, ...r });
  };
  const claseFecha = "h-11 min-w-0 rounded-full border border-plum/15 bg-[var(--admin-surface)] px-4 text-sm font-semibold text-plum outline-none transition-colors hover:border-plum focus-visible:border-plum";

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Select.Root
        value={periodo.id}
        onValueChange={(id) => {
          const o = opciones.find((x) => x.id === id);
          if (o) alCambiar(o);
        }}
      >
        <Select.Trigger
          aria-label="Periodo"
          className="flex h-11 min-w-52 items-center justify-between gap-3 rounded-full border border-plum bg-plum pl-5 pr-4 text-sm font-semibold text-ivory outline-none transition-colors hover:bg-plum/90 focus-visible:ring-2 focus-visible:ring-berry/50"
        >
          <Select.Value>{(id) => (id === "fechas" ? "Fechas elegidas" : opciones.find((x) => x.id === id)?.label)}</Select.Value>
          <Select.Icon className="flex transition-transform duration-200 data-[popup-open]:rotate-180">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner alignItemWithTrigger={false} side="bottom" align="start" sideOffset={6} className="z-[60]">
            <Select.Popup className="menu-cuenta min-w-[var(--anchor-width)] origin-[var(--transform-origin)] rounded-2xl border border-plum/15 bg-[var(--admin-surface)] p-1.5 text-plum shadow-[0_20px_40px_-18px_rgb(0_0_0/0.35)] outline-none">
              {opciones.map((o) => (
                <Select.Item
                  key={o.id}
                  value={o.id}
                  className="flex cursor-default items-center justify-between gap-6 rounded-xl px-3.5 py-2.5 text-sm font-semibold outline-none select-none data-[highlighted]:bg-plum/[0.06]"
                >
                  <Select.ItemText>{o.label}</Select.ItemText>
                  <Select.ItemIndicator className="text-berry">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5 10 17.5 19 7" /></svg>
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>

      <div role="group" aria-label="Fechas" className="flex flex-wrap items-center gap-2">
        <input type="date" aria-label="Desde" required value={periodo.desde} max={periodo.hasta} onChange={(e) => cambiarFecha("desde", e.target.value)} className={claseFecha} />
        <span aria-hidden="true" className="text-plum-soft">–</span>
        <input type="date" aria-label="Hasta" required value={periodo.hasta} min={periodo.desde} onChange={(e) => cambiarFecha("hasta", e.target.value)} className={claseFecha} />
      </div>
    </div>
  );
}

const DOS_TERCIOS = "mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]";
const mayuscula = (t) => t[0].toUpperCase() + t.slice(1);
const mesNombre = (clave) => MESES_LARGOS[Number(clave.split("-")[1]) - 1];

function Contenido({ datos }) {
  const { actual, anterior } = datos;
  const unidad = datos.unidad === "dia" ? "día" : "mes";
  const vistas = datos.embudo.find((e) => e.clave === "vista_producto")?.cantidad || 0;
  const compras = datos.embudo.find((e) => e.clave === "compra_completada")?.cantidad || 0;
  const completos = datos.meses.filter((m) => !m.en_curso);
  const enCurso = datos.meses.find((m) => m.en_curso);
  const ultimo = completos[completos.length - 1];
  const penultimo = completos[completos.length - 2];

  return (
    <>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Cifra icono={IconReport} titulo="Ventas" valor={solesCorto(actual.total)} variacion={porcentaje(actual.total, anterior.total)} nota={`antes ${solesCorto(anterior.total)}`} />
        <Cifra icono={IconBag} titulo="Pedidos pagados" valor={actual.pedidos} variacion={porcentaje(actual.pedidos, anterior.pedidos)} nota={`antes ${anterior.pedidos}`} />
        <Cifra icono={IconTag} titulo="Ticket promedio" valor={solesCorto(actual.ticket_promedio)} variacion={porcentaje(actual.ticket_promedio, anterior.ticket_promedio)} nota={`antes ${solesCorto(anterior.ticket_promedio)}`} />
        <Cifra icono={IconUsers} titulo="Conversión" valor={vistas ? `${((compras / vistas) * 100).toFixed(1)}%` : "—"} nota="de quien ve un producto, compra" />
      </div>

      <div className={DOS_TERCIOS}>
        <Tarjeta titulo={`Ventas por ${unidad}`}>
          <GraficoBarras puntos={datos.serie} unidad={unidad} alto="h-[230px] xl:h-[314px]" />
        </Tarjeta>
        <ComoTePagan datos={datos} />
      </div>

      <div className={DOS_TERCIOS}>
        <Tarjeta titulo="Tendencia de los últimos meses" nota="Solo meses completos, sin importar el periodo elegido.">
          {completos.length > 1 ? (
            <GraficoLinea puntos={completos} cambio={porcentaje(ultimo.total, penultimo.total)} textoCambio={`frente a ${mesNombre(penultimo.clave)}`} alto={230} />
          ) : <SinVentas />}
          {enCurso && <p className="mt-4 text-sm text-plum-soft">{mayuscula(mesNombre(enCurso.clave))} (en curso) va en <b className="text-plum">{soles(enCurso.total)}</b>.</p>}
        </Tarjeta>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)]">
          <Tarjeta titulo="Qué tan rápido atiendes">
            <Filas filas={[["Del pedido al pago, en línea", horas(datos.tiempos.pago_horas)], ["Del pedido a la entrega", horas(datos.tiempos.entrega_horas)]]} />
          </Tarjeta>
          <Tarjeta titulo="Visitas a la tienda">
            <Filas filas={[["Personas", datos.visitas.visitantes.toLocaleString("es-PE")], ["Páginas vistas", datos.visitas.vistas.toLocaleString("es-PE")]]} />
          </Tarjeta>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-3">
        <MasVendidos productos={datos.productos} />
        <PorCategoria categorias={datos.categorias} />
        <Entregas datos={datos} />
      </div>

      <div className={DOS_TERCIOS}>
        <Tarjeta
          titulo="De la visita a la compra"
          nota={vistas ? `De cada 100 veces que se ve un producto, ${((compras / vistas) * 100).toLocaleString("es-PE", { maximumFractionDigits: 1 })} terminan en compra.` : undefined}
        >
          <Embudo pasos={datos.embudo} />
        </Tarjeta>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)]">
          <Tarjeta titulo="Pedidos cancelados">
            {datos.cancelaciones.length
              ? <Filas filas={datos.cancelaciones.map((c) => [c.motivo, c.cantidad])} />
              : <p className="text-sm text-plum-soft">Ninguno en este periodo.</p>}
          </Tarjeta>
          <Tarjeta titulo="Carritos sin comprar" nota="Ahora mismo, de clientes con cuenta.">
            <Filas filas={[["Productos esperando", datos.carritos_abandonados.total], ["Hace más de 48 horas", datos.carritos_abandonados.mas_de_48h]]} />
          </Tarjeta>
        </div>
      </div>
    </>
  );
}

function horas(h) {
  if (h == null) return "—";
  if (h < 1) return `${Math.round(h * 60)} min`;
  if (h < 48) return `${h.toLocaleString("es-PE", { maximumFractionDigits: 1 })} h`;
  return `${(h / 24).toLocaleString("es-PE", { maximumFractionDigits: 1 })} días`;
}

function Filas({ filas }) {
  return (
    <ul className="-my-2.5 divide-y divide-plum/10">
      {filas.map(([nombre, valor]) => (
        <li key={nombre} className="flex items-center justify-between gap-4 py-2.5 text-sm text-plum"><span>{nombre}</span><b className="shrink-0 text-base tabular-nums">{valor}</b></li>
      ))}
    </ul>
  );
}

function Entregas({ datos: { por_entrega: entregas, distritos } }) {
  const total = entregas.reduce((s, g) => s + g.total, 0);
  return (
    <Tarjeta titulo="Entregas de compras en línea">
      {!total ? <SinVentas /> : (
        <>
          <ListaBarras filas={entregas.map((g) => ({ nombre: g.label, dato: `${g.pedidos} ${g.pedidos === 1 ? "pedido" : "pedidos"}`, fuerte: `${pct(g.total, total)}%`, parte: g.total / total }))} />
          {distritos.length > 0 && (
            <>
              <h3 className="mb-4 mt-6 text-sm font-bold text-plum">Distritos con más delivery</h3>
              <Filas filas={distritos.slice(0, 5).map((d) => [`${d.nombre} (${d.pedidos})`, solesCorto(d.total)])} />
            </>
          )}
        </>
      )}
    </Tarjeta>
  );
}

// Cada paso es una parte del primero; el último (la compra) va en el tono intenso.
const PERDIDOS = ["se fueron sin agregar nada", "dejaron el carrito", "no terminaron de pagar"];

function Embudo({ pasos }) {
  const base = pasos[0]?.cantidad || 0;
  if (!base) return <p className="text-sm text-plum-soft">Todavía no hay visitas registradas en este periodo.</p>;
  return (
    <ol className="grid gap-5">
      {pasos.map((p, i) => {
        const siguiente = pasos[i + 1];
        const perdidos = siguiente ? p.cantidad - siguiente.cantidad : 0;
        const ultimo = i === pasos.length - 1;
        return (
          <li key={p.clave}>
            <div className="flex justify-between gap-3 text-sm text-plum">
              <span className="font-semibold">{p.paso}</span>
              <span className="shrink-0 tabular-nums">
                <b>{p.cantidad.toLocaleString("es-PE")}</b>
                {i > 0 && <span className="ml-1.5 text-plum-soft">{((p.cantidad / base) * 100).toFixed(ultimo ? 1 : 0)}%</span>}
              </span>
            </div>
            <div aria-hidden="true" className="mt-1.5 h-6 overflow-hidden rounded-[6px] bg-plum/[0.05]">
              <div className="h-full rounded-[6px] bg-[var(--viz-1)]" style={{ width: `${Math.max(1, (p.cantidad / base) * 100)}%`, opacity: ultimo ? 1 : 0.45 }} />
            </div>
            {perdidos > 0 && <p className="mt-1.5 text-xs text-plum-soft">{perdidos.toLocaleString("es-PE")} {PERDIDOS[i]} ({pct(perdidos, p.cantidad)}%)</p>}
          </li>
        );
      })}
    </ol>
  );
}
