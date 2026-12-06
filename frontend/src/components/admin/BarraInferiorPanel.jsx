import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { rutaAdmin } from "../../lib/appMode.js";

// Barra inferior del panel en celular y tablet (y en la app instalada): las secciones que más se
// usan, «Vender» al centro (si el rol vende en mostrador) y «Menú», que abre la barra lateral
// completa con el resto de secciones y la cuenta. Se esconde mientras el teclado está abierto.

function IconoMenu({ size = 22 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h10" />
    </svg>
  );
}

function usarTecladoAbierto() {
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    const escribe = (el) =>
      el instanceof HTMLElement && (el.matches("input:not([type=checkbox],[type=radio],[type=range]), textarea") || el.isContentEditable);
    const entra = (e) => setAbierto(escribe(e.target));
    const sale = () => setTimeout(() => setAbierto(escribe(document.activeElement)), 0);
    document.addEventListener("focusin", entra);
    document.addEventListener("focusout", sale);
    return () => {
      document.removeEventListener("focusin", entra);
      document.removeEventListener("focusout", sale);
    };
  }, []);
  return abierto;
}

export default function BarraInferiorPanel({ secciones, seccionActiva, enVenta, puedeVender, menuAbierto, onMenu }) {
  const teclado = usarTecladoAbierto();
  const principales = secciones.filter((s) => s.id !== "ajustes");
  const cupo = puedeVender ? 3 : 4;
  const visibles = principales.slice(0, cupo);
  // Con «Vender» al centro: dos secciones a la izquierda y una a la derecha.
  const izquierda = puedeVender ? visibles.slice(0, 2) : visibles;
  const derecha = puedeVender ? visibles.slice(2) : [];
  const enMenu = menuAbierto || (seccionActiva && !visibles.some((s) => s.id === seccionActiva) && !enVenta);

  const pestana = (s) => {
    const activa = s.id === seccionActiva && !enVenta && !menuAbierto;
    return (
      <li key={s.id} className="flex flex-1">
        <Link to={s.to} aria-current={activa ? "page" : undefined} className="barra-panel-pestana flex min-h-14 flex-1 flex-col items-center justify-center gap-1 pb-1 pt-1.5">
          <span className={`barra-panel-icono grid h-8 w-14 place-items-center rounded-full ${activa ? "bg-[#fff] text-[#1c1a1d]" : "text-white/65"}`}>
            <s.Icon size={20} />
          </span>
          <span className={`text-[11px] leading-none ${activa ? "font-bold text-white" : "font-semibold text-white/65"}`}>{s.label}</span>
        </Link>
      </li>
    );
  };

  return (
    <nav
      aria-label="Secciones principales"
      data-teclado={teclado || undefined}
      className="barra-panel fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-chrome pb-[env(safe-area-inset-bottom)] text-white lg:hidden"
    >
      <ul className="mx-auto flex max-w-xl px-1">
        {izquierda.map(pestana)}
        {puedeVender && (
          <li className="flex flex-1 justify-center">
            <Link
              to={rutaAdmin("/pedidos/nueva-venta")}
              aria-current={enVenta ? "page" : undefined}
              className="barra-panel-pestana flex min-h-14 flex-col items-center justify-center gap-1 pb-1 pt-1.5"
            >
              <span
                className={`barra-panel-icono grid h-11 w-11 -translate-y-1 place-items-center rounded-full shadow-[0_6px_16px_-6px_rgb(0_0_0/0.6)] ${
                  enVenta ? "bg-[#e9a6dd] text-[#1c1a1d]" : "bg-[#fff] text-[#1c1a1d]"
                }`}
              >
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
              </span>
              <span className={`-mt-1 text-[11px] leading-none ${enVenta ? "font-bold text-white" : "font-semibold text-white/65"}`}>Vender</span>
            </Link>
          </li>
        )}
        {derecha.map(pestana)}
        <li className="flex flex-1">
          <button
            type="button"
            onClick={onMenu}
            aria-haspopup="dialog"
            aria-expanded={menuAbierto}
            className="barra-panel-pestana flex min-h-14 flex-1 flex-col items-center justify-center gap-1 pb-1 pt-1.5"
          >
            <span className={`barra-panel-icono grid h-8 w-14 place-items-center rounded-full ${enMenu ? "bg-[#fff] text-[#1c1a1d]" : "text-white/65"}`}>
              <IconoMenu size={20} />
            </span>
            <span className={`text-[11px] leading-none ${enMenu ? "font-bold text-white" : "font-semibold text-white/65"}`}>Menú</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
