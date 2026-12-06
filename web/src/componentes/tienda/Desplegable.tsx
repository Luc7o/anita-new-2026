"use client";

import { useEffect, useRef } from "react";

// Menú desplegable de la barra de filtros: un <details> nativo (funciona sin JavaScript) que
// además se cierra al hacer clic afuera, con Escape o al abrir otro menú. Al elegir una opción
// la página cambia de dirección y el menú sigue abierto, así se pueden marcar varias.
// En celular el menú es una hoja que sube desde abajo, con fondo oscuro y botón «Listo».
export function Desplegable({ titulo, tituloHoja, activos = 0, alinear = "izquierda", children }: {
  titulo: React.ReactNode;
  /** Título de la hoja en celular, si el del botón no sirve (p. ej. «Ordenar»). */
  tituloHoja?: string;
  /** Cuántas opciones hay marcadas (se muestra junto al título). */
  activos?: number;
  alinear?: "izquierda" | "derecha";
  children: React.ReactNode;
}) {
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const cerrarSiAfuera = (e: PointerEvent) => {
      if (menu.current?.open && !menu.current.contains(e.target as Node)) menu.current.open = false;
    };
    const cerrarConEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !menu.current?.open) return;
      menu.current.open = false;
      menu.current.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", cerrarSiAfuera);
    document.addEventListener("keydown", cerrarConEscape);
    return () => {
      document.removeEventListener("pointerdown", cerrarSiAfuera);
      document.removeEventListener("keydown", cerrarConEscape);
    };
  }, []);

  return (
    <details ref={menu} name="filtros-tienda" className="group relative">
      <summary
        className={`flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors [&::-webkit-details-marker]:hidden ${
          activos ? "border-plum bg-plum text-ivory" : "border-plum/15 text-plum hover:border-plum"
        }`}
      >
        {titulo}
        {activos > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-ivory px-1 text-[11px] font-bold text-plum">{activos}</span>}
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="transition-transform duration-200 group-open:rotate-180">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      {/* Fondo de la hoja en celular: tocarlo la cierra. */}
      <div
        aria-hidden="true"
        onClick={() => {
          if (menu.current) menu.current.open = false;
        }}
        className="fondo-filtros fixed inset-0 z-50 bg-carbon/45 sm:hidden"
      />
      <div
        className={`menu-filtros fixed inset-x-0 bottom-0 z-50 max-h-[80dvh] overflow-y-auto overscroll-contain rounded-t-3xl border-t border-plum/10 bg-ivory px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 shadow-[0_-20px_40px_-20px_rgb(28_26_29/0.4)] sm:absolute sm:inset-x-auto sm:bottom-auto sm:top-full sm:z-30 sm:mt-2 sm:max-h-none sm:w-max sm:min-w-52 sm:max-w-[min(20rem,calc(100vw-2rem))] sm:overflow-visible sm:rounded-2xl sm:border sm:p-2 sm:shadow-[0_20px_40px_-20px_rgb(28_26_29/0.35)] ${
          alinear === "derecha" ? "sm:right-0 sm:origin-top-right" : "sm:left-0 sm:origin-top-left"
        }`}
      >
        <div className="flex items-center justify-between pb-2 sm:hidden">
          <span className="pt-1 font-display text-2xl font-bold text-plum">{tituloHoja ?? titulo}</span>
          <button
            type="button"
            onClick={() => {
              if (menu.current) menu.current.open = false;
            }}
            className="min-h-11 rounded-full bg-plum px-5 text-sm font-bold text-ivory active:bg-black"
          >
            Listo
          </button>
        </div>
        {children}
      </div>
    </details>
  );
}
