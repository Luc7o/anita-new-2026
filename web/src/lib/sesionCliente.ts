import { pedir, recuperarSesion } from "./api";
import { leerLineas } from "./carritoInvitado";

// Datos de la sesión que comparten la cabecera y la barra inferior del celular: se piden una sola
// vez por página (un refresco del token y un /auth/perfil), por más componentes que los lean.

export type PerfilCorto = { nombre: string | null; es_invitado?: boolean };

/** Hay señal de una sesión (el token CSRF del refresh): a quien nunca ingresó no le cuesta
 *  ninguna petición. */
export function haySenalDeSesion() {
  if (/(?:^|; )csrf_refresh_token=/.test(document.cookie)) return true;
  try {
    return Boolean(localStorage.getItem("ans_csrf_refresh"));
  } catch {
    return false;
  }
}

let perfil: Promise<PerfilCorto | null> | null = null;

/** El perfil de quien ingresó, o null si no hay sesión. */
export function perfilActual() {
  perfil ??= (async () => {
    if (!haySenalDeSesion() || !(await recuperarSesion())) return null;
    return pedir<PerfilCorto>("/auth/perfil", { auth: true }).catch(() => null);
  })();
  return perfil;
}

/** Unidades en el carrito: las de la cuenta (si hay sesión) más las guardadas en el navegador
 *  que todavía no se fusionaron. */
export async function contarCarrito() {
  const locales = leerLineas().reduce((n, l) => n + l.cantidad, 0);
  if (!(await perfilActual())) return locales;
  const cuenta = await pedir<{ total_items: number }>("/carrito", { auth: true }).catch(() => null);
  return (cuenta?.total_items ?? 0) + locales;
}
