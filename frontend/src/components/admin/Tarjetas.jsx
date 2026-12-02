import React, { useState } from "react";
import ImagenOptimizada from "../ImagenOptimizada.jsx";
import { IconBag, IconClock, IconPackage, IconReport, IconTag } from "../Icons.jsx";

// Tarjetas de Inicio, Negocio y Estado del sistema. Los colores de los gráficos (--viz-*) están
// en theme.css.

export const CAJA = "rounded-[14px] border border-plum/10 bg-[var(--admin-surface)] shadow-[0_1px_2px_rgb(0_0_0/0.04)]";
export const ENLACE = "text-sm font-semibold text-berry hover:underline";

export const solesCorto = (n) => `S/ ${Number(n || 0).toLocaleString("es-PE", { maximumFractionDigits: 0 })}`;
export const porcentaje = (actual, anterior) => (anterior > 0 ? Math.round(((actual - anterior) / anterior) * 100) : null);
export const SinVentas = () => <p className="text-sm text-plum-soft">Sin ventas en este periodo.</p>;

export function Tarjeta({ titulo, nota, accion, children }) {
  return (
    <section className={`${CAJA} p-5`}>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-plum">{titulo}</h2>
          {nota && <p className="mt-0.5 text-sm text-plum-soft">{nota}</p>}
        </div>
        {accion}
      </div>
      {children}
    </section>
  );
}

// Una cifra con su variación (en %, null si no hay con qué comparar) y una nota corta.
export function Cifra({ icono: Icono, titulo, valor, variacion = null, nota }) {
  return (
    <div className={`${CAJA} p-4 sm:p-5`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-plum-soft">{titulo}</p>
        {Icono && <span aria-hidden="true" className="hidden h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-berry/10 text-berry sm:grid"><Icono size={18} /></span>}
      </div>
      <p className="mt-2 text-2xl font-extrabold tracking-tight text-plum sm:text-3xl">{valor}</p>
      <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-plum-soft">
        {variacion != null && (
          <span className={`rounded-full px-2 py-0.5 font-bold ${!variacion ? "bg-plum/[0.07] text-plum" : variacion > 0 ? "bg-exito/10 text-exito" : "bg-peligro/10 text-peligro"}`}>
            {variacion ? `${variacion > 0 ? "▲" : "▼"} ${Math.abs(variacion)}%` : "Igual"}
          </span>
        )}
        {nota}
      </p>
    </div>
  );
}

// Lista de barras horizontales: nombre, dato y qué parte representa (0 a 1).
export function ListaBarras({ filas }) {
  return (
    <ul className="grid gap-3.5">
      {filas.map((f) => (
        <li key={f.nombre}>
          <div className="flex justify-between gap-3 text-sm text-plum">
            <span className="truncate">{f.nombre}</span>
            <span className="shrink-0 tabular-nums"><span className="text-plum-soft">{f.dato}</span> <b className="ml-1.5">{f.fuerte}</b></span>
          </div>
          <div aria-hidden="true" className="mt-1.5 h-2 overflow-hidden rounded-full bg-plum/[0.07]">
            <div className="h-full rounded-full bg-[var(--viz-1)]" style={{ width: `${f.parte * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Cifras({ datos: { actual, anterior }, dias, total, urgentes }) {
  const comparar = (campo) => {
    const variacion = porcentaje(actual[campo], anterior[campo]);
    return { variacion, nota: variacion == null ? "Sin ventas antes para comparar" : `vs. ${dias} días antes` };
  };
  return (
    <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <Cifra icono={IconReport} titulo="Ventas" valor={solesCorto(actual.total)} {...comparar("total")} />
      <Cifra icono={IconBag} titulo="Pedidos" valor={actual.pedidos} {...comparar("pedidos")} />
      <Cifra icono={IconTag} titulo="Ticket promedio" valor={solesCorto(actual.ticket_promedio)} {...comparar("ticket_promedio")} />
      <a
        href="#pendientes"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("pendientes")?.scrollIntoView({ block: "start" });
        }}
        className="block rounded-[14px] border border-[#fff]/10 bg-[#1c1a1d] p-4 text-[#fff] transition-colors hover:bg-[#2b282d] sm:p-5"
      >
        <span className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-[#fff]/75">Pendientes ahora</span>
          <span aria-hidden="true" className="hidden h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[#fff]/10 sm:grid"><IconClock size={18} /></span>
        </span>
        <span className="mt-2 block text-2xl font-extrabold tracking-tight sm:text-3xl">{total}</span>
        <span className="mt-2 block text-xs text-[#fff]/75">
          {urgentes
            ? <span className="rounded-full bg-[#fca5a5] px-2 py-0.5 font-bold text-[#450a0a]">{urgentes} {urgentes === 1 ? "urgente" : "urgentes"}</span>
            : total ? "Ninguno urgente" : "Todo al día"}
        </span>
      </a>
    </div>
  );
}

// El color sigue al método, no a su puesto: Yape siempre es magenta aunque baje al segundo lugar.
const COLOR_METODO = { yape: "var(--viz-1)", tarjeta: "var(--viz-3)", efectivo: "var(--viz-2)" };
const colorDe = (clave) => COLOR_METODO[clave] || "var(--viz-otro)";

// Porciones del pastel: empiezan arriba y giran como el reloj, separadas por una línea del fondo.
function Pastel({ partes, activa, setActiva }) {
  const suma = partes.reduce((s, p) => s + p.total, 0);
  const punto = (f) => `${50 + 48 * Math.sin(2 * Math.PI * f)},${50 - 48 * Math.cos(2 * Math.PI * f)}`;
  let desde = 0;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="mx-auto h-40 w-40" onPointerLeave={() => setActiva(null)}>
      {partes.map((p) => {
        const f = p.total / suma;
        const inicio = desde;
        desde += f;
        const comun = {
          fill: colorDe(p.clave),
          opacity: activa && activa !== p.clave ? 0.4 : 1,
          onPointerEnter: () => setActiva(p.clave),
          className: "transition-opacity duration-150",
        };
        // Un solo método: un arco de 360° no se dibuja, así que va un círculo entero.
        if (f > 0.9999) return <circle key={p.clave} cx="50" cy="50" r="48" {...comun} />;
        return (
          <path
            key={p.clave}
            d={`M50,50 L${punto(inicio)} A48,48 0 ${f > 0.5 ? 1 : 0} 1 ${punto(desde)} Z`}
            stroke="var(--admin-surface)" strokeWidth="1.25" strokeLinejoin="round"
            {...comun}
          />
        );
      })}
    </svg>
  );
}

export function ComoTePagan({ datos: { actual, por_metodo: metodos, por_origen: origenes } }) {
  const [activa, setActiva] = useState(null);
  const pct = (t) => Math.round((t / actual.total) * 100);
  return (
    <Tarjeta titulo="Cómo te pagan">
      {!actual.total ? <SinVentas /> : (
        <>
          <Pastel partes={metodos.filter((m) => m.total > 0)} activa={activa} setActiva={setActiva} />
          <ul className="mt-4 divide-y divide-plum/10">
            {metodos.map((m) => (
              <li
                key={m.clave}
                onPointerEnter={() => setActiva(m.clave)}
                onPointerLeave={() => setActiva(null)}
                className={`-mx-2 flex items-center gap-2.5 px-2 py-2 text-sm text-plum ${activa === m.clave ? "bg-plum/[0.05]" : ""}`}
              >
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: colorDe(m.clave) }} />
                <span className="flex-1">{m.label}</span>
                <span className="tabular-nums text-plum-soft">{solesCorto(m.total)}</span>
                <b className="w-10 text-right tabular-nums">{pct(m.total)}%</b>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex gap-3">
            {origenes.map((o) => (
              <div key={o.clave} className="flex-1 rounded-[10px] bg-plum/[0.05] px-3 py-2.5">
                <p className="text-xs text-plum-soft">{o.label}</p>
                <p className="font-bold text-plum">{pct(o.total)}%</p>
              </div>
            ))}
          </div>
        </>
      )}
    </Tarjeta>
  );
}

export function MasVendidos({ productos }) {
  return (
    <Tarjeta titulo="Lo más vendido">
      {!productos.length ? <SinVentas /> : (
        <ol className="-my-2 divide-y divide-plum/10">
          {productos.map((x) => (
            <li key={x.id} className="flex items-center gap-3 py-2.5">
              {x.imagen_url
                ? <ImagenOptimizada src={x.imagen_url} alt="" className="h-11 w-11 shrink-0 rounded-[10px] object-cover" />
                : <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] bg-plum/[0.05] text-plum-soft"><IconPackage size={18} /></span>}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-plum">{x.nombre}</span>
                <span className="text-xs text-plum-soft">{x.unidades} {x.unidades === 1 ? "unidad" : "unidades"}</span>
              </span>
              <b className="text-sm tabular-nums text-plum">{solesCorto(x.total)}</b>
            </li>
          ))}
        </ol>
      )}
    </Tarjeta>
  );
}

export function PorCategoria({ categorias }) {
  const suma = categorias.reduce((s, c) => s + c.total, 0) || 1;
  return (
    <Tarjeta titulo="Ventas por categoría">
      {!categorias.length ? <SinVentas /> : (
        <ListaBarras filas={categorias.map((c) => ({ nombre: c.nombre, dato: solesCorto(c.total), fuerte: `${Math.round((c.total / suma) * 100)}%`, parte: c.total / suma }))} />
      )}
    </Tarjeta>
  );
}
