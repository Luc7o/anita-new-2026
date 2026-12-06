"use client";

import { useEffect, useState } from "react";

// «Instalar la app»: en Android y en la computadora (Chrome, Edge) abre el aviso del navegador
// para instalarla. En iPhone no hay ese aviso: se explica cómo agregarla desde Safari. Si la
// tienda ya se abrió como app instalada, no se muestra nada.

type AvisoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function InstalarApp({ className = "" }: { className?: string }) {
  const [aviso, setAviso] = useState<AvisoInstalar | null>(null);
  const [esIphone, setEsIphone] = useState(false);
  const [instalada, setInstalada] = useState(true); // hasta saberlo, no se muestra
  const [ayuda, setAyuda] = useState(false);

  useEffect(() => {
    const nav = navigator as Navigator & { standalone?: boolean };
    setInstalada(matchMedia("(display-mode: standalone)").matches || nav.standalone === true);
    setEsIphone(/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    const alAviso = (e: Event) => {
      e.preventDefault();
      setAviso(e as AvisoInstalar);
    };
    const alInstalar = () => {
      setInstalada(true);
      setAviso(null);
    };
    window.addEventListener("beforeinstallprompt", alAviso);
    window.addEventListener("appinstalled", alInstalar);
    return () => {
      window.removeEventListener("beforeinstallprompt", alAviso);
      window.removeEventListener("appinstalled", alInstalar);
    };
  }, []);

  if (instalada || (!aviso && !esIphone)) return null;

  const instalar = async () => {
    if (!aviso) return setAyuda((v) => !v);
    await aviso.prompt();
    const { outcome } = await aviso.userChoice;
    if (outcome === "accepted") setAviso(null);
  };

  return (
    <span className="relative inline-block">
      <button type="button" onClick={instalar} aria-expanded={aviso ? undefined : ayuda} className={className}>
        Instalar la app
      </button>
      {ayuda && (
        <span role="status" className="absolute bottom-full left-0 z-20 mb-2 block w-64 rounded-xl bg-plum p-3 text-left text-xs leading-relaxed text-ivory shadow-lg">
          En Safari, toca <b>Compartir</b> (el cuadrado con la flecha) y luego <b>Agregar a inicio</b>.
        </span>
      )}
    </span>
  );
}

// Registra el service worker (solo en producción: en desarrollo estorbaría al recargar).
export function RegistroApp() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
