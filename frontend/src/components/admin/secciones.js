import { rutaAdmin } from "../../lib/appMode.js";
import { IconCart, IconHome, IconReport, IconSettings, IconTag, IconWarehouse } from "../Icons.jsx";
import {
  ADMINISTRATIVO, ALMACEN, CAJERO, PUEDE_GESTIONAR_CATEGORIAS, PUEDE_GESTIONAR_USUARIOS, PUEDE_REGISTRAR_VENTA,
  PUEDE_VER_ALMACEN, PUEDE_VER_COMPRAS, PUEDE_VER_CONFIGURACION, PUEDE_VER_INICIO, PUEDE_VER_PEDIDOS,
  PUEDE_VER_PRODUCTOS, PUEDE_VER_PROMOCIONES, PUEDE_VER_PROVEEDORES, PUEDE_VER_RECLAMACIONES, PUEDE_VER_RECOJOS,
  PUEDE_VER_REPORTES, SUPERADMIN, VENTAS, PUEDE_VER_DASHBOARD, PUEDE_VER_SISTEMA,
} from "../../roles.js";

// El panel en 6 secciones, por tarea y no por departamento. Cada sección agrupa páginas que ya
// existían (sus direcciones no cambian) y las muestra como pestañas arriba. Un rol ve una sección
// si puede ver al menos una de sus páginas; el enlace de la sección lleva a la primera que ve.
export const SECCIONES = [
  {
    id: "inicio",
    label: "Inicio",
    Icon: IconHome,
    paginas: [{ to: rutaAdmin(), label: "Inicio", exacta: true, roles: PUEDE_VER_INICIO }],
  },
  {
    id: "ventas",
    label: "Ventas",
    Icon: IconCart,
    paginas: [
      { to: rutaAdmin("/pedidos"), label: "Pedidos", roles: PUEDE_VER_PEDIDOS },
      { to: rutaAdmin("/pedidos/nueva-venta"), label: "Nueva venta", roles: PUEDE_REGISTRAR_VENTA },
      { to: rutaAdmin("/pedidos/recojos"), label: "Recojos en tienda", roles: PUEDE_VER_RECOJOS },
      { to: rutaAdmin("/reclamaciones"), label: "Reclamaciones", roles: PUEDE_VER_RECLAMACIONES },
    ],
  },
  {
    id: "catalogo",
    label: "Catálogo",
    Icon: IconTag,
    paginas: [
      { to: rutaAdmin("/productos"), label: "Productos", roles: PUEDE_VER_PRODUCTOS },
      { to: rutaAdmin("/categorias"), label: "Categorías", roles: PUEDE_GESTIONAR_CATEGORIAS },
      { to: rutaAdmin("/promociones"), label: "Promociones", roles: PUEDE_VER_PROMOCIONES },
    ],
  },
  {
    id: "inventario",
    label: "Inventario",
    Icon: IconWarehouse,
    paginas: [
      { to: rutaAdmin("/almacen"), label: "Stock y movimientos", roles: PUEDE_VER_ALMACEN },
      { to: rutaAdmin("/compras"), label: "Compras", roles: PUEDE_VER_COMPRAS },
      { to: rutaAdmin("/proveedores"), label: "Proveedores", roles: PUEDE_VER_PROVEEDORES },
    ],
  },
  {
    id: "negocio",
    label: "Negocio",
    Icon: IconReport,
    paginas: [
      { to: rutaAdmin("/negocio"), label: "Resumen", roles: PUEDE_VER_DASHBOARD },
      { to: rutaAdmin("/reportes"), label: "Reportes y Excel", roles: PUEDE_VER_REPORTES },
    ],
  },
  {
    id: "ajustes",
    label: "Ajustes",
    Icon: IconSettings,
    paginas: [
      { to: rutaAdmin("/configuracion"), label: "Datos de la tienda", roles: PUEDE_VER_CONFIGURACION },
      { to: rutaAdmin("/usuarios"), label: "Usuarios y roles", roles: PUEDE_GESTIONAR_USUARIOS },
      { to: rutaAdmin("/sistema"), label: "Estado del sistema", roles: PUEDE_VER_SISTEMA },
    ],
  },
];

/** Las secciones que ve un rol, cada una solo con sus páginas permitidas y su destino. */
export function seccionesDelRol(rol) {
  return SECCIONES.map((s) => {
    const paginas = s.paginas.filter((p) => p.roles.includes(rol));
    return paginas.length ? { ...s, paginas, to: paginas[0].to } : null;
  }).filter(Boolean);
}

/** Qué sección y página corresponden a la ruta: la de dirección más larga que coincida
 *  (así "/pedidos/nueva-venta" es Nueva venta y "/pedidos/123" es Pedidos). */
export function ubicar(secciones, ruta) {
  let mejor = { seccion: null, pagina: null };
  let largo = -1;
  for (const s of secciones) {
    for (const p of s.paginas) {
      const coincide = p.exacta ? ruta === p.to || ruta === `${p.to}/` : ruta === p.to || ruta.startsWith(`${p.to}/`);
      if (coincide && p.to.length > largo) {
        mejor = { seccion: s, pagina: p };
        largo = p.to.length;
      }
    }
  }
  return mejor;
}

/** Dónde entra cada rol al iniciar sesión: cada uno, directo a donde trabaja. */
export function destinoAlEntrar(rol) {
  if (rol === CAJERO) return rutaAdmin("/pedidos/nueva-venta");
  if (rol === VENTAS) return rutaAdmin("/pedidos");
  if (rol === ALMACEN) return rutaAdmin("/almacen");
  if (rol === SUPERADMIN || rol === ADMINISTRATIVO) return rutaAdmin();
  return rutaAdmin();
}
