import { useEffect, useState } from "react";

// Instalar el panel como app. El navegador avisa que se puede instalar (beforeinstallprompt)
// una sola vez y muy temprano, a veces antes de que exista el menú: por eso prepararInstalacion()
// lo guarda al arrancar (main.jsx) y este hook lo usa cuando haga falta.

let aviso = null;
const avisar = () => window.dispatchEvent(new Event("anita:instalable"));

export function prepararInstalacion() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    aviso = e;
    avisar();
  });
  window.addEventListener("appinstalled", () => {
    aviso = null;
    avisar();
  });
  // El service worker solo muestra «Sin conexión» si se abre sin internet (ver public/sw.js).
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
  }
}

const yaInstalada = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const esIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

// { puede, iphone, instalar }: puede = hay algo que ofrecer; en iPhone no hay aviso del
// navegador y hay que explicarlo (instalar devuelve "iphone" en ese caso).
export function useInstalarApp() {
  const [, refrescar] = useState(0);
  useEffect(() => {
    const alCambiar = () => refrescar((n) => n + 1);
    window.addEventListener("anita:instalable", alCambiar);
    return () => window.removeEventListener("anita:instalable", alCambiar);
  }, []);

  const iphone = !aviso && esIphone();
  const puede = !yaInstalada() && (!!aviso || iphone);
  const instalar = async () => {
    if (!aviso) return iphone ? "iphone" : null;
    await aviso.prompt();
    const { outcome } = await aviso.userChoice;
    if (outcome === "accepted") {
      aviso = null;
      avisar();
    }
    return outcome;
  };
  return { puede, iphone, instalar };
}
