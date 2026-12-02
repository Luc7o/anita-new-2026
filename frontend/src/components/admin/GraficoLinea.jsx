import React from "react";

// Gráfico de ventas del panel (el estilo aprobado): línea fina de tinta que ocupa todo el ancho,
// cada mes con una guía punteada y su monto, el último tramo en magenta y, al final, una flecha
// que apunta hacia arriba o hacia abajo según la tendencia del periodo (no solo del último
// tramo), con el monto y el cambio. Sin círculos, relleno ni cuadrícula.
//
//   puntos: [{ etiqueta: "Nov", total: 7691.9 }, …]
//   cambio: % frente al periodo anterior (null si no hay con qué comparar)
//   textoCambio: p. ej. "frente a octubre"
//   modo: "meses" (guía y monto en cada punto) o "dias" (solo el mejor día; sin guías)
//   cierre: muestra el monto y el cambio junto a la flecha (por defecto solo en "meses": en «días»
//           la cifra grande ya está al lado del gráfico y repetirla lo ensucia)

const formato = (n) => Number(n || 0).toLocaleString("es-PE", { maximumFractionDigits: 0 });
const formatoSoles = (n) => `S/ ${Number(n || 0).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function GraficoLinea({ puntos = [], cambio = null, textoCambio = "", modo = "meses", alto = 240, etiquetaFinal, cierre = modo === "meses" }) {
  const n = puntos.length;
  if (!n) return null;
  const maximo = Math.max(...puntos.map((p) => p.total), 0) || 1;
  const altura = (t) => (t / maximo) * 82; // % del alto; deja aire arriba para la flecha
  const x = (i) => ((i + 0.5) / n) * 100;
  const pts = puntos.map((p, i) => [x(i) * 10, 100 - altura(p.total)]);
  const sube = cambio == null || cambio >= 0;
  const ultimo = puntos[n - 1];
  const mejor = puntos.reduce((a, p, i) => (p.total > puntos[a].total ? i : a), 0);
  const sinVentas = puntos.every((p) => !p.total);

  return (
    <figure className="m-0">
      <div className="relative" style={{ height: alto }} role="img" aria-label={resumen(puntos, cambio, textoCambio)}>
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
          {n > 1 && (
            <polyline
              points={pts.slice(0, -1).map((p) => p.join(",")).join(" ")}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
              className="text-plum"
            />
          )}
          {n > 1 && (
            <line
              x1={pts[n - 2][0]} y1={pts[n - 2][1]} x2={pts[n - 1][0]} y2={pts[n - 1][1]}
              stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke"
              className={sube ? "text-berry" : "text-peligro"}
            />
          )}
        </svg>

        {modo === "meses" &&
          puntos.slice(0, -1).map((p, i) => (
            <React.Fragment key={p.etiqueta + i}>
              <span aria-hidden="true" className="absolute bottom-0 border-l border-dashed border-plum/25" style={{ left: `${x(i)}%`, height: `${altura(p.total)}%` }} />
              <span
                className="absolute -translate-x-1/2 bg-[var(--admin-pg,#fff)] px-1 font-mono text-[11px] tabular-nums text-plum"
                style={{ left: `${x(i)}%`, bottom: `calc(${altura(p.total)}% + 8px)` }}
              >
                {formato(p.total)}
              </span>
            </React.Fragment>
          ))}

        {modo === "dias" && !sinVentas && mejor !== n - 1 && (
          <span
            className="absolute -translate-x-1/2 whitespace-nowrap rounded-sm border border-berry/40 bg-[var(--admin-pg,#fff)] px-1.5 py-0.5 text-[11px] font-semibold text-berry"
            style={{ left: `${x(mejor)}%`, bottom: `calc(${altura(puntos[mejor].total)}% + 8px)` }}
          >
            Mejor día: {puntos[mejor].etiqueta} · {formatoSoles(puntos[mejor].total)}
          </span>
        )}

        {/* Final: guía magenta, flecha de tendencia y el dato de cierre. */}
        <span aria-hidden="true" className={`absolute bottom-0 border-l border-dashed ${sube ? "border-berry/40" : "border-peligro/40"}`} style={{ left: `${x(n - 1)}%`, height: `${altura(ultimo.total)}%` }} />
        <svg
          viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
          className={`absolute ${sube ? "text-berry" : "text-peligro"}`}
          style={{ left: `${x(n - 1)}%`, bottom: `${altura(ultimo.total)}%`, margin: sube ? "0 0 -9px -9px" : "0 0 -21px -9px" }}
        >
          {sube ? (
            <><path d="M6 18 18 6" /><path d="M8.5 6H18v9.5" /></>
          ) : (
            <><path d="M6 6l12 12" /><path d="M18 8.5V18H8.5" /></>
          )}
        </svg>
        {cierre && <span
          className="absolute whitespace-nowrap text-right"
          style={{ right: `calc(${100 - x(n - 1)}% + 20px)`, bottom: `calc(${Math.max(altura(ultimo.total), 22)}% - 36px)` }}
        >
          <span className={`block text-2xl font-extrabold tracking-tight ${sube ? "text-berry" : "text-peligro"}`}>{etiquetaFinal ?? formatoSoles(ultimo.total)}</span>
          {cambio != null && (
            <span className={`mt-0.5 block text-xs font-bold ${sube ? "text-exito" : "text-peligro"}`}>
              {sube ? "sube" : "baja"} {Math.abs(Math.round(cambio))}% {textoCambio}
            </span>
          )}
        </span>}
      </div>

      {modo === "meses" ? (
        <div className="grid border-t border-plum pt-2.5 text-center" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          {puntos.map((p, i) => (
            <span key={p.etiqueta + i} className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${i === n - 1 ? (sube ? "text-berry" : "text-peligro") : "text-plum-soft"}`}>
              {p.etiqueta}
            </span>
          ))}
        </div>
      ) : (
        <div className="flex justify-between border-t border-plum pt-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-plum-soft">
          <span>{puntos[0].etiqueta}</span>
          <span>{puntos[Math.floor((n - 1) / 2)].etiqueta}</span>
          <span className={sube ? "text-berry" : "text-peligro"}>{ultimo.etiqueta}</span>
        </div>
      )}

      {/* Los mismos datos como lista, para lectores de pantalla. */}
      <ul className="sr-only">
        {puntos.map((p, i) => <li key={p.etiqueta + i}>{p.etiqueta}: {formatoSoles(p.total)}</li>)}
      </ul>
    </figure>
  );
}

function resumen(puntos, cambio, textoCambio) {
  const ultimo = puntos[puntos.length - 1];
  const tendencia = cambio == null ? "" : `, ${cambio >= 0 ? "sube" : "baja"} ${Math.abs(Math.round(cambio))}% ${textoCambio}`;
  return `Ventas de ${puntos[0].etiqueta} a ${ultimo.etiqueta}: termina en ${formatoSoles(ultimo.total)}${tendencia}`;
}
