import React, { useState } from "react";

// Ventas por día en barras (Inicio): con ejes y el detalle del día al pasar el mouse, tocar o
// moverse con las flechas. Un día sin ventas es un hueco, no una caída.
// Dos tonos: el mejor día (o el día elegido) en magenta intenso y los demás en rosado.
//   puntos: [{ clave, etiqueta: "19 nov", total }]
//   unidad: «día» o «mes»
//   alto: clase de altura (puede cambiar según la pantalla)

const soles = (n) => `S/ ${Number(n || 0).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const corto = (n) => Number(n).toLocaleString("es-PE", { maximumFractionDigits: 0 });

// Tope «redondo» del eje, divisible en 4 tramos: 1887 → 2000.
function tope(maximo) {
  if (maximo <= 40) return 40;
  const base = 10 ** Math.floor(Math.log10(maximo));
  return [1, 2, 4, 6, 8, 10].map((m) => m * base).find((t) => t >= maximo);
}

export default function GraficoBarras({ puntos = [], alto = "h-60", unidad = "día" }) {
  const [activo, setActivo] = useState(null);
  const n = puntos.length;
  if (!n) return null;
  const max = tope(Math.max(...puntos.map((p) => p.total)));
  const marcas = [4, 3, 2, 1, 0].map((i) => (max / 4) * i);
  const cada = Math.ceil(n / 6);
  const sinVentas = puntos.every((p) => !p.total);
  const centro = (i) => ((i + 0.5) / n) * 100;
  const mejor = puntos.reduce((a, p, i) => (p.total > puntos[a].total ? i : a), 0);
  const sel = activo != null && activo < n ? puntos[activo] : null;

  const alMover = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setActivo(Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * n))));
  };
  const alTeclear = (e) => {
    const paso = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!paso) return;
    e.preventDefault();
    setActivo((i) => Math.min(n - 1, Math.max(0, (i ?? n) + paso)));
  };

  return (
    <figure className="m-0">
      {!sinVentas && (
        <figcaption className="-mt-4 mb-5 flex items-center gap-2 text-xs text-plum-soft">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[3px] bg-[var(--viz-1)]" />
          <span>Mejor {unidad}: <b className="text-plum">{puntos[mejor].etiqueta}</b>, {soles(puntos[mejor].total)}</span>
        </figcaption>
      )}
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4">
        <div aria-hidden="true" className={`relative w-9 text-right text-[11px] tabular-nums text-plum-soft ${alto}`}>
          {marcas.map((m, i) => <span key={m} className="absolute right-0 -translate-y-1/2" style={{ top: `${i * 25}%` }}>{corto(m)}</span>)}
        </div>
        <div
          className={`relative touch-pan-y rounded-sm outline-offset-4 ${alto}`}
          tabIndex={0}
          role="group"
          aria-label={`Ventas por ${unidad} en soles. Usa las flechas izquierda y derecha para ver cada ${unidad}.`}
          onPointerMove={alMover}
          onPointerDown={alMover}
          onPointerLeave={() => setActivo(null)}
          onKeyDown={alTeclear}
          onBlur={() => setActivo(null)}
        >
          {marcas.map((m, i) => (
            <span key={m} aria-hidden="true" className={`absolute inset-x-0 border-t ${i === 4 ? "border-plum/30" : "border-plum/10"}`} style={{ top: `${i * 25}%` }} />
          ))}
          <div aria-hidden="true" className="absolute inset-0 flex">
            {puntos.map((p, i) => (
              <span key={p.clave} className={`flex h-full min-w-0 flex-1 items-end justify-center px-px ${i === activo ? "bg-plum/[0.06]" : ""}`}>
                <span
                  className="w-full max-w-10 rounded-t-[4px] bg-[var(--viz-1)] transition-opacity duration-150"
                  style={{ height: `${(p.total / max) * 100}%`, opacity: i === (sel ? activo : mejor) ? 1 : 0.45 }}
                />
              </span>
            ))}
          </div>
          {sinVentas && <p className="absolute inset-0 grid place-items-center text-sm text-plum-soft">Sin ventas en este periodo.</p>}
          {sel && (
            <div
              role="status"
              className="pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-lg bg-[#1c1a1d] px-3 py-2 text-[#fff] shadow-lg ring-1 ring-[#fff]/15"
              style={activo < n / 2 ? { left: `calc(${((activo + 1) / n) * 100}% + 8px)` } : { right: `calc(${((n - activo) / n) * 100}% + 8px)` }}
            >
              <b className="block text-sm tabular-nums">{soles(sel.total)}</b>
              <span className="text-xs text-[#fff]/75">{sel.etiqueta}</span>
            </div>
          )}
        </div>
        <span />
        <div aria-hidden="true" className="relative mt-2 h-4 text-[11px] text-plum-soft">
          {puntos.map((p, i) => i % cada === 0 && (
            <span key={p.clave} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${centro(i)}%` }}>{p.etiqueta}</span>
          ))}
        </div>
      </div>
      <ul className="sr-only">
        {puntos.map((p) => <li key={p.clave}>{p.etiqueta}: {soles(p.total)}</li>)}
      </ul>
    </figure>
  );
}
