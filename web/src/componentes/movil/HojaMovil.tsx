"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Hoja que sube desde abajo en el celular (buscador, filtros): un <dialog> modal que atrapa el
// foco, se cierra con Escape, tocando el fondo o arrastrándola hacia abajo, y sigue al dedo 1:1.
// Se monta al abrir y se desmonta al terminar de salir. Desde sm en adelante es un panel
// centrado arriba (la misma pieza sirve si alguien la abre en una tablet).

const DURACION_MS = 320; // igual que la transición de .hoja-movil en globals.css

export function useHoja() {
  const [estado, setEstado] = useState<"cerrada" | "abierta" | "cerrando">("cerrada");
  return {
    montada: estado !== "cerrada",
    cerrando: estado === "cerrando",
    abrir: useCallback(() => setEstado("abierta"), []),
    cerrar: useCallback(() => setEstado((e) => (e === "abierta" ? "cerrando" : e)), []),
    terminar: useCallback(() => setEstado("cerrada"), []),
  };
}

export function HojaMovil({ titulo, idTitulo, cerrando, pedirCierre, alTerminar, children, pie }: {
  titulo: React.ReactNode;
  idTitulo: string;
  cerrando: boolean;
  pedirCierre: () => void;
  alTerminar: () => void;
  children: React.ReactNode;
  /** Botones fijos al pie de la hoja (p. ej. «Ver resultados»). */
  pie?: React.ReactNode;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const hoja = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [arrastre, setArrastre] = useState(0);
  const [arrastrando, setArrastrando] = useState(false);
  const gesto = useRef<{ y: number; t: number; id: number } | null>(null);

  useEffect(() => {
    const d = dialogo.current!;
    const previo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    d.showModal();
    const raiz = document.documentElement;
    const desborde = raiz.style.overflow;
    raiz.style.overflow = "hidden";
    const cuadro = requestAnimationFrame(() => requestAnimationFrame(() => setVisible(true)));
    return () => {
      cancelAnimationFrame(cuadro);
      raiz.style.overflow = desborde;
      d.close();
      if (previo?.isConnected) previo.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (!cerrando) return;
    setVisible(false);
    setArrastre(0);
    const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(alTerminar, quieto ? 0 : DURACION_MS);
    return () => clearTimeout(t);
  }, [cerrando, alTerminar]);

  const empezar = (e: React.PointerEvent) => {
    if (cerrando) return;
    gesto.current = { y: e.clientY, t: performance.now(), id: e.pointerId };
    setArrastrando(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const mover = (e: React.PointerEvent) => {
    const g = gesto.current;
    if (!g || g.id !== e.pointerId) return;
    const dy = e.clientY - g.y;
    setArrastre(dy > 0 ? dy : dy / 6);
  };
  const soltar = (e: React.PointerEvent) => {
    const g = gesto.current;
    if (!g || g.id !== e.pointerId) return;
    gesto.current = null;
    setArrastrando(false);
    const dy = e.clientY - g.y;
    const velocidad = dy / Math.max(1, performance.now() - g.t);
    const alto = hoja.current?.offsetHeight ?? 600;
    if (dy > Math.min(140, alto * 0.3) || (dy > 20 && velocidad > 0.5)) pedirCierre();
    else setArrastre(0);
  };

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={idTitulo}
      data-visible={visible}
      onCancel={(e) => {
        e.preventDefault();
        pedirCierre();
      }}
      onClick={(e) => {
        if (e.target === dialogo.current) pedirCierre();
      }}
      className="hoja-movil"
    >
      <div
        ref={hoja}
        className="hoja-movil-panel"
        data-arrastrando={arrastrando || undefined}
        style={arrastre ? { transform: `translateY(${arrastre}px)` } : undefined}
      >
        {/* Asa y título: desde aquí se arrastra la hoja hacia abajo. */}
        <div onPointerDown={empezar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar} className="shrink-0 cursor-grab touch-none active:cursor-grabbing">
          <div className="flex justify-center pb-1 pt-3" aria-hidden="true">
            <span className="h-1.5 w-12 rounded-full bg-plum/20" />
          </div>
          <div className="flex items-center justify-between gap-3 px-5 pb-2">
            <h2 id={idTitulo} className="font-display text-2xl font-bold text-plum">{titulo}</h2>
            <button
              type="button"
              onClick={pedirCierre}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label="Cerrar"
              className="-mr-2 grid h-11 w-11 place-items-center rounded-full text-plum transition-colors active:bg-plum/10"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">{children}</div>
        {pie && <div className="shrink-0 border-t border-plum/10 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">{pie}</div>}
        {!pie && <div className="h-[env(safe-area-inset-bottom)] shrink-0" aria-hidden="true" />}
      </div>
    </dialog>
  );
}
