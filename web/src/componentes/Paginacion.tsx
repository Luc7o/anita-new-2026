import Link from "next/link";

// Paginación de listados de la tienda: ‹ Anterior  1 [2] 3 4 5 … 12  Siguiente ›.
// Son enlaces (cada página tiene su dirección, sirve sin JavaScript y para buscadores).
// `href` arma la dirección de cada número; en celular las flechas quedan sin texto.
export function Paginacion({ pagina, paginas, href }: { pagina: number; paginas: number; href: (n: number) => string }) {
  if (paginas <= 1) return null;
  const flecha = "flex h-10 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-plum transition-colors hover:bg-plum/5";
  const apagada = "flex h-10 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-plum opacity-30";

  return (
    <nav aria-label="Páginas" className="paginacion flex items-center justify-center gap-0.5">
      {pagina > 1 ? (
        <Link prefetch={false} href={href(pagina - 1)} rel="prev" aria-label="Página anterior" className={flecha}>
          <Chevron izquierda /> <span className="hidden sm:inline">Anterior</span>
        </Link>
      ) : (
        <span aria-hidden="true" className={apagada}><Chevron izquierda /> <span className="hidden sm:inline">Anterior</span></span>
      )}

      {rangoPaginas(pagina, paginas).map((n, i) =>
        n === null ? (
          <span key={`hueco-${i}`} aria-hidden="true" className="grid h-10 w-7 place-items-center text-plum-soft">…</span>
        ) : n === pagina ? (
          <span key={n} aria-current="page" className="pagina-actual grid h-10 min-w-10 place-items-center rounded-xl border border-plum/15 bg-plum/[0.06] px-2 text-sm font-bold tabular-nums text-plum">
            {n}
          </span>
        ) : (
          <Link prefetch={false} key={n} href={href(n)} aria-label={`Página ${n}`} className="grid h-10 min-w-10 place-items-center rounded-xl px-2 text-sm font-semibold tabular-nums text-plum/70 transition-colors hover:bg-plum/5 hover:text-plum">
            {n}
          </Link>
        )
      )}

      {pagina < paginas ? (
        <Link prefetch={false} href={href(pagina + 1)} rel="next" aria-label="Página siguiente" className={flecha}>
          <span className="hidden sm:inline">Siguiente</span> <Chevron />
        </Link>
      ) : (
        <span aria-hidden="true" className={apagada}><span className="hidden sm:inline">Siguiente</span> <Chevron /></span>
      )}
    </nav>
  );
}

function Chevron({ izquierda = false }: { izquierda?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={izquierda ? "m15 6-6 6 6 6" : "m9 6 6 6-6 6"} />
    </svg>
  );
}

// Números a mostrar (null = «…»): todos si son 7 o menos; si no, la primera, la última y las
// vecinas de la actual, siempre 7 casillas para que la barra no cambie de ancho al avanzar.
export function rangoPaginas(actual: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (actual <= 4) return [1, 2, 3, 4, 5, null, total];
  if (actual >= total - 3) return [1, null, total - 4, total - 3, total - 2, total - 1, total];
  return [1, null, actual - 1, actual, actual + 1, null, total];
}
