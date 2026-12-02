import { rutaAdmin, TIENDA_URL } from "../../lib/appMode.js";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import { Dialog } from "@base-ui/react/dialog";
import BarraLateral, { IconoPanel } from "./BarraLateral.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import Logo from "../Logo.jsx";
import {
  IconDashboard, IconBag, IconTag, IconPackage, IconStore, IconTruck, IconUsers, IconSettings,
  IconCart, IconGift, IconBook, IconSun, IconMoon, IconReport, IconWarehouse, IconReceipt,
} from "../Icons.jsx";
import useTemaAdmin from "../../hooks/useTemaAdmin.js";
import useReducirMovimiento from "../../hooks/useReducirMovimiento.js";
import {
  PUEDE_VER_PRODUCTOS, PUEDE_GESTIONAR_CATEGORIAS, PUEDE_VER_PEDIDOS, PUEDE_REGISTRAR_VENTA, PUEDE_VER_INICIO, PUEDE_VER_PROVEEDORES,
  PUEDE_GESTIONAR_USUARIOS, PUEDE_VER_CONFIGURACION, PUEDE_VER_PROMOCIONES, PUEDE_VER_RECLAMACIONES, PUEDE_VER_COMPRAS, PUEDE_VER_ALMACEN,
  CAJERO, PUEDE_VER_RECOJOS, PUEDE_VER_REPORTES,
} from "../../roles.js";

// El menú va agrupado por sección (antes eran 14 opciones seguidas): cada grupo muestra su
// título solo si el rol ve al menos una de sus opciones. «padre»: la opción va dentro del
// submenú de esa otra (si el rol la ve); «etiquetaHijo»: cómo se llama el padre dentro de él.
const TODOS_LOS_ITEMS = [
  { to: rutaAdmin(), label: "Dashboard", Icon: IconDashboard, exact: true, roles: PUEDE_VER_INICIO, grupo: "General" },
  { to: rutaAdmin("/pedidos"), label: "Pedidos", etiquetaHijo: "Todos los pedidos", Icon: IconPackage, exact: true, roles: PUEDE_VER_PEDIDOS, grupo: "Ventas" },
  { to: rutaAdmin("/pedidos/nueva-venta"), label: "Nueva venta", Icon: IconCart, roles: PUEDE_REGISTRAR_VENTA, padre: rutaAdmin("/pedidos"), grupo: "Ventas" },
  { to: rutaAdmin("/pedidos/recojos"), label: "Recojos en tienda", Icon: IconStore, roles: PUEDE_VER_RECOJOS, padre: rutaAdmin("/pedidos"), grupo: "Ventas" },
  { to: rutaAdmin("/reclamaciones"), label: "Reclamaciones", Icon: IconBook, roles: PUEDE_VER_RECLAMACIONES, grupo: "Ventas" },
  { to: rutaAdmin("/productos"), label: "Productos", Icon: IconBag, roles: PUEDE_VER_PRODUCTOS, grupo: "Catálogo" },
  { to: rutaAdmin("/categorias"), label: "Categorías", Icon: IconTag, roles: PUEDE_GESTIONAR_CATEGORIAS, grupo: "Catálogo" },
  { to: rutaAdmin("/promociones"), label: "Promociones", Icon: IconGift, roles: PUEDE_VER_PROMOCIONES, grupo: "Catálogo" },
  { to: rutaAdmin("/almacen"), label: "Almacén", Icon: IconWarehouse, roles: PUEDE_VER_ALMACEN, grupo: "Inventario" },
  { to: rutaAdmin("/compras"), label: "Compras", Icon: IconReceipt, roles: PUEDE_VER_COMPRAS, grupo: "Inventario" },
  { to: rutaAdmin("/proveedores"), label: "Proveedores", Icon: IconTruck, roles: PUEDE_VER_PROVEEDORES, grupo: "Inventario" },
  { to: rutaAdmin("/reportes"), label: "Reportes", Icon: IconReport, roles: PUEDE_VER_REPORTES, grupo: "Sistema" },
  { to: rutaAdmin("/usuarios"), label: "Usuarios y roles", Icon: IconUsers, roles: PUEDE_GESTIONAR_USUARIOS, grupo: "Sistema" },
  { to: rutaAdmin("/configuracion"), label: "Configuración", Icon: IconSettings, roles: PUEDE_VER_CONFIGURACION, grupo: "Sistema" },
];

// Qué opción del menú corresponde a la ruta actual: la de ruta más larga que coincida
// (así "/pedidos/nueva-venta" marca "Nueva venta" y "/pedidos/123" marca "Pedidos").
// Devuelve -1 si ninguna coincide.
function indiceActivo(items, ruta) {
  const raiz = rutaAdmin();
  let mejor = -1;
  let largo = -1;
  items.forEach((it, i) => {
    const coincide =
      it.to === raiz ? ruta === it.to || ruta === `${it.to}/` : ruta === it.to || ruta.startsWith(`${it.to}/`);
    if (coincide && it.to.length > largo) {
      mejor = i;
      largo = it.to.length;
    }
  });
  return mejor;
}

function TiendaLink() {
  const clases =
    "ml-2 flex items-center gap-2 rounded-[10px] border border-white/25 px-3 py-2 text-sm font-medium text-white hover:bg-white/10";
  const contenido = (
    <>
      <IconStore size={16} />
      <span className="hidden sm:inline">Ver tienda</span>
    </>
  );
  return (
    <a href={TIENDA_URL} target="_blank" rel="noopener noreferrer" className={clases} title="Abrir la tienda">
      {contenido}
    </a>
  );
}

export default function AdminLayout() {
  const { usuario, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { tema, alternar } = useTemaAdmin();

  // Cambiar de cuenta = cerrar la sesión actual y quedar en el login para entrar con otra.
  const cambiarDeCuenta = () => {
    logout();
    navigate("/login", { replace: true });
  };
  const items = TODOS_LOS_ITEMS.filter((item) => !item.roles || item.roles.includes(usuario?.rol));
  const activo = indiceActivo(items, location.pathname);
  const reducir = useReducirMovimiento();
  const fecha = useMemo(
    () => new Date().toLocaleDateString("es-PE", { weekday: "long", day: "numeric", month: "long" }),
    [],
  );

  // Barra lateral colapsada (solo iconos) en computadora: se recuerda entre visitas y se
  // alterna con el botón de la cabecera o con Ctrl/⌘ + B. En celular y tablet es una hoja.
  const [colapsada, setColapsada] = useState(() => localStorage.getItem("admin-menu-colapsado") === "1");
  const [menuMovil, setMenuMovil] = useState(false);
  const alternarMenu = useCallback(() => {
    if (window.matchMedia("(min-width: 1024px)").matches) {
      setColapsada((c) => {
        localStorage.setItem("admin-menu-colapsado", c ? "0" : "1");
        return !c;
      });
    } else {
      setMenuMovil((m) => !m);
    }
  }, []);
  useEffect(() => {
    const atajo = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b" && !e.target.closest?.("input, textarea, [contenteditable]")) {
        e.preventDefault();
        alternarMenu();
      }
    };
    window.addEventListener("keydown", atajo);
    return () => window.removeEventListener("keydown", atajo);
  }, [alternarMenu]);
  useEffect(() => setMenuMovil(false), [location.pathname]);

  // Antes cada clic del menú esperaba 150 ms para una animación de salida: en una herramienta
  // de trabajo eso solo retrasa. Ahora se navega al instante y la sección nueva entra con un
  // fundido corto (ver .adm-page en admin-motion.css).

  // Modo oscuro: un círculo oscuro nace en el botón de la luna y crece hasta cubrir la pantalla.
  // Al volver a modo claro solo hay un fundido suave. Si el navegador no soporta View Transitions
  // (o la persona pidió menos movimiento), el cambio es directo.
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

  return (
    <div className="admin-ui admin-pagina flex min-h-screen flex-col">
      {/* Cabecera oscura fija (estructura de Malhu). Su alto total (contenido + borde) es
          --admin-header-h, que usan la barra lateral y las pestañas para pegarse justo debajo. */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-chrome">
        <div className="flex h-[calc(var(--admin-header-h)-1px)] items-center gap-3 px-4">
          <button
            type="button"
            onClick={alternarMenu}
            aria-label="Mostrar u ocultar el menú (Ctrl + B)"
            title="Menú (Ctrl + B)"
            className="-ml-1.5 grid h-11 w-11 place-items-center rounded-[10px] text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            <IconoPanel size={19} />
          </button>
          <Link to={rutaAdmin()} aria-label="Panel de administración">
            <Logo tone="light" />
          </Link>
          <span className="rounded-sm bg-white/10 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-white/80">
            {usuario?.rol === CAJERO ? "Cajero" : "Admin"}
          </span>
          <div className="ml-auto flex items-center gap-1">
            <span className="hidden max-w-48 truncate text-sm font-semibold text-white sm:inline">
              {usuario?.rol_label}
            </span>
            {/* En el subdominio del admin no hay tienda propia: el botón solo
                aparece si se definió VITE_TIENDA_URL, y abre la tienda aparte. */}
            <button
              type="button"
              onClick={cambiarTema}
              className="flex h-11 w-11 items-center justify-center rounded-[10px] text-white/70 transition-colors hover:bg-white/10 hover:text-white"
              aria-label={tema === "oscuro" ? "Activar modo claro" : "Activar modo oscuro"}
              title={tema === "oscuro" ? "Modo claro" : "Modo oscuro"}
            >
              {tema === "oscuro" ? <IconSun size={16} /> : <IconMoon size={16} />}
            </button>
            {TIENDA_URL && (
              <TiendaLink />
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        {/* Barra lateral (computadora): ocupa todo el lado izquierdo, bajo la cabecera. */}
        <aside
          className={`sticky top-(--admin-header-h) hidden h-[calc(100dvh-var(--admin-header-h))] shrink-0 overflow-hidden bg-carbon text-white transition-[width] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] lg:block ${
            colapsada ? "w-[4.5rem]" : "w-60"
          }`}
        >
          <BarraLateral
            items={items}
            activo={activo}
            usuario={usuario}
            colapsada={colapsada}
            reducir={reducir}
            onCambiarCuenta={cambiarDeCuenta}
            onLogout={logout}
          />
        </aside>

        {/* Celular y tablet: la misma barra como hoja que entra por la izquierda. */}
        <Dialog.Root open={menuMovil} onOpenChange={setMenuMovil}>
          <Dialog.Portal>
            <Dialog.Backdrop className="hoja-menu-fondo fixed inset-0 z-50 bg-black/45 lg:hidden" />
            <Dialog.Popup className="hoja-menu fixed inset-y-0 left-0 z-50 flex w-[min(18rem,85vw)] flex-col bg-carbon text-white shadow-2xl outline-none lg:hidden">
              <div className="flex h-[calc(var(--admin-header-h)-1px)] shrink-0 items-center justify-between border-b border-white/10 px-4">
                <Dialog.Title className="text-sm font-bold uppercase tracking-[0.12em] text-white/60">Menú</Dialog.Title>
                <Dialog.Close aria-label="Cerrar menú" className="grid h-11 w-11 place-items-center rounded-[10px] text-white/70 hover:bg-white/10 hover:text-white">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
                </Dialog.Close>
              </div>
              <div className="min-h-0 flex-1">
                <BarraLateral
                  items={items}
                  activo={activo}
                  usuario={usuario}
                  movil
                  reducir={reducir}
                  onCambiarCuenta={cambiarDeCuenta}
                  onLogout={logout}
                  alNavegar={() => setMenuMovil(false)}
                />
              </div>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>

        <div className="flex min-w-0 flex-1 flex-col">
          <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 px-4 pb-16 pt-8 sm:px-6 lg:px-8">
            {/* key: al cambiar de sección el contenido se vuelve a montar y entra en cascada */}
            <div key={location.pathname} className="adm-page">
              <div className="mb-5 flex flex-wrap items-center gap-2 text-xs text-plum-soft">
                <span className="glass rounded-full px-3 py-1.5">
                  <span className="font-semibold text-plum">Anita</span> › {items[activo]?.label ?? "Panel"}
                </span>
                <span className="glass flex items-center gap-1.5 rounded-full px-3 py-1.5">
                  <span className="first-letter:uppercase">{fecha}</span>
                </span>
              </div>
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
