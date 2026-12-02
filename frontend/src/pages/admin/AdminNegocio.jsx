import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Select } from "@base-ui/react/select";
import { api } from "../../api/client.js";
import ErrorCarga from "../../components/ErrorCarga.jsx";
import { SkeletonPanelAdmin } from "../../components/admin/EsqueletosAdmin.jsx";
import GraficoLinea from "../../components/admin/GraficoLinea.jsx";
import ImagenOptimizada from "../../components/ImagenOptimizada.jsx";

// Negocio: cómo va la tienda en un periodo, en cuatro preguntas — ¿cuánto vendí?, ¿qué se
// vende?, ¿de dónde vienen?, ¿dónde se pierden? — más los tiempos de atención. Cada cifra se
// compara con el periodo anterior del mismo largo. Reemplaza las pestañas Ventas, Tráfico y
// Operación del dashboard anterior.

const soles = (n) => `S/ ${Number(n || 0).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const solesCorto = (n) => `S/ ${Number(n || 0).toLocaleString("es-PE", { maximumFractionDigits: 0 })}`;
const pct = (parte, todo) => (todo ? Math.round((parte / todo) * 100) : 0);
const cambio = (a, b) => (b > 0 ? ((a - b) / b) * 100 : null);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function periodos() {
  const hoy = new Date();
  const a = hoy.getFullYear();
  const m = hoy.getMonth();
  const menos = (dias) => new Date(a, m, hoy.getDate() - dias);
  return [
    { id: "30d", label: "Últimos 30 días", desde: iso(menos(29)), hasta: iso(hoy), comparado: "los 30 días anteriores" },
    { id: "mes", label: "Este mes", desde: iso(new Date(a, m, 1)), hasta: iso(hoy), comparado: "el periodo anterior" },
    { id: "mes_ant", label: "Mes anterior", desde: iso(new Date(a, m - 1, 1)), hasta: iso(new Date(a, m, 0)), comparado: "el mes previo" },
    { id: "3m", label: "Últimos 3 meses", desde: iso(new Date(a, m - 2, 1)), hasta: iso(hoy), comparado: "los 3 meses anteriores" },
    { id: "anio", label: "Este año", desde: `${a}-01-01`, hasta: iso(hoy), comparado: "el mismo largo antes" },
  ];
}

export default function AdminNegocio() {
  const opciones = useMemo(periodos, []);
  const [periodo, setPeriodo] = useState(opciones[0]);
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(false);
    try {
      setDatos(await api.adminNegocio({ desde: periodo.desde, hasta: periodo.hasta }));
    } catch {
      setError(true);
    } finally {
      setCargando(false);
    }
  }, [periodo]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <div className="mx-auto max-w-5xl">
      <p className="ceja">Cómo va la tienda</p>
      <h1 className="titulo-revista mt-2 text-4xl text-plum sm:text-5xl">Negocio</h1>
      <SelectorPeriodo opciones={opciones} periodo={periodo} alCambiar={setPeriodo} />

      {error ? (
        <ErrorCarga className="mt-8" onReintentar={cargar} />
      ) : !datos ? (
        <div className="mt-8"><SkeletonPanelAdmin etiqueta="Cargando los números" /></div>
      ) : (
        <div className={`transition-opacity duration-200 ${cargando ? "opacity-50" : ""}`} aria-busy={cargando}>
          <Contenido datos={datos} periodo={periodo} />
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
    alCambiar({ id: "fechas", label: `${corto(r.desde)} – ${corto(r.hasta)}`, ...r, comparado: "el mismo largo antes" });
  };
  const claseFecha = "h-11 min-w-0 rounded-full border border-plum/20 bg-transparent px-4 text-sm font-semibold text-plum outline-none transition-colors hover:border-plum focus-visible:border-plum";

  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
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
            <Select.Popup className="menu-cuenta min-w-[var(--anchor-width)] origin-[var(--transform-origin)] rounded-2xl border border-plum/15 bg-[var(--admin-pg,#fff)] p-1.5 text-plum shadow-[0_20px_40px_-18px_rgb(0_0_0/0.35)] outline-none">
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

function Contenido({ datos, periodo }) {
  const { actual, anterior } = datos;
  const delta = cambio(actual.total, anterior.total);
  const vistas = datos.embudo.find((e) => e.clave === "vista_producto")?.cantidad || 0;
  const compras = datos.embudo.find((e) => e.clave === "compra_completada")?.cantidad || 0;
  const completos = datos.meses.filter((m) => !m.en_curso);
  const enCurso = datos.meses.find((m) => m.en_curso);
  const ultimo = completos[completos.length - 1];
  const penultimo = completos[completos.length - 2];
  const cambioMes = ultimo && penultimo ? cambio(ultimo.total, penultimo.total) : null;
  const mesNombre = (clave) => MESES_LARGOS[Number(clave.split("-")[1]) - 1];

  return (
    <>
      <section aria-label="Resumen del periodo" className="mt-7 grid grid-cols-2 border-b border-plum/12 sm:grid-cols-4" style={{ borderTop: "2px solid rgb(var(--c-plum))" }}>
        <Cifra titulo="Ventas" valor={soles(actual.total)} nota={<Delta valor={delta} texto={`vs. ${solesCorto(anterior.total)}`} />} />
        <Cifra titulo="Pedidos pagados" valor={actual.pedidos} nota={<Delta valor={cambio(actual.pedidos, anterior.pedidos)} texto={`vs. ${anterior.pedidos}`} />} />
        <Cifra titulo="Ticket promedio" valor={soles(actual.ticket_promedio)} nota="por pedido" />
        <Cifra titulo="Conversión" valor={vistas ? `${((compras / vistas) * 100).toFixed(1)}%` : "—"} nota="de quien ve un producto, compra" />
      </section>

      <Pregunta id="cuanto" titulo="¿Cuánto vendí?" bajada={ultimo && penultimo ? `Ventas confirmadas por mes. ${mesNombre(ultimo.clave)[0].toUpperCase()}${mesNombre(ultimo.clave).slice(1)} cerró en ${soles(ultimo.total)}.` : "Ventas confirmadas por mes."}>
        {completos.length > 1 ? (
          <GraficoLinea puntos={completos} cambio={cambioMes} textoCambio={penultimo ? `frente a ${mesNombre(penultimo.clave)}` : ""} modo="meses" alto={250} />
        ) : <Vacio />}
        {enCurso && <p className="mt-3 text-sm text-plum-soft">{mesNombre(enCurso.clave)[0].toUpperCase() + mesNombre(enCurso.clave).slice(1)} (en curso) va en <b className="text-plum">{soles(enCurso.total)}</b>.</p>}
        <div className="mt-10">
          <p className="ceja">En el periodo · {periodo.label.toLowerCase()}</p>
          <div className="mt-3">
            {actual.total ? (
              <GraficoLinea puntos={datos.serie} cambio={delta} textoCambio={`vs. ${periodo.comparado}`} modo={datos.unidad === "dia" ? "dias" : "meses"} alto={190} etiquetaFinal={solesCorto(actual.total)} />
            ) : <Vacio />}
          </div>
        </div>
      </Pregunta>

      <Pregunta id="que" titulo="¿Qué se vende?">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-10 md:grid-cols-2">
          <div>
            <p className="ceja border-b border-plum pb-2.5">Por categoría</p>
            <div className="mt-3.5 grid gap-3 text-sm">
              {datos.categorias.map((c) => (
                <div key={c.nombre}>
                  <div className="flex justify-between gap-3 text-plum"><span className="font-semibold">{c.nombre}</span><span className="font-mono tabular-nums">{soles(c.total)} · {pct(c.total, actual.total)}%</span></div>
                  <div className="mt-1.5 h-2.5 bg-plum/8"><div className="h-full bg-plum" style={{ width: `${pct(c.total, actual.total)}%` }} /></div>
                </div>
              ))}
              {!datos.categorias.length && <Vacio />}
            </div>
          </div>
          <div>
            <p className="ceja border-b border-plum pb-2.5">Los 5 que más venden</p>
            <ol className="m-0 list-none p-0">
              {datos.productos.map((p, i) => (
                <li key={p.id} className="flex items-center gap-3 border-b border-plum/12 py-2.5 text-sm text-plum">
                  <span className="titulo-revista w-5 text-xl">{i + 1}</span>
                  <span className="h-12 w-10 shrink-0 overflow-hidden bg-plum/5">
                    {p.imagen_url && <ImagenOptimizada src={p.imagen_url} alt="" className="h-full w-full object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{p.nombre}</span>
                  <span className="text-plum-soft">{p.unidades} u.</span>
                  <span className="w-24 text-right font-mono tabular-nums">{soles(p.total)}</span>
                </li>
              ))}
              {!datos.productos.length && <li><Vacio /></li>}
            </ol>
          </div>
        </div>
      </Pregunta>

      <Pregunta id="donde" titulo="¿De dónde vienen?" bajada={`${datos.visitas.visitantes.toLocaleString("es-PE")} personas visitaron la tienda (${datos.visitas.vistas.toLocaleString("es-PE")} páginas vistas).`}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-10 md:grid-cols-3">
          <Reparto titulo="Canal" grupos={datos.por_origen} total={actual.total} />
          <Reparto titulo="Cómo te pagan" grupos={datos.por_metodo} total={actual.total} />
          <Reparto titulo="Entrega (en línea)" grupos={datos.por_entrega} total={datos.por_entrega.reduce((s, g) => s + g.total, 0)} />
        </div>
        {datos.distritos.length > 0 && (
          <div className="mt-10">
            <p className="ceja border-b border-plum pb-2.5">Distritos con más delivery</p>
            <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-3 text-sm sm:grid-cols-2">
              {datos.distritos.map((d) => (
                <div key={d.nombre}>
                  <div className="flex justify-between text-plum"><span className="font-semibold">{d.nombre} · {d.pedidos}</span><span className="font-mono tabular-nums">{soles(d.total)}</span></div>
                  <div className="mt-1 h-2 bg-plum" style={{ width: `${pct(d.total, datos.distritos[0].total)}%` }} />
                </div>
              ))}
            </div>
          </div>
        )}
      </Pregunta>

      <Pregunta id="pierden" titulo="¿Dónde se pierden?" bajada={vistas ? `De cada 100 personas que ven un producto, ${Math.max(1, Math.round((compras / vistas) * 100))} terminan comprando.` : "Todavía no hay visitas registradas en este periodo."}>
        <Embudo pasos={datos.embudo} />
        <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-10 md:grid-cols-2">
          <div>
            <p className="ceja border-b border-plum pb-2.5">Pedidos cancelados</p>
            {datos.cancelaciones.length ? (
              <ul className="m-0 list-none p-0 text-sm">
                {datos.cancelaciones.map((c) => (
                  <li key={c.motivo} className="flex justify-between border-b border-plum/12 py-2.5 text-plum"><span>{c.motivo}</span><b>{c.cantidad}</b></li>
                ))}
              </ul>
            ) : <p className="mt-3 text-sm text-plum-soft">Ningún pedido cancelado en este periodo.</p>}
          </div>
          <div>
            <p className="ceja border-b border-plum pb-2.5">Carritos sin comprar (ahora)</p>
            <p className="mt-3 text-sm text-plum">
              <b className="text-2xl font-extrabold">{datos.carritos_abandonados.total}</b> productos esperan en carritos de clientes con cuenta;{" "}
              <b>{datos.carritos_abandonados.mas_de_48h}</b> llevan más de 48 horas.
            </p>
          </div>
        </div>
      </Pregunta>

      <Pregunta id="tiempos" titulo="¿Qué tan rápido atiendes?">
        <div className="grid grid-cols-2 border-y border-plum/12">
          <Cifra titulo="Del pedido al pago" valor={horas(datos.tiempos.pago_horas)} nota="compras en línea" />
          <Cifra titulo="Del pedido a la entrega" valor={horas(datos.tiempos.entrega_horas)} nota="pedidos entregados" />
        </div>
      </Pregunta>
    </>
  );
}

function horas(h) {
  if (h == null) return "—";
  if (h < 1) return `${Math.round(h * 60)} min`;
  if (h < 48) return `${h.toLocaleString("es-PE", { maximumFractionDigits: 1 })} h`;
  return `${(h / 24).toLocaleString("es-PE", { maximumFractionDigits: 1 })} días`;
}

function Pregunta({ id, titulo, bajada, children }) {
  return (
    <section aria-labelledby={`p-${id}`} className="mt-14">
      <h2 id={`p-${id}`} className="titulo-revista text-3xl text-plum">{titulo}</h2>
      {bajada && <p className="mt-1.5 text-sm text-plum-soft">{bajada}</p>}
      <div className="mt-5 border-t border-plum pt-5">{children}</div>
    </section>
  );
}

function Cifra({ titulo, valor, nota }) {
  return (
    <div className="border-plum/12 px-0 py-5 pr-4 [&:not(:last-child)]:border-r sm:px-5 sm:first:pl-0">
      <p className="ceja">{titulo}</p>
      <p className="mt-2 text-2xl font-extrabold tracking-tight text-plum sm:text-[1.75rem]">{valor}</p>
      <div className="mt-1 text-[13px] text-plum-soft">{nota}</div>
    </div>
  );
}

function Delta({ valor, texto }) {
  if (valor == null) return <span>{texto}</span>;
  return <span className={`font-semibold ${valor >= 0 ? "text-exito" : "text-peligro"}`}>{valor >= 0 ? "▲" : "▼"} {Math.abs(Math.round(valor))}% <span className="font-normal text-plum-soft">{texto}</span></span>;
}

const COLORES = ["bg-plum", "bg-berry", "bg-[#d9b48c]", "bg-plum/40"];

function Reparto({ titulo, grupos, total }) {
  return (
    <div>
      <p className="ceja border-b border-plum pb-2.5">{titulo}</p>
      {total ? (
        <>
          <div className="mt-3.5 flex h-3 overflow-hidden" role="img" aria-label={grupos.map((g) => `${g.label} ${pct(g.total, total)}%`).join(", ")}>
            {grupos.map((g, i) => <span key={g.clave} className={COLORES[i % COLORES.length]} style={{ width: `${pct(g.total, total)}%` }} />)}
          </div>
          <div className="mt-3 grid gap-1.5 text-sm text-plum">
            {grupos.map((g, i) => (
              <div key={g.clave} className="flex justify-between gap-3">
                <span className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 ${COLORES[i % COLORES.length]}`} aria-hidden="true" />{g.label} · {g.pedidos}</span>
                <b className="font-mono tabular-nums">{soles(g.total)}</b>
              </div>
            ))}
          </div>
        </>
      ) : <Vacio />}
    </div>
  );
}

function Embudo({ pasos }) {
  const base = pasos[0]?.cantidad || 0;
  if (!base) return <Vacio />;
  return (
    <div className="grid gap-1">
      {pasos.map((p, i) => {
        const siguiente = pasos[i + 1];
        const perdidos = siguiente ? p.cantidad - siguiente.cantidad : 0;
        return (
          <React.Fragment key={p.clave}>
            <div className="grid grid-cols-[9rem_1fr_6.5rem] items-center gap-4 text-sm sm:grid-cols-[12rem_1fr_7rem]">
              <span className="font-semibold text-plum">{p.paso}</span>
              <div className={`h-7 ${i === pasos.length - 1 ? "bg-berry" : "bg-plum/85"}`} style={{ width: `${Math.max(1, (p.cantidad / base) * 100)}%` }} />
              <span className={`text-right font-mono tabular-nums ${i === pasos.length - 1 ? "font-semibold text-berry" : "text-plum"}`}>
                {p.cantidad.toLocaleString("es-PE")}{i > 0 && ` · ${((p.cantidad / base) * 100).toFixed(i === pasos.length - 1 ? 1 : 0)}%`}
              </span>
            </div>
            {siguiente && perdidos > 0 && (
              <p className="m-0 pl-[10rem] text-xs text-peligro sm:pl-[13rem]">
                {perdidos.toLocaleString("es-PE")} {["se fueron sin agregar nada", "dejaron el carrito", "no terminaron de pagar"][i]} ({pct(perdidos, p.cantidad)}%)
              </p>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

function Vacio() {
  return <p className="py-6 text-center text-sm text-plum-soft">Sin datos en este periodo.</p>;
}
