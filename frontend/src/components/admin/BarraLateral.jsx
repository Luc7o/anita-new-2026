import React, { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { Menu } from "@base-ui/react/menu";
import { Tooltip } from "@base-ui/react/tooltip";
import { IconLogout, IconUser } from "../Icons.jsx";

// Barra lateral del panel: opciones agrupadas por sección (General, Ventas, Catálogo…), con un
// recuadro blanco que se desliza hasta la opción activa. Las opciones con «padre» se agrupan
// bajo él en un submenú desplegable (p. ej. Pedidos › Nueva venta, Recojos en tienda).
// Colapsada (computadora) solo se ven los iconos, con el nombre al pasar el mouse.
// Al pie, la cuenta: abre un menú con «Cambiar de cuenta» y «Cerrar sesión».

const TRANSICION_MARCA = { type: "spring", stiffness: 520, damping: 42 };

export default function BarraLateral({ items, activo, usuario, colapsada = false, movil = false, reducir, onCambiarCuenta, onLogout, alNavegar }) {
  const rutaActiva = items[activo]?.to;
  const entradas = armarEntradas(items, colapsada);

  // Submenús abiertos: arranca abierto el que contiene la página actual, y se abre solo
  // cuando se navega a una de sus opciones.
  const [abiertos, setAbiertos] = useState(() => new Set(entradas.filter((e) => e.hijos?.some((h) => h.to === rutaActiva)).map((e) => e.to)));
  useEffect(() => {
    const padre = entradas.find((e) => e.hijos?.some((h) => h.to === rutaActiva));
    if (padre) setAbiertos((a) => (a.has(padre.to) ? a : new Set(a).add(padre.to)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rutaActiva]);
  const alternar = (to) =>
    setAbiertos((a) => {
      const n = new Set(a);
      n.has(to) ? n.delete(to) : n.add(to);
      return n;
    });

  const transicion = reducir ? { duration: 0 } : TRANSICION_MARCA;
  const nombre = [usuario?.nombre, usuario?.apellido].filter(Boolean).join(" ") || usuario?.email || "Cuenta";

  return (
    <div className="flex h-full flex-col">
      <Tooltip.Provider delay={120}>
      <LayoutGroup id={movil ? "menu-movil" : "menu"}>
        <nav className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden px-3 pb-3 pt-2" aria-label="Administración">
          {entradas.map((e, i) => (
            <React.Fragment key={e.to}>
              {(i === 0 || entradas[i - 1].grupo !== e.grupo) && <TituloGrupo texto={e.grupo} colapsada={colapsada} primero={i === 0} />}
              {e.hijos ? (
                <Submenu
                  entrada={e}
                  abierto={abiertos.has(e.to)}
                  onAlternar={() => alternar(e.to)}
                  rutaActiva={rutaActiva}
                  transicion={transicion}
                  reducir={reducir}
                  alNavegar={alNavegar}
                />
              ) : (
                <Opcion item={e} activa={e.to === rutaActiva} colapsada={colapsada} transicion={transicion} alNavegar={alNavegar} />
              )}
            </React.Fragment>
          ))}
        </nav>
      </LayoutGroup>
      </Tooltip.Provider>

      <div className="border-t border-white/10 p-3">
        <Menu.Root>
          <Menu.Trigger
            className="flex w-full items-center gap-3 rounded-[10px] p-1.5 text-left transition-colors hover:bg-white/10 data-[popup-open]:bg-white/10"
            aria-label={`Cuenta de ${nombre}`}
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-berry text-sm font-bold text-white">{iniciales(nombre)}</span>
            <span className={`grid min-w-0 flex-1 leading-tight transition-opacity duration-200 ${colapsada ? "opacity-0" : ""}`}>
              <span className="truncate text-sm font-semibold text-white">{nombre}</span>
              <span className="truncate text-xs text-white/60">{usuario?.email}</span>
            </span>
            <IconoDesplegar className={`shrink-0 text-white/60 transition-opacity duration-200 ${colapsada ? "opacity-0" : ""}`} />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner side={movil ? "top" : "right"} align="end" sideOffset={10} className="z-[60]">
              <Menu.Popup className="menu-cuenta w-60 origin-[var(--transform-origin)] rounded-xl border border-white/10 bg-carbon p-1.5 text-white shadow-[0_24px_48px_-16px_rgb(0_0_0/0.6)] outline-none">
                <div className="flex items-center gap-2.5 px-2 py-2">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-berry text-xs font-bold">{iniciales(nombre)}</span>
                  <span className="grid min-w-0 leading-tight">
                    <span className="truncate text-sm font-semibold">{nombre}</span>
                    <span className="truncate text-xs text-white/60">{usuario?.rol_label}</span>
                  </span>
                </div>
                <div className="my-1 h-px bg-white/10" />
                <Menu.Item onClick={onCambiarCuenta} className="flex cursor-default items-center gap-2.5 rounded-lg px-2 py-2 text-sm font-semibold text-white/85 outline-none data-[highlighted]:bg-white/10 data-[highlighted]:text-white">
                  <IconUser size={16} /> Cambiar de cuenta
                </Menu.Item>
                <Menu.Item onClick={onLogout} className="flex cursor-default items-center gap-2.5 rounded-lg px-2 py-2 text-sm font-semibold text-[#e9a6dd] outline-none data-[highlighted]:bg-white/10">
                  <IconLogout size={16} /> Cerrar sesión
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </div>
    </div>
  );
}

// Arma la lista a mostrar: los ítems con «padre» se agrupan bajo él (si el rol también ve al
// padre); colapsada, todo va plano porque no hay espacio para submenús.
function armarEntradas(items, colapsada) {
  if (colapsada) return items;
  const visibles = new Set(items.map((it) => it.to));
  const salida = [];
  for (const it of items) {
    if (it.padre && visibles.has(it.padre)) continue;
    const hijos = items.filter((h) => h.padre === it.to);
    salida.push(hijos.length ? { ...it, hijos: [{ ...it, label: it.etiquetaHijo ?? it.label, hijo: true }, ...hijos] } : it);
  }
  return salida;
}

function TituloGrupo({ texto, colapsada, primero }) {
  return (
    <div className={`relative flex h-8 items-center px-3 ${primero ? "" : "mt-3"}`}>
      <span className={`whitespace-nowrap text-[11px] font-bold uppercase tracking-[0.12em] text-white/50 transition-opacity duration-200 ${colapsada ? "opacity-0" : ""}`}>
        {texto}
      </span>
      <span aria-hidden="true" className={`absolute inset-x-3 top-1/2 h-px bg-white/10 transition-opacity duration-200 ${colapsada ? "" : "opacity-0"}`} />
    </div>
  );
}

function Marca({ transicion }) {
  return <motion.span layoutId="marca-activa" transition={transicion} aria-hidden="true" className="absolute inset-0 rounded-[10px] bg-[#fff]" />;
}

function Opcion({ item, activa, colapsada, transicion, alNavegar }) {
  const enlace = (
    <NavLink
      to={item.to}
      end={item.exact}
      onClick={alNavegar}
      className={`relative flex h-10 shrink-0 items-center gap-3 rounded-[10px] px-3 text-sm font-semibold transition-colors ${
        activa ? "text-[#1c1a1d]" : "text-white/70 hover:bg-white/10 hover:text-white"
      }`}
    >
      {activa && <Marca transicion={transicion} />}
      <item.Icon size={18} className="relative shrink-0" />
      <span className={`relative truncate whitespace-nowrap transition-opacity duration-200 ${colapsada ? "opacity-0" : ""}`}>{item.label}</span>
    </NavLink>
  );
  if (!colapsada) return enlace;
  // Colapsada solo se ve el icono: el nombre aparece a la derecha al pasar el mouse o con el foco.
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={enlace} />
      <Tooltip.Portal>
        <Tooltip.Positioner side="right" sideOffset={14} className="z-[70]">
          <Tooltip.Popup className="tip-menu rounded-lg border border-white/10 bg-carbon px-2.5 py-1.5 text-xs font-semibold text-white shadow-lg">
            {item.label}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

function Submenu({ entrada, abierto, onAlternar, rutaActiva, transicion, reducir, alNavegar }) {
  const contieneActiva = entrada.hijos.some((h) => h.to === rutaActiva);
  return (
    <div>
      <button
        type="button"
        onClick={onAlternar}
        aria-expanded={abierto}
        className={`flex h-10 w-full items-center gap-3 rounded-[10px] px-3 text-sm font-semibold transition-colors hover:bg-white/10 hover:text-white ${
          contieneActiva ? "text-white" : "text-white/70"
        }`}
      >
        <entrada.Icon size={18} className="shrink-0" />
        <span className="truncate">{entrada.label}</span>
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
          className={`ml-auto shrink-0 text-white/50 transition-transform duration-300 ease-[cubic-bezier(0.215,0.61,0.355,1)] ${abierto ? "rotate-90" : ""}`}
        >
          <path d="m9 6 6 6-6 6" />
        </svg>
      </button>
      <AnimatePresence initial={false}>
        {abierto && (
          <motion.ul
            key="hijos"
            initial={reducir ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reducir ? undefined : { height: 0, opacity: 0 }}
            transition={{ duration: reducir ? 0 : 0.28, ease: [0.215, 0.61, 0.355, 1] }}
            className="ml-[1.3rem] flex flex-col gap-0.5 overflow-hidden border-l border-white/15 pl-2.5"
          >
            {entrada.hijos.map((h, i) => {
              const activa = h.to === rutaActiva;
              return (
                <li key={h.to} className={i === 0 ? "pt-0.5" : i === entrada.hijos.length - 1 ? "pb-0.5" : ""}>
                  <NavLink
                    to={h.to}
                    end={h.exact}
                    onClick={alNavegar}
                    className={`relative flex h-9 items-center rounded-[10px] px-3 text-[13px] font-semibold transition-colors ${
                      activa ? "text-[#1c1a1d]" : "text-white/65 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {activa && <Marca transicion={transicion} />}
                    <span className="relative truncate">{h.label}</span>
                  </NavLink>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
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
