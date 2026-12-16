import { rutaAdmin, TIENDA_URL } from "../../lib/appMode.js";
import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import { Dialog } from "@base-ui/react/dialog";
import { LayoutGroup, motion } from "motion/react";
import BarraLateral from "./BarraLateral.jsx";
import BarraInferiorPanel from "./BarraInferiorPanel.jsx";
import BuscadorPanel from "./BuscadorPanel.jsx";
import CampanaNotificaciones from "./CampanaNotificaciones.jsx";
import { seccionesDelRol, ubicar } from "./secciones.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { IconSearch } from "../Icons.jsx";
import useTemaAdmin from "../../hooks/useTemaAdmin.js";
import useReducirMovimiento from "../../hooks/useReducirMovimiento.js";
import { PUEDE_REGISTRAR_VENTA, PUEDE_VER_PEDIDOS, PUEDE_VER_PRODUCTOS } from "../../roles.js";

// Estructura del panel: barra lateral con las 6 secciones (Inicio, Ventas, Catálogo, Inventario,
// Negocio, Ajustes) y, arriba del contenido, las pestañas de la sección cuando tiene más de una
// página. En computadora no hay barra superior; en celular y tablet hay una barra mínima con la
// marca y el buscador, y abajo, donde llega el pulgar, las secciones principales, «Vender» y
// «Menú» (que abre la barra lateral completa como hoja).
// Atajos: Ctrl/⌘ + K abre el buscador; Ctrl/⌘ + B colapsa la barra lateral.

export default function AdminLayout() {
  const { usuario, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { tema, alternar } = useTemaAdmin();
  const reducir = useReducirMovimiento();
  const rol = usuario?.rol;

  const secciones = useMemo(() => seccionesDelRol(rol), [rol]);
  const { seccion, pagina } = ubicar(secciones, location.pathname);

  // Cambiar de cuenta = cerrar la sesión actual y quedar en el login para entrar con otra.
  const cambiarDeCuenta = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const [colapsada, setColapsada] = useState(() => localStorage.getItem("admin-menu-colapsado") === "1");
  const [menuMovil, setMenuMovil] = useState(false);
  const [buscador, setBuscador] = useState(false);
  const alternarColapso = useCallback(() => {
    setColapsada((c) => {
      localStorage.setItem("admin-menu-colapsado", c ? "0" : "1");
      return !c;
    });
  }, []);

  useEffect(() => {
    const atajo = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const tecla = e.key.toLowerCase();
      if (tecla === "k") {
        e.preventDefault();
        setBuscador(true);
      } else if (tecla === "b" && !e.target.closest?.("input, textarea, [contenteditable]")) {
        e.preventDefault();
        if (window.matchMedia("(min-width: 1024px)").matches) alternarColapso();
        else setMenuMovil((m) => !m);
      }
    };
    window.addEventListener("keydown", atajo);
    return () => window.removeEventListener("keydown", atajo);
  }, [alternarColapso]);
  useEffect(() => setMenuMovil(false), [location.pathname]);

  // Modo oscuro: un círculo oscuro nace donde se hizo clic y crece hasta cubrir la pantalla.
  // Al volver a modo claro solo hay un fundido suave. Sin View Transitions (o con menos
  // movimiento), el cambio es directo.
  const cambiarTema = (e) => {
    const html = document.documentElement;
    if (!document.startViewTransition || reducir) {
      alternar();
      return;
    }
    const haciaOscuro = tema !== "oscuro";
    const r = e.currentTarget.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const radio = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    if (haciaOscuro) html.classList.add("adm-circulo");
    const transicion = document.startViewTransition(() => {
      flushSync(() => alternar());
      html.classList.toggle("admin-dark", haciaOscuro);
    });
    transicion.ready
      .then(() => {
        if (!haciaOscuro) return;
        html.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radio}px at ${x}px ${y}px)`] },
          { duration: 750, easing: "cubic-bezier(.7,0,.3,1)", pseudoElement: "::view-transition-new(root)" },
        );
      })
      .catch(() => {});
    transicion.finished.catch(() => {}).then(() => html.classList.remove("adm-circulo"));
  };

  const propsBarra = {
    secciones,
    seccionActiva: seccion?.id,
    usuario,
    reducir,
    puedeVender: PUEDE_REGISTRAR_VENTA.includes(rol),
    onBuscar: () => setBuscador(true),
    tema,
    onCambiarTema: cambiarTema,
    tiendaUrl: TIENDA_URL,
    onCambiarCuenta: cambiarDeCuenta,
    onLogout: logout,
  };

  return (
    <div className="admin-ui admin-pagina flex min-h-screen">
      {/* Barra lateral (computadora): todo el alto de la pantalla. */}
      <aside
        className={`sticky top-0 hidden h-dvh shrink-0 overflow-hidden bg-carbon text-white transition-[width] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] lg:block ${
          colapsada ? "w-[4.5rem]" : "w-62"
        }`}
      >
        <BarraLateral {...propsBarra} colapsada={colapsada} onAlternarColapso={alternarColapso} />
      </aside>

      {/* Celular y tablet: la misma barra como hoja que entra por la derecha, del lado de «Menú». */}
      <Dialog.Root open={menuMovil} onOpenChange={setMenuMovil}>
        <Dialog.Portal>
          <Dialog.Backdrop className="hoja-menu-fondo fixed inset-0 z-50 bg-black/45 lg:hidden" />
          <Dialog.Popup className="hoja-menu fixed inset-y-0 right-0 z-50 flex w-[min(18rem,85vw)] flex-col bg-carbon pb-[env(safe-area-inset-bottom)] text-white shadow-2xl outline-none lg:hidden">
            <div className="flex h-[calc(var(--admin-header-h)-1px)] min-h-15 shrink-0 items-center justify-between border-b border-white/10 pl-5 pr-3">
              <Dialog.Title className="whitespace-nowrap text-[15px] font-bold tracking-[0.18em]">
                ANITA <span className="text-[#e9a6dd]">NEW</span> STYLE
              </Dialog.Title>
              <Dialog.Close aria-label="Cerrar menú" className="grid h-11 w-11 place-items-center rounded-[10px] text-white/70 hover:bg-white/10 hover:text-white">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </Dialog.Close>
            </div>
            <div className="min-h-0 flex-1">
              <BarraLateral {...propsBarra} movil alNavegar={() => setMenuMovil(false)} />
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barra superior mínima (celular y tablet). */}
        <header className="sticky top-0 z-40 flex h-[calc(var(--admin-header-h)-1px+env(safe-area-inset-top))] items-center gap-2 border-b border-white/10 bg-chrome px-2 pt-[env(safe-area-inset-top)] lg:hidden">
          <Link to={rutaAdmin()} className="whitespace-nowrap pl-2 text-sm font-bold tracking-[0.18em] text-white">
            ANITA <span className="text-[#e9a6dd]">NEW</span> STYLE
          </Link>
          <button
            type="button"
            onClick={() => setBuscador(true)}
            aria-label="Buscar"
            className="ml-auto grid h-11 w-11 place-items-center rounded-[10px] text-white/75 hover:bg-white/10 hover:text-white"
          >
            <IconSearch size={18} />
          </button>
          {rol && rol !== "cajero" && <CampanaNotificaciones lado="bottom" className="h-11 w-11" />}
        </header>

        <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-6 sm:px-6 lg:px-10 lg:pb-16 lg:pt-8">
          {seccion && seccion.paginas.length > 1 && (
            <PestanasSeccion seccion={seccion} paginaActiva={pagina?.to} reducir={reducir} />
          )}
          {/* Suspense aquí dentro: mientras baja el código de una página, el menú y las pestañas
              siguen en su sitio. key: al cambiar de página el contenido entra con un fundido corto. */}
          <Suspense fallback={null}>
            <div key={location.pathname + location.search} className="adm-page">
              <Outlet />
            </div>
          </Suspense>
        </main>
      </div>

      <BarraInferiorPanel
        secciones={secciones}
        seccionActiva={seccion?.id}
        enVenta={pagina?.to === rutaAdmin("/pedidos/nueva-venta")}
        puedeVender={PUEDE_REGISTRAR_VENTA.includes(rol)}
        menuAbierto={menuMovil}
        onMenu={() => setMenuMovil(true)}
      />

      <BuscadorPanel
        abierto={buscador}
        onCerrar={() => setBuscador(false)}
        secciones={secciones}
        puedeVerPedidos={PUEDE_VER_PEDIDOS.includes(rol)}
        puedeVerProductos={PUEDE_VER_PRODUCTOS.includes(rol)}
      />
    </div>
  );
}

// Pestañas de la sección (p. ej. Ventas: Pedidos · Nueva venta · Recojos · Reclamaciones), con
// una línea que se desliza bajo la activa. En celular la fila se desplaza de lado.
function PestanasSeccion({ seccion, paginaActiva, reducir }) {
  return (
    <LayoutGroup id="pestanas-seccion">
      <nav aria-label={`Páginas de ${seccion.label}`} className="-mx-4 mb-6 overflow-x-auto overflow-y-hidden border-b [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-plum/12 px-4 sm:mx-0 sm:px-0">
        <div className="flex gap-6">
          {seccion.paginas.map((p) => {
            const activa = p.to === paginaActiva;
            return (
              <Link
                key={p.to}
                to={p.to}
                aria-current={activa ? "page" : undefined}
                className={`relative shrink-0 whitespace-nowrap pb-3 pt-1 text-sm font-semibold transition-colors ${
                  activa ? "text-plum" : "text-plum-soft hover:text-plum"
                }`}
              >
                {p.label}
                {activa && (
                  <motion.span
                    layoutId="linea-pestana"
                    transition={reducir ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 42 }}
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-plum"
                  />
                )}
              </Link>
            );
          })}
        </div>
      </nav>
    </LayoutGroup>
  );
}
