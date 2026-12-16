"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { EVENTO_ABRIR_CARRITO } from "@/lib/eventos";
import { usarConteoCarrito } from "@/lib/usarConteoCarrito";
import { usarContenedorAvisos } from "../Avisos";
import { soles } from "@/lib/precio";
import { Foto } from "../Foto";
import { IconoCarrito, IconoFlecha } from "../Iconos";
import { ProveedorCompra, useCompra } from "./Compra";

// Botón «Carrito» de la cabecera + panel lateral con el carrito. El botón sigue siendo un enlace
// a /carrito (sin JavaScript, con Ctrl/clic central o estando ya en /carrito o /checkout, navega
// como siempre); con un clic normal abre el panel. En computadora el panel entra por la derecha;
// en celular es una hoja que sube desde abajo y se cierra arrastrándola hacia abajo.
// El panel se monta al abrirse y se desmonta al cerrarse: cada vez lee el carrito al día.

type Estado = "cerrado" | "abierto" | "cerrando";
const DURACION_MS = 320; // igual que la transición de .panel-carrito en globals.css

export function BotonCarrito() {
  const [estado, setEstado] = useState<Estado>("cerrado");
  const ruta = usePathname();
  const enCompra = ruta === "/carrito" || ruta.startsWith("/checkout");
  const unidades = usarConteoCarrito();

  const abrir = useCallback(() => setEstado("abierto"), []);
  const cerrar = useCallback(() => setEstado((e) => (e === "abierto" ? "cerrando" : e)), []);
  const terminar = useCallback(() => setEstado("cerrado"), []);

  useEffect(() => {
    addEventListener(EVENTO_ABRIR_CARRITO, abrir);
    return () => removeEventListener(EVENTO_ABRIR_CARRITO, abrir);
  }, [abrir]);

  // Al ir a otra página (p. ej. «Ir a pagar») el panel se cierra.
  useEffect(() => {
    setEstado((e) => (e === "abierto" ? "cerrando" : e));
  }, [ruta]);

  return (
    <>
      <a
        href="/carrito"
        aria-label={unidades ? `Carrito, ${unidades} ${unidades === 1 ? "producto" : "productos"}` : "Carrito"}
        aria-haspopup="dialog"
        data-carrito-destino
        onClick={(e) => {
          if (enCompra || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          abrir();
        }}
        className="relative hidden rounded-xl bg-plum px-4 py-2 text-ivory hover:bg-black sm:block"
      >
        {/* En celular el carrito está en la barra inferior; este botón igual queda montado
            porque es el que abre el panel (la barra le avisa con EVENTO_ABRIR_CARRITO). */}
        Carrito
        {unidades > 0 && (
          <span
            key={unidades /* al cambiar el número, la burbuja vuelve a aparecer con su animación */}
            aria-hidden="true"
            className="contador-carrito absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-berry px-1 text-[11px] font-bold leading-none text-white tabular-nums ring-2 ring-ivory"
          >
            {unidades > 99 ? "99+" : unidades}
          </span>
        )}
      </a>
      {estado !== "cerrado" && (
        <PanelCarrito cerrando={estado === "cerrando"} pedirCierre={cerrar} alTerminar={terminar} />
      )}
    </>
  );
}

function PanelCarrito({ cerrando, pedirCierre, alTerminar }: { cerrando: boolean; pedirCierre: () => void; alTerminar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const hoja = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [arrastre, setArrastre] = useState(0); // px que la hoja bajó con el dedo (solo celular)
  const [arrastrando, setArrastrando] = useState(false);
  const gesto = useRef<{ y: number; t: number; id: number } | null>(null);

  // Abrir: showModal (atrapa el foco, Escape, el resto de la página queda inerte) y, un cuadro
  // después, la clase que dispara la transición de entrada. La página de fondo no se desplaza.
  useEffect(() => {
    const d = dialogo.current!;
    // Al cerrar, el foco vuelve a quien abrió el panel (o al botón Carrito, si ese ya no sirve:
    // p. ej. «Agregar al carrito» queda deshabilitado mientras agrega).
    const previo = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    d.showModal();
    usarContenedorAvisos(d); // los avisos se ven encima del panel, no debajo del fondo oscuro
    const raiz = document.documentElement;
    const desborde = raiz.style.overflow;
    raiz.style.overflow = "hidden";
    const cuadro = requestAnimationFrame(() => requestAnimationFrame(() => setVisible(true)));
    return () => {
      cancelAnimationFrame(cuadro);
      raiz.style.overflow = desborde;
      usarContenedorAvisos(null);
      d.close();
      const destino = previo?.isConnected && !previo.matches(":disabled") ? previo : document.querySelector<HTMLElement>('a[aria-haspopup="dialog"][href="/carrito"]');
      destino?.focus({ preventScroll: true });
    };
  }, []);

  // Cerrar: se quita la clase (la hoja sale) y al terminar la transición se desmonta.
  useEffect(() => {
    if (!cerrando) return;
    setVisible(false);
    setArrastre(0);
    const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(alTerminar, quieto ? 0 : DURACION_MS);
    return () => clearTimeout(t);
  }, [cerrando, alTerminar]);

  // Arrastre de la hoja en celular: sigue al dedo 1:1 (solo hacia abajo; hacia arriba resiste)
  // y al soltar se cierra si bajó bastante o si se lanzó rápido; si no, vuelve a su lugar.
  const empezar = (e: React.PointerEvent) => {
    if (!matchMedia("(max-width: 639px)").matches || cerrando) return;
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
    const velocidad = dy / Math.max(1, performance.now() - g.t); // px/ms
    const alto = hoja.current?.offsetHeight ?? 600;
    if (dy > Math.min(140, alto * 0.3) || (dy > 20 && velocidad > 0.5)) pedirCierre();
    else setArrastre(0);
  };

  return (
    <dialog
      ref={dialogo}
      aria-labelledby="carrito-lateral-titulo"
      data-visible={visible}
      onCancel={(e) => {
        e.preventDefault(); // Escape: se cierra con animación
        pedirCierre();
      }}
      onClick={(e) => {
        if (e.target === dialogo.current) pedirCierre(); // clic en el fondo oscuro
      }}
      className="panel-carrito"
    >
      <div
        ref={hoja}
        className="panel-carrito-hoja"
        data-arrastrando={arrastrando || undefined}
        style={arrastre ? { transform: `translateY(${arrastre}px)` } : undefined}
      >
        {/* Asa para arrastrar (solo celular). */}
        <div
          onPointerDown={empezar}
          onPointerMove={mover}
          onPointerUp={soltar}
          onPointerCancel={soltar}
          className="flex shrink-0 cursor-grab touch-none justify-center pb-1 pt-3 active:cursor-grabbing sm:hidden"
          aria-hidden="true"
        >
          <span className="h-1.5 w-12 rounded-full bg-plum/20" />
        </div>
        <ProveedorCompra>
          <Contenido pedirCierre={pedirCierre} />
        </ProveedorCompra>
      </div>
    </dialog>
  );
}

function Contenido({ pedirCierre }: { pedirCierre: () => void }) {
  const { listo, items, total, totalItems, cambiarCantidad, quitar } = useCompra();
  const [errores, setErrores] = useState<Record<string, string | null>>({});
  const [ocupados, setOcupados] = useState<Record<string, boolean>>({});

  const conLinea = async (id: string | number, accion: () => Promise<void>) => {
    setErrores((e) => ({ ...e, [id]: null }));
    setOcupados((o) => ({ ...o, [id]: true }));
    try {
      await accion();
    } catch (err) {
      setErrores((e) => ({ ...e, [id]: err instanceof Error ? err.message : "No se pudo actualizar" }));
    } finally {
      setOcupados((o) => ({ ...o, [id]: false }));
    }
  };
  const hayProblemas = items.some((i) => i.problema);

  return (
    <>
      <header className="flex shrink-0 items-center justify-between gap-3 px-5 pb-3 pt-2 sm:pt-5">
        <div>
          <h2 id="carrito-lateral-titulo" className="font-display text-2xl font-bold text-plum">Tu carrito</h2>
          {listo && items.length > 0 && (
            <p className="text-xs text-plum-soft">{totalItems} {totalItems === 1 ? "producto" : "productos"}</p>
          )}
        </div>
        <button
          type="button"
          onClick={pedirCierre}
          aria-label="Cerrar carrito"
          className="grid h-11 w-11 place-items-center rounded-full text-plum transition-colors hover:bg-plum/5"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </header>

      {!listo ? (
        <div role="status" aria-label="Cargando tu carrito" className="flex-1 space-y-3 px-5">
          {[0, 1].map((i) => <div key={i} aria-hidden="true" className="skeleton h-24 rounded-2xl" />)}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-8 pb-10 text-center">
          <IconoCarrito size={30} className="text-plum-soft" />
          <p className="mt-3 font-display text-xl font-bold">Tu carrito está vacío</p>
          <p className="mt-1 text-sm text-plum-soft">Agrega lo que te guste y aquí lo revisas antes de pagar.</p>
          <Link href="/tienda" onClick={pedirCierre} className="btn-primary mt-5 inline-flex px-6">Ver la tienda</Link>
        </div>
      ) : (
        <>
          <ul className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 pb-3">
            {items.map((item, i) => {
              const p = item.producto;
              const ocupado = ocupados[item.id];
              return (
                <li key={item.id} className="linea-carrito flex gap-3 rounded-2xl border border-plum/10 p-2.5" style={{ "--i": i } as React.CSSProperties}>
                  <Link href={`/producto/${p.id}`} aria-label={`Ver ${p.nombre}`} className="foto-vacia relative h-24 w-20 shrink-0 overflow-hidden rounded-xl">
                    <Foto url={p.imagen_url} alt={p.nombre} sizes="80px" />
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-1">
                      <div className="min-w-0">
                        <Link href={`/producto/${p.id}`} className="line-clamp-2 text-sm font-bold leading-snug hover:text-berry">{p.nombre}</Link>
                        <p className="mt-0.5 text-xs text-plum-soft">{[item.talla && `Talla ${item.talla}`, item.color].filter(Boolean).join(" · ")}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => conLinea(item.id, () => quitar(item.id))}
                        disabled={ocupado}
                        aria-label={`Quitar ${p.nombre} del carrito`}
                        className="-mr-1 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-plum-soft transition-colors hover:bg-plum/5 hover:text-berry disabled:opacity-50"
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        </svg>
                      </button>
                    </div>
                    <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                      <div className="flex items-center rounded-lg border border-plum/15">
                        <button type="button" onClick={() => conLinea(item.id, () => cambiarCantidad(item.id, item.cantidad - 1))} disabled={ocupado} aria-label={`Restar una unidad de ${p.nombre}`} className="grid h-9 w-9 place-items-center hover:text-berry disabled:opacity-50">−</button>
                        <span className="w-6 text-center text-sm font-bold tabular-nums" aria-live="polite">{item.cantidad}</span>
                        <button type="button" onClick={() => conLinea(item.id, () => cambiarCantidad(item.id, item.cantidad + 1))} disabled={ocupado || (item.disponible !== undefined && item.cantidad >= item.disponible)} aria-label={`Sumar una unidad de ${p.nombre}`} className="grid h-9 w-9 place-items-center hover:text-berry disabled:opacity-50">+</button>
                      </div>
                      <span className="precio">{soles(item.subtotal)}</span>
                    </div>
                    {(item.problema || errores[item.id]) && (
                      <p className="mt-1.5 text-xs text-berry-dark" role="alert">{item.problema ?? errores[item.id]}</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          <footer className="shrink-0 space-y-3 border-t border-plum/10 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-plum-soft">Subtotal (sin envío)</span>
              <span className="cifra text-xl font-semibold">{soles(total)}</span>
            </div>
            {hayProblemas ? (
              <>
                <p className="text-xs text-berry-dark" role="alert">Algunos productos cambiaron de disponibilidad. Ajusta las cantidades para continuar.</p>
                <button type="button" disabled className="btn-primary min-h-12! w-full cursor-not-allowed opacity-50">Ir a pagar</button>
              </>
            ) : (
              <Link href="/checkout" className="btn-primary min-h-12! w-full">Ir a pagar <IconoFlecha size={18} /></Link>
            )}
            <Link href="/carrito" className="block text-center text-sm font-semibold text-plum underline-offset-4 hover:underline">Ver carrito completo</Link>
          </footer>
        </>
      )}
    </>
  );
}
