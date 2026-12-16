import React, { useState } from "react";
import { IconSearch, IconClose } from "../Icons.jsx";
import useConsulta from "../../hooks/useConsulta.js";
import HojaPanel from "./HojaPanel.jsx";
import Desplegable from "../Desplegable.jsx";

// Búsqueda y filtros con el MISMO aspecto en todas las pantallas del panel:
// buscador a la izquierda, filtros al lado y "Limpiar filtros" cuando hay alguno activo.
// En celular quedan el buscador y un botón «Filtros» que abre los filtros en una hoja desde abajo
// (antes ocupaban media pantalla antes de llegar a la lista).

const claseControl =
  "h-11 rounded-full bg-[var(--admin-surface)] text-sm font-semibold text-plum ring-1 ring-plum/15 transition-shadow hover:ring-plum focus:outline-hidden focus:ring-2 focus:ring-plum";

// Compara sin importar mayúsculas ni tildes; cada palabra escrita debe aparecer en algún campo.
const normalizar = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export function coincide(busqueda, ...campos) {
  const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return true;
  const texto = normalizar(campos.join(" "));
  return palabras.every((p) => texto.includes(p));
}

export function SelectFiltro({ etiqueta, value, onChange, children }) {
  return (
    <Desplegable aria-label={etiqueta} value={value} onChange={(e) => onChange(e.target.value)} className={`${claseControl} pl-4 pr-3`}>
      {children}
    </Desplegable>
  );
}

export function CampoFecha({ etiqueta, value, onChange, min, max }) {
  return (
    <label className="flex items-center gap-2 text-sm font-semibold text-plum-soft">
      {etiqueta}
      <input
        type="date"
        value={value}
        min={min || undefined}
        max={max || undefined}
        onChange={(e) => onChange(e.target.value)}
        className={`${claseControl} px-4`}
      />
    </label>
  );
}

function IconoFiltros() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </svg>
  );
}

export default function BarraFiltros({ busqueda, onBusqueda, placeholder, hayFiltros, onLimpiar, children }) {
  const celular = useConsulta("(max-width: 639px)");
  const [hoja, setHoja] = useState(false);
  const hayControles = React.Children.toArray(children).some(Boolean);
  const celularConFiltros = celular && hayControles;

  return (
    <div className="mb-5 mt-6 flex flex-wrap items-center gap-2" role="search">
      {celularConFiltros && (
        <HojaPanel
          abierta={hoja}
          onCambiar={setHoja}
          titulo="Filtros"
          pie={
            <div className="flex gap-2">
              {hayFiltros && (
                <button type="button" onClick={onLimpiar} className="min-h-12 flex-1 rounded-full font-bold text-berry ring-1 ring-plum/15 active:bg-plum/5">
                  Limpiar
                </button>
              )}
              <button type="button" onClick={() => setHoja(false)} className="min-h-12 flex-[2] rounded-full bg-plum font-bold text-ivory active:opacity-85">
                Ver resultados
              </button>
            </div>
          }
        >
          <div className="hoja-filtros">{children}</div>
        </HojaPanel>
      )}
      <div className="relative min-w-0 flex-1 sm:min-w-[220px] sm:max-w-sm">
        <IconSearch size={15} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-plum-soft" />
        <input
          type="search"
          value={busqueda}
          maxLength={80}
          aria-label={placeholder}
          placeholder={placeholder}
          onChange={(e) => onBusqueda(e.target.value)}
          className={`${claseControl} w-full pl-10 pr-9 [&::-webkit-search-cancel-button]:appearance-none`}
        />
        {busqueda && (
          <button
            type="button"
            onClick={() => onBusqueda("")}
            aria-label="Borrar búsqueda"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-plum-soft hover:text-berry"
          >
            <IconClose size={12} />
          </button>
        )}
      </div>
      {celularConFiltros ? (
        <button
          type="button"
          onClick={() => setHoja(true)}
          aria-haspopup="dialog"
          className={`relative inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold ring-1 transition-colors ${
            hayFiltros ? "bg-plum text-ivory ring-plum" : "bg-[var(--admin-surface)] text-plum ring-plum/15"
          }`}
        >
          <IconoFiltros />
          Filtros
          {hayFiltros && <span className="h-2 w-2 rounded-full bg-[#e9a6dd]" aria-label="(hay filtros activos)" />}
        </button>
      ) : (
        children
      )}
      {hayFiltros && !celularConFiltros && (
        <button type="button" onClick={onLimpiar} className="px-2 text-sm font-bold text-berry hover:underline">
          Limpiar filtros
        </button>
      )}
    </div>
  );
}
