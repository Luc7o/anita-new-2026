import React, { useEffect, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { Popover } from "@base-ui/react/popover";
import { Bell } from "@/components/animate-ui/icons/bell.jsx";
import { rutaAdmin } from "../../lib/appMode.js";
import { cargarBandeja, leer, notificacionesDe, suscribir } from "./notificaciones.js";

const PUNTO = { urgente: "bg-peligro", hoy: "bg-berry", semana: "bg-plum/40" };
const ETIQUETA = { urgente: "Urgente", hoy: "Para hoy", semana: "Esta semana" };

// Campanita del panel con lo que está pendiente. `lado`: hacia dónde se abre la lista
// (a la derecha desde la barra lateral, hacia abajo desde la barra del celular).
export default function CampanaNotificaciones({ lado = "right", className = "" }) {
  const { bandeja, cargando } = useSyncExternalStore(suscribir, leer);
  const [abierta, setAbierta] = useState(false);

  useEffect(() => {
    cargarBandeja();
    const alVolver = () => document.visibilityState === "visible" && cargarBandeja();
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, []);

  const avisos = notificacionesDe(bandeja);
  const urgentes = avisos.filter((a) => a.tono === "urgente").length;
  const total = avisos.length;

  return (
    <Popover.Root
      open={abierta}
      onOpenChange={(abrir) => {
        setAbierta(abrir);
        if (abrir) cargarBandeja();
      }}
    >
      <Popover.Trigger
        aria-label={total ? `Notificaciones: ${total} pendientes${urgentes ? `, ${urgentes} urgentes` : ""}` : "Notificaciones"}
        className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-[10px] text-white/70 transition-colors hover:bg-white/10 hover:text-white data-[popup-open]:bg-white/10 data-[popup-open]:text-white ${className}`}
      >
        <Bell size={18} animateOnHover />
        {total > 0 && (
          <span
            aria-hidden="true"
            className={`absolute right-1 top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10px] font-bold leading-none text-white ring-2 ring-carbon ${urgentes ? "bg-peligro" : "bg-berry"}`}
          >
            {total > 9 ? "9+" : total}
          </span>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side={lado} align="start" sideOffset={10} collisionPadding={12} className="z-[60]">
          <Popover.Popup className="admin-ui w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-plum/10 bg-[var(--admin-surface)] text-plum shadow-2xl outline-none">
            <div className="flex items-center justify-between border-b border-plum/10 px-4 py-3">
              <Popover.Title className="text-sm font-bold">Notificaciones</Popover.Title>
              {cargando && <span className="text-xs text-plum-soft">Actualizando…</span>}
            </div>
            {total === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-plum-soft">{bandeja ? "Todo al día. No hay nada pendiente." : "Cargando…"}</p>
            ) : (
              <ul className="max-h-[min(26rem,60vh)] divide-y divide-plum/8 overflow-y-auto">
                {avisos.map((a) => (
                  <li key={a.clave}>
                    <Link
                      to={rutaAdmin(a.ruta)}
                      onClick={() => setAbierta(false)}
                      className="flex gap-3 px-4 py-3 transition-colors hover:bg-plum/[0.04]"
                    >
                      <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${PUNTO[a.tono]}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11px] font-semibold uppercase tracking-wide text-plum-soft">{ETIQUETA[a.tono]}</span>
                        <span className="block text-sm font-semibold">{a.titulo}</span>
                        {a.detalle && <span className="block truncate text-xs text-plum-soft">{a.detalle}</span>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link
              to={rutaAdmin()}
              onClick={() => setAbierta(false)}
              className="block border-t border-plum/10 px-4 py-3 text-center text-sm font-semibold text-berry hover:bg-plum/[0.04]"
            >
              Ver todos los pendientes en Inicio
            </Link>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
