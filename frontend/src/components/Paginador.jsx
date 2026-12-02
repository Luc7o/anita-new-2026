import React, { useId } from "react";
import { motion, useReducedMotion } from "motion/react";
import { IconChevronLeft, IconChevronRight } from "./Icons.jsx";

// Paginador del panel: "1–10 de 118" a la izquierda y, a la derecha,
// ‹ Anterior  1 [2] 3 4 5 … 12  Siguiente ›. El recuadro de la página actual se desliza
// hasta el número elegido. Props: pagina (1-based), porPagina, total, onCambiar(nuevaPagina), className
export default function Paginador({ pagina, porPagina, total, onCambiar, className = "" }) {
  const id = useId();
  const quieto = useReducedMotion();
  if (!total) return null;
  const totalPaginas = Math.max(1, Math.ceil(total / porPagina));
  const desde = (pagina - 1) * porPagina + 1;
  const hasta = Math.min(pagina * porPagina, total);

  const flecha =
    "flex h-9 items-center gap-1 rounded-xl px-2.5 text-sm font-semibold text-plum transition-colors hover:bg-plum/5 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent";

  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-plum-soft ${className}`}>
      <span aria-live="polite">
        {desde}–{hasta} de {total}
      </span>
      {totalPaginas > 1 && (
        <nav aria-label="Páginas" className="flex items-center gap-0.5">
          <button type="button" onClick={() => onCambiar(pagina - 1)} disabled={pagina <= 1} aria-label="Página anterior" className={flecha}>
            <IconChevronLeft size={16} />
            <span className="hidden sm:inline">Anterior</span>
          </button>
          {rangoPaginas(pagina, totalPaginas).map((n, i) =>
            n === null ? (
              <span key={`hueco-${i}`} aria-hidden="true" className="grid h-9 w-6 place-items-center text-plum-soft">
                …
              </span>
            ) : (
              <button
                key={n}
                type="button"
                onClick={() => n !== pagina && onCambiar(n)}
                aria-label={`Página ${n}`}
                aria-current={n === pagina ? "page" : undefined}
                className={`relative grid h-9 min-w-9 place-items-center rounded-xl px-2 text-sm tabular-nums transition-colors ${
                  n === pagina ? "font-bold text-plum" : "font-semibold text-plum/70 hover:bg-plum/5 hover:text-plum"
                }`}
              >
                {n === pagina && (
                  <motion.span
                    layoutId={`pagina-actual-${id}`}
                    transition={quieto ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 38 }}
                    className="absolute inset-0 rounded-xl border border-plum/15 bg-plum/[0.06]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative">{n}</span>
              </button>
            )
          )}
          <button type="button" onClick={() => onCambiar(pagina + 1)} disabled={pagina >= totalPaginas} aria-label="Página siguiente" className={flecha}>
            <span className="hidden sm:inline">Siguiente</span>
            <IconChevronRight size={16} />
          </button>
        </nav>
      )}
    </div>
  );
}

// Números a mostrar (null = «…»): todos si son 7 o menos; si no, la primera, la última y las
// vecinas de la actual, siempre 7 casillas para que la barra no cambie de ancho al avanzar.
export function rangoPaginas(actual, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (actual <= 4) return [1, 2, 3, 4, 5, null, total];
  if (actual >= total - 3) return [1, null, total - 4, total - 3, total - 2, total - 1, total];
  return [1, null, actual - 1, actual, actual + 1, null, total];
}
