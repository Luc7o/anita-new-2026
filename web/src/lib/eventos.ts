// Eventos del navegador entre componentes que no comparten estado.

/** «Comprar» avisa qué color se eligió (detail: nombre del color) y la galería salta a su foto. */
export const EVENTO_COLOR = "anita:color-elegido";

/** Pide abrir el panel lateral del carrito (lo escucha el botón Carrito de la cabecera). */
export const EVENTO_ABRIR_CARRITO = "anita:abrir-carrito";

/** El carrito cambió. detail: total de unidades si ya se sabe (lo manda ProveedorCompra al leerlo
 *  del servidor); sin detail, la barra inferior vuelve a contar. */
export const EVENTO_CARRITO = "anita:carrito";
