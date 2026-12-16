"use client";

import { useEffect, useState } from "react";
import { CLAVE_NIEVE, EVENTO_NIEVE } from "./Nieve";

// En la franja de Navidad: apaga o prende los copos de nieve (se recuerda en este navegador).
export function BotonNieve() {
  const [prendida, setPrendida] = useState(true);
  useEffect(() => {
    try {
      setPrendida(localStorage.getItem(CLAVE_NIEVE) !== "no");
    } catch {
      // sin localStorage queda prendida
    }
  }, []);

  const alternar = () => {
    const nuevo = !prendida;
    setPrendida(nuevo);
    try {
      localStorage.setItem(CLAVE_NIEVE, nuevo ? "si" : "no");
    } catch {
      // sin localStorage solo cambia en esta página
    }
    dispatchEvent(new Event(EVENTO_NIEVE));
  };

  return (
    <button
      type="button"
      onClick={alternar}
      aria-pressed={prendida}
      className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold text-white/85 ring-1 ring-white/30 transition-colors hover:bg-white/10 hover:text-white"
    >
      {prendida ? "Quitar nieve" : "Poner nieve"}
    </button>
  );
}
