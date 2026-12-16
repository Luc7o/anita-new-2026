"use client";

import { usePathname } from "next/navigation";
import { IconoWhatsAppLogo } from "./Iconos";

const TEXTO = "¿Consultas? Escríbenos";

// Al pasar el cursor (o al llegar con el teclado) sale a su izquierda el letrero
// «¿Consultas? Escríbenos». En celular sube para no tapar la barra de abajo (la de atajos o,
// en la ficha de producto, la de «Agregar al carrito»). En el pago no aparece.
// Va por encima de la nieve del tema de Navidad (.nieve, z-index 45) para que ningún copo lo tape.
export function BotonWhatsAppFlotante({ href }: { href: string }) {
  const ruta = usePathname();
  if (ruta.startsWith("/checkout")) return null;
  const enProducto = ruta.startsWith("/producto/");

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${TEXTO} por WhatsApp`}
      className={`boton-whatsapp group fixed right-4 z-46 h-14 w-14 rounded-full sm:bottom-6 sm:right-6 ${
        enProducto ? "bottom-[calc(6rem+env(safe-area-inset-bottom))]" : "bottom-[calc(5rem+env(safe-area-inset-bottom))]"
      }`}
    >
      {/* El letrero no ocupa lugar ni recibe clics: solo el círculo es el botón. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-full top-1/2 mr-3 hidden -translate-y-1/2 translate-x-2 whitespace-nowrap rounded-full bg-[#0f6e57] px-4 py-2.5 text-sm font-bold text-white opacity-0 shadow-lg transition duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 sm:block"
      >
        {TEXTO}
      </span>
      <span className="grid h-full w-full place-items-center rounded-full bg-[#0f6e57] text-white shadow-lg transition group-hover:scale-105 group-hover:bg-[#0b5a47] group-active:scale-95">
        <IconoWhatsAppLogo size={30} />
      </span>
    </a>
  );
}
