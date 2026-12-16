import React from "react";
import { Link } from "react-router-dom";
import { LayoutGroup, motion } from "motion/react";
import { Menu } from "@base-ui/react/menu";
import { Tooltip } from "@base-ui/react/tooltip";
import { IconLogout, IconMoon, IconSearch, IconStore, IconSun, IconUser } from "../Icons.jsx";
import { rutaAdmin } from "../../lib/appMode.js";
import CampanaNotificaciones from "./CampanaNotificaciones.jsx";
import { useInstalarApp } from "../../hooks/useInstalarApp.js";
import { useToast } from "../../context/ToastContext.jsx";

// Barra lateral del panel, de arriba abajo: la marca, el buscador (Ctrl + K), «Nueva venta» (si
// el rol vende en mostrador), las 6 secciones con un recuadro blanco que se desliza hasta la
// activa y, al pie, la cuenta: modo oscuro, ver la tienda, cambiar de cuenta y cerrar sesión.
// Colapsada (computadora) solo se ven los iconos, con el nombre al pasar el mouse.

const TRANSICION_MARCA = { type: "spring", stiffness: 520, damping: 42 };

export default function BarraLateral({
  secciones, seccionActiva, usuario, colapsada = false, movil = false, reducir, puedeVender,
  onBuscar, onAlternarColapso, tema, onCambiarTema, tiendaUrl, onCambiarCuenta, onLogout, alNavegar,
}) {
  const transicion = reducir ? { duration: 0 } : TRANSICION_MARCA;
  const nombre = [usuario?.nombre, usuario?.apellido].filter(Boolean).join(" ") || usuario?.email || "Cuenta";
  const oculto = colapsada ? "opacity-0" : "";
  // La caja no tiene Inicio ni pendientes: no ve la campanita.
  const conCampana = usuario?.rol && usuario.rol !== "cajero";
  const app = useInstalarApp();
  const toast = useToast();
  const instalarApp = async () => {
    if ((await app.instalar()) === "iphone") {
      toast.info("En Safari, toca Compartir (el cuadrado con la flecha) y luego «Agregar a inicio».", { titulo: "Instalar en iPhone" });
    }
  };

  return (
    <Tooltip.Provider delay={120}>
      <div className="flex h-full flex-col">
        <div className="flex flex-col gap-2 px-3 pb-3 pt-4">
          {/* Marca y botón para colapsar (en celular la hoja tiene su propia cabecera). */}
          {!movil && (
            <div className={`flex h-10 items-center ${colapsada ? "justify-center" : "justify-between pl-2"}`}>
              {!colapsada && (
                <Link to={rutaAdmin()} onClick={alNavegar} className="whitespace-nowrap text-[15px] font-bold tracking-[0.18em] text-white" aria-label="Inicio del panel">
                  ANITA <span className="text-[#e9a6dd]">NEW</span> STYLE
                </Link>
              )}
              <ConTip texto={colapsada ? "Mostrar menú (Ctrl + B)" : "Ocultar menú (Ctrl + B)"} activo>
                <button
                  type="button"
                  onClick={onAlternarColapso}
                  aria-label={colapsada ? "Mostrar el menú completo" : "Dejar solo los iconos"}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] text-white/60 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <IconoPanel size={18} />
                </button>
              </ConTip>
            </div>
          )}

          {/* Buscador y campanita en la misma fila (una debajo de la otra con el menú colapsado). */}
          <div className={`flex gap-2 ${colapsada ? "flex-col" : "items-center"}`}>
          <ConTip texto="Buscar (Ctrl + K)" activo={colapsada}>
            <button
              type="button"
              onClick={onBuscar}
              aria-label="Buscar pedidos, clientes, productos o secciones (Ctrl + K)"
              className={`flex h-10 min-w-0 items-center gap-2.5 overflow-hidden rounded-[10px] border border-white/15 px-[11px] text-left text-[13px] text-white/55 transition-colors hover:border-white/30 hover:text-white/80 ${colapsada ? "" : "flex-1"}`}
            >
              <IconSearch size={16} className="shrink-0" />
              <span className={`flex-1 whitespace-nowrap transition-opacity duration-200 ${oculto}`}>Pedido, cliente o SKU</span>
              <kbd className={`whitespace-nowrap rounded border border-white/20 px-1.5 font-sans text-[10px] transition-opacity duration-200 ${oculto}`}>Ctrl K</kbd>
            </button>
          </ConTip>
          {conCampana && !movil && <CampanaNotificaciones lado="right" />}
          </div>

          {puedeVender && (
            <ConTip texto="Nueva venta" activo={colapsada}>
              <Link
                to={rutaAdmin("/pedidos/nueva-venta")}
                onClick={alNavegar}
                aria-label="Nueva venta"
                className="mt-1 flex h-11 items-center justify-center gap-2 overflow-hidden bg-[#fff] text-[12px] font-extrabold tracking-[0.14em] text-[#1c1a1d] transition-colors hover:bg-[#f3e4f0]"
              >
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true" className="shrink-0"><path d="M12 5v14M5 12h14" /></svg>
                {!colapsada && <span className="whitespace-nowrap">NUEVA VENTA</span>}
              </Link>
            </ConTip>
          )}
        </div>

        <LayoutGroup id={movil ? "menu-movil" : "menu"}>
          <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overflow-x-hidden px-3 pb-3" aria-label="Secciones del panel">
            {secciones.map((s) => {
              const activa = s.id === seccionActiva;
              return (
                <ConTip key={s.id} texto={s.label} activo={colapsada}>
                  <Link
                    to={s.to}
                    onClick={alNavegar}
                    aria-label={s.label}
                    aria-current={activa ? "page" : undefined}
                    className={`relative flex h-11 shrink-0 items-center gap-3 rounded-[10px] px-3 text-sm font-semibold transition-colors ${
                      activa ? "text-[#1c1a1d]" : "text-white/70 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {activa && <motion.span layoutId="marca-activa" transition={transicion} aria-hidden="true" className="absolute inset-0 rounded-[10px] bg-[#fff]" />}
                    <s.Icon size={18} className="relative shrink-0" />
                    <span className={`relative truncate whitespace-nowrap transition-opacity duration-200 ${oculto}`}>{s.label}</span>
                  </Link>
                </ConTip>
              );
            })}
          </nav>
        </LayoutGroup>

        <div className="border-t border-white/10 p-3">
          <Menu.Root>
            <Menu.Trigger
              className="flex w-full items-center gap-3 rounded-[10px] p-1.5 text-left transition-colors hover:bg-white/10 data-[popup-open]:bg-white/10"
              aria-label={`Cuenta de ${nombre}`}
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-berry text-sm font-bold text-white">{iniciales(nombre)}</span>
              <span className={`grid min-w-0 flex-1 leading-tight transition-opacity duration-200 ${oculto}`}>
                <span className="truncate text-sm font-semibold text-white">{nombre}</span>
                <span className="truncate text-xs text-white/60">{usuario?.rol_label}</span>
              </span>
              <IconoDesplegar className={`shrink-0 text-white/60 transition-opacity duration-200 ${oculto}`} />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner side={movil ? "top" : "right"} align="end" sideOffset={10} className="z-[60]">
                <Menu.Popup className="menu-cuenta w-60 origin-[var(--transform-origin)] rounded-xl border border-white/10 bg-carbon p-1.5 text-white shadow-[0_24px_48px_-16px_rgb(0_0_0/0.6)] outline-none">
                  <div className="flex items-center gap-2.5 px-2 py-2">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-berry text-xs font-bold">{iniciales(nombre)}</span>
                    <span className="grid min-w-0 leading-tight">
                      <span className="truncate text-sm font-semibold">{nombre}</span>
                      <span className="truncate text-xs text-white/60">{usuario?.email}</span>
                    </span>
                  </div>
                  <div className="my-1 h-px bg-white/10" />
                  <Menu.Item onClick={onCambiarTema} closeOnClick={false} className={CLASE_ITEM}>
                    {tema === "oscuro" ? <IconSun size={16} /> : <IconMoon size={16} />} {tema === "oscuro" ? "Modo claro" : "Modo oscuro"}
                  </Menu.Item>
                  {tiendaUrl && (
                    <Menu.Item render={<a href={tiendaUrl} target="_blank" rel="noopener noreferrer" />} className={CLASE_ITEM}>
                      <IconStore size={16} /> Ver la tienda
                    </Menu.Item>
                  )}
                  {app.puede && (
                    <Menu.Item onClick={instalarApp} className={CLASE_ITEM}>
                      <IconoInstalar /> Instalar el panel como app
                    </Menu.Item>
                  )}
                  <div className="my-1 h-px bg-white/10" />
                  <Menu.Item onClick={onCambiarCuenta} className={CLASE_ITEM}>
                    <IconUser size={16} /> Cambiar de cuenta
                  </Menu.Item>
                  <Menu.Item onClick={onLogout} className={`${CLASE_ITEM} !text-[#e9a6dd]`}>
                    <IconLogout size={16} /> Cerrar sesión
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </div>
      </div>
    </Tooltip.Provider>
  );
}

const CLASE_ITEM =
  "flex cursor-default items-center gap-2.5 rounded-lg px-2 py-2 text-sm font-semibold text-white/85 no-underline outline-none data-[highlighted]:bg-white/10 data-[highlighted]:text-white";

// Con la barra colapsada solo se ve el icono: el nombre aparece a la derecha al pasar el mouse
// o con el foco (Tooltip de Base UI, en un portal para que la barra no lo recorte).
function ConTip({ texto, activo, children }) {
  if (!activo) return children;
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={children} />
      <Tooltip.Portal>
        <Tooltip.Positioner side="right" sideOffset={14} className="z-[70]">
          <Tooltip.Popup className="tip-menu rounded-lg border border-white/10 bg-carbon px-2.5 py-1.5 text-xs font-semibold text-white shadow-lg">
            {texto}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

function IconoInstalar() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="2" width="12" height="20" rx="2.5" /><path d="M12 7v7M9 11l3 3 3-3M10 18h4" />
    </svg>
  );
}

function iniciales(nombre) {
  const partes = nombre.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return ((partes[0]?.[0] ?? "") + (partes[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function IconoPanel({ size = 18, className = "" }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
      <path d="M9.5 4.5v15" />
    </svg>
  );
}

function IconoDesplegar({ className = "" }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="m8 9 4-4 4 4M8 15l4 4 4-4" />
    </svg>
  );
}
