"use client";

import { useEffect, useState } from "react";
import { CLAVE_NIEVE, EVENTO_NIEVE, type TipoEfecto } from "./Nieve";

// En la franja del tema: apaga o prende lo que cae (nieve o confeti; se recuerda en este navegador).
export function BotonNieve({ tipo = "nieve" }: { tipo?: TipoEfecto }) {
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
      className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold opacity-85 ring-1 ring-current/30 transition hover:bg-white/10 hover:opacity-100"
    >
      {tipo === "confeti" ? (prendida ? "Quitar confeti" : "Poner confeti") : prendida ? "Quitar nieve" : "Poner nieve"}
    </button>
  );
}
