"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Foto } from "@/componentes/Foto";

// Fotos a pantalla completa (celular y tablet): se pasan deslizando de lado, se acercan con dos
// dedos o con doble toque (y se recorren arrastrando mientras están acercadas), y el visor se
// cierra deslizando hacia abajo, con la X o con «Atrás».

type FotoVisor = { id: number; url: string };

const MAX = 4;
const DOBLE_TOQUE_MS = 280;

type Transformacion = { s: number; x: number; y: number };
const NORMAL: Transformacion = { s: 1, x: 0, y: 0 };

function limitar(t: Transformacion, ancho: number, alto: number): Transformacion {
  const mx = ((t.s - 1) * ancho) / 2;
  const my = ((t.s - 1) * alto) / 2;
  return { s: t.s, x: Math.max(-mx, Math.min(mx, t.x)), y: Math.max(-my, Math.min(my, t.y)) };
}

function FotoZoom({ foto, alt, activa, prioridad, alAcercar, alBajar, alSoltarBajada }: {
  foto: FotoVisor;
  alt: string;
  activa: boolean;
  prioridad: boolean;
  /** Avisa si la foto está acercada (mientras lo está, no se pasa a la siguiente). */
  alAcercar: (acercada: boolean) => void;
  /** Arrastre hacia abajo sin zoom: cuánto bajó (para cerrar el visor). */
  alBajar: (dy: number) => void;
  alSoltarBajada: (dy: number, velocidad: number) => void;
}) {
  const marco = useRef<HTMLDivElement>(null);
  const [t, setT] = useState<Transformacion>(NORMAL);
  const [animar, setAnimar] = useState(false);
  const tRef = useRef(t);
  tRef.current = t;
  const punteros = useRef(new Map<number, { x: number; y: number }>());
  const pellizco = useRef<{ d: number; s: number; qx: number; qy: number } | null>(null);
  const arrastre = useRef<{ x: number; y: number; t0: Transformacion; inicio: number; eje: "x" | "y" | null } | null>(null);
  const ultimoToque = useRef<{ t: number; x: number; y: number } | null>(null);

  useEffect(() => {
    if (!activa) setT(NORMAL);
  }, [activa]);
  useEffect(() => alAcercar(t.s > 1.01), [t.s, alAcercar]);

  const centro = () => {
    const r = marco.current!.getBoundingClientRect();
    return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height };
  };

  const abajo = (e: React.PointerEvent) => {
    marco.current?.setPointerCapture(e.pointerId);
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setAnimar(false);
    if (punteros.current.size === 2) {
      const [a, b] = [...punteros.current.values()];
      const { cx, cy } = centro();
      const mx = (a!.x + b!.x) / 2 - cx;
      const my = (a!.y + b!.y) / 2 - cy;
      const t0 = tRef.current;
      // Punto de la foto que queda bajo los dedos: se mantiene ahí mientras se pellizca.
      pellizco.current = { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), s: t0.s, qx: (mx - t0.x) / t0.s, qy: (my - t0.y) / t0.s };
      arrastre.current = null;
      alBajar(0);
    } else if (punteros.current.size === 1) {
      arrastre.current = { x: e.clientX, y: e.clientY, t0: tRef.current, inicio: performance.now(), eje: null };
    }
  };

  const mover = (e: React.PointerEvent) => {
    if (!punteros.current.has(e.pointerId)) return;
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const { cx, cy, w, h } = centro();
    const p = pellizco.current;
    if (p && punteros.current.size >= 2) {
      const [a, b] = [...punteros.current.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      const s = Math.max(1, Math.min(MAX, (p.s * d) / p.d));
      const mx = (a!.x + b!.x) / 2 - cx;
      const my = (a!.y + b!.y) / 2 - cy;
      setT(limitar({ s, x: mx - p.qx * s, y: my - p.qy * s }, w, h));
      return;
    }
    const g = arrastre.current;
    if (!g) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (g.t0.s > 1.01) {
      setT(limitar({ s: g.t0.s, x: g.t0.x + dx, y: g.t0.y + dy }, w, h));
      return;
    }
    // Sin zoom: el gesto vertical cierra el visor; el horizontal lo maneja el carrusel.
    if (!g.eje && Math.hypot(dx, dy) > 8) g.eje = Math.abs(dy) > Math.abs(dx) ? "y" : "x";
    if (g.eje === "y") alBajar(Math.max(0, dy));
  };

  const arriba = (e: React.PointerEvent) => {
    const g = arrastre.current;
    punteros.current.delete(e.pointerId);
    if (punteros.current.size < 2) pellizco.current = null;
    if (punteros.current.size === 1) {
      // Queda un dedo tras pellizcar: sigue arrastrando desde donde está.
      const [resto] = [...punteros.current.values()];
      arrastre.current = { x: resto!.x, y: resto!.y, t0: tRef.current, inicio: performance.now(), eje: null };
      return;
    }
    arrastre.current = null;
    if (!g) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (g.eje === "y" && g.t0.s <= 1.01) {
      alSoltarBajada(dy, dy / Math.max(1, performance.now() - g.inicio));
      return;
    }
    // Doble toque: acerca al doble y medio donde se tocó, o vuelve a la foto entera.
    if (Math.hypot(dx, dy) < 10 && e.type === "pointerup") {
      const ahora = performance.now();
      const previo = ultimoToque.current;
      if (previo && ahora - previo.t < DOBLE_TOQUE_MS && Math.hypot(e.clientX - previo.x, e.clientY - previo.y) < 30) {
        ultimoToque.current = null;
        setAnimar(true);
        if (tRef.current.s > 1.01) setT(NORMAL);
        else {
          const { cx, cy, w, h } = centro();
          const s = 2.5;
          setT(limitar({ s, x: -(e.clientX - cx) * (s - 1), y: -(e.clientY - cy) * (s - 1) }, w, h));
        }
      } else {
        ultimoToque.current = { t: ahora, x: e.clientX, y: e.clientY };
      }
    }
  };

  const acercada = t.s > 1.01;
  return (
    <div
      ref={marco}
      onPointerDown={abajo}
      onPointerMove={mover}
      onPointerUp={arriba}
      onPointerCancel={arriba}
      // Sin zoom el navegador mueve el carrusel de lado; con zoom, todo el gesto es de la foto.
      style={{ touchAction: acercada ? "none" : "pan-x" }}
      className="relative h-full w-full overflow-hidden"
    >
      <div
        className={`absolute inset-0 will-change-transform ${animar ? "transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]" : ""}`}
        style={{ transform: `translate3d(${t.x}px, ${t.y}px, 0) scale(${t.s})` }}
      >
        <Foto url={foto.url || null} alt={alt} prioridad={prioridad} sizes="100vw" className="object-contain!" />
      </div>
    </div>
  );
}

export function VisorFotos({ fotos, nombre, inicial, cerrando, pedirCierre, alTerminar, alCambiar }: {
  fotos: FotoVisor[];
  nombre: string;
  inicial: number;
  cerrando: boolean;
  pedirCierre: () => void;
  alTerminar: () => void;
  /** La foto que quedó a la vista, para que la galería de la ficha la siga. */
  alCambiar: (i: number) => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const tira = useRef<HTMLDivElement>(null);
  const [indice, setIndice] = useState(inicial);
  const [visible, setVisible] = useState(false);
  const [acercada, setAcercada] = useState(false);
  const [bajada, setBajada] = useState(0);
  const total = fotos.length;

  useEffect(() => {
    const d = dialogo.current!;
    d.showModal();
    const raiz = document.documentElement;
    const desborde = raiz.style.overflow;
    raiz.style.overflow = "hidden";
    tira.current?.scrollTo({ left: inicial * (tira.current.clientWidth || 0) });
    const cuadro = requestAnimationFrame(() => setVisible(true));
    return () => {
      cancelAnimationFrame(cuadro);
      raiz.style.overflow = desborde;
      d.close();
    };
  }, []);

  useEffect(() => {
    if (!cerrando) return;
    setVisible(false);
    const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(alTerminar, quieto ? 0 : 220);
    return () => clearTimeout(t);
  }, [cerrando, alTerminar]);

  const alDesplazar = () => {
    const el = tira.current;
    if (!el) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== indice && i >= 0 && i < total) {
      setIndice(i);
      alCambiar(i);
    }
  };

  const alAcercar = useCallback((a: boolean) => setAcercada(a), []);
  const soltarBajada = (dy: number, velocidad: number) => {
    if (dy > 120 || (dy > 30 && velocidad > 0.6)) pedirCierre();
    else setBajada(0);
  };

  const opacidadFondo = visible ? Math.max(0.35, 1 - bajada / 400) : 0;

  return (
    <dialog
      ref={dialogo}
      aria-label={`Fotos de ${nombre}`}
      onCancel={(e) => {
        e.preventDefault();
        pedirCierre();
      }}
      className="visor-fotos fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-transparent p-0 text-white"
    >
      <div className="absolute inset-0 bg-black transition-opacity duration-200" style={{ opacity: opacidadFondo }} aria-hidden="true" />
      <div
        ref={tira}
        onScroll={alDesplazar}
        className={`absolute inset-0 flex snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${acercada ? "overflow-hidden" : "overflow-x-auto"} ${bajada ? "" : "transition-transform duration-200"} ${visible ? "opacity-100" : "opacity-0"}`}
        style={{ transform: bajada ? `translateY(${bajada}px) scale(${1 - Math.min(bajada, 300) / 1500})` : undefined, transition: bajada ? "none" : "opacity 0.2s ease, transform 0.25s ease" }}
      >
        {fotos.map((f, i) => (
          <div key={f.id} className="h-full w-full shrink-0 snap-center" aria-hidden={i !== indice || undefined}>
            <FotoZoom
              foto={f}
              alt={i === 0 ? nombre : `${nombre}, foto ${i + 1}`}
              activa={i === indice}
              prioridad={Math.abs(i - inicial) <= 1}
              alAcercar={alAcercar}
              alBajar={setBajada}
              alSoltarBajada={soltarBajada}
            />
          </div>
        ))}
      </div>

      <div className={`pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between px-3 pt-[max(0.75rem,env(safe-area-inset-top))] transition-opacity duration-200 ${visible && !bajada ? "opacity-100" : "opacity-0"}`}>
        <p className="rounded-full bg-black/45 px-3 py-1.5 text-sm font-semibold tabular-nums" aria-live="polite">
          {indice + 1} / {total}
        </p>
        <button
          type="button"
          onClick={pedirCierre}
          aria-label="Cerrar fotos"
          className="pointer-events-auto grid h-11 w-11 place-items-center rounded-full bg-black/45 text-white active:bg-black/70"
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      <p className={`pointer-events-none absolute inset-x-0 bottom-0 pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-xs font-semibold text-white/70 transition-opacity duration-200 ${visible && !acercada && !bajada ? "opacity-100" : "opacity-0"}`}>
        Toca dos veces o junta los dedos para acercar
      </p>
    </dialog>
  );
}
