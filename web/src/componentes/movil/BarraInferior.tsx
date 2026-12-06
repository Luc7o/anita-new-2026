"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { EVENTO_ABRIR_CARRITO, EVENTO_CARRITO } from "@/lib/eventos";
import { contarCarrito, perfilActual } from "@/lib/sesionCliente";
import { IconoBolsa, IconoBuscar, IconoCorazon, IconoInicio, IconoUsuario } from "../Iconos";
import { HojaBuscar, type CategoriaMenu } from "./HojaBuscar";
import { useHoja } from "./HojaMovil";

// Barra inferior del celular (y de la app de la Play Store): las cinco cosas que más se tocan,
// donde llega el pulgar. Reemplaza en celular a la lupa, la cuenta y el carrito de la cabecera.
// No aparece en la ficha de producto (ahí la barra de abajo es «Agregar al carrito») ni en el
// pago, y se esconde mientras el teclado está abierto para no quedar flotando sobre él.

function usarConteoCarrito() {
  const [n, setN] = useState(0);
  useEffect(() => {
    let vigente = true;
    const contar = () => contarCarrito().then((c) => vigente && setN(c));
    const alCambiar = (e: Event) => {
      const total = (e as CustomEvent<number | undefined>).detail;
      if (typeof total === "number") setN(total);
      else contar();
    };
    contar();
    addEventListener(EVENTO_CARRITO, alCambiar);
    addEventListener("storage", contar); // otra pestaña cambió el carrito
    return () => {
      vigente = false;
      removeEventListener(EVENTO_CARRITO, alCambiar);
      removeEventListener("storage", contar);
    };
  }, []);
  return n;
}

function usarTecladoAbierto() {
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    const escribe = (el: EventTarget | null) =>
      el instanceof HTMLElement && (el.matches("input:not([type=checkbox],[type=radio],[type=range]), textarea, select") || el.isContentEditable);
    const entra = (e: FocusEvent) => setAbierto(escribe(e.target));
    const sale = () => setTimeout(() => setAbierto(escribe(document.activeElement)), 0);
    document.addEventListener("focusin", entra);
    document.addEventListener("focusout", sale);
    return () => {
      document.removeEventListener("focusin", entra);
      document.removeEventListener("focusout", sale);
    };
  }, []);
  return abierto;
}

export function BarraInferior({ categorias }: { categorias: CategoriaMenu[] }) {
  const ruta = usePathname();
  const unidades = usarConteoCarrito();
  const teclado = usarTecladoAbierto();
  const buscador = useHoja();
  const [conSesion, setConSesion] = useState(false);

  useEffect(() => {
    perfilActual().then((p) => setConSesion(Boolean(p)));
  }, []);

  const oculta = ruta.startsWith("/producto/") || ruta.startsWith("/checkout");
  if (oculta) return null;

  const enCuenta = ruta === "/perfil" || (ruta.startsWith("/perfil/") && !ruta.startsWith("/perfil/favoritos"));
  const pestanas = [
    { clave: "inicio", texto: "Inicio", activo: ruta === "/" },
    { clave: "buscar", texto: "Buscar", activo: buscador.montada || ruta === "/tienda" },
    { clave: "favoritos", texto: "Favoritos", activo: ruta.startsWith("/perfil/favoritos") },
    { clave: "carrito", texto: "Carrito", activo: ruta === "/carrito" },
    { clave: "cuenta", texto: conSesion ? "Cuenta" : "Ingresar", activo: enCuenta || ruta === "/ingresar" },
  ] as const;

  const icono = (clave: (typeof pestanas)[number]["clave"], activo: boolean) => {
    const p = { size: 23, strokeWidth: activo ? 2.2 : 1.8 };
    switch (clave) {
      case "inicio": return <IconoInicio {...p} />;
      case "buscar": return <IconoBuscar {...p} />;
      case "favoritos": return <IconoCorazon {...p} relleno={activo} />;
      case "carrito": return <IconoBolsa {...p} />;
      case "cuenta": return <IconoUsuario {...p} />;
    }
  };

  const contenido = (clave: (typeof pestanas)[number]["clave"], texto: string, activo: boolean) => (
    <>
      <span className={`barra-inferior-icono relative grid h-8 w-14 place-items-center rounded-full ${activo ? "bg-lilac text-plum" : "text-plum-soft"}`}>
        {icono(clave, activo)}
        {clave === "carrito" && unidades > 0 && (
          <span className="absolute -top-1 right-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-berry px-1 text-[11px] font-bold leading-none text-white tabular-nums ring-2 ring-ivory">
            {unidades > 99 ? "99+" : unidades}
          </span>
        )}
      </span>
      <span className={`text-[11px] leading-none ${activo ? "font-bold text-plum" : "font-semibold text-plum-soft"}`}>{texto}</span>
    </>
  );

  const clase = "barra-inferior-pestana flex min-h-14 flex-1 flex-col items-center justify-center gap-1 pt-1.5 pb-1";

  return (
    <>
      {/* Espacio para que el final de la página (el pie) no quede debajo de la barra. */}
      <div aria-hidden="true" className="h-[calc(4rem+env(safe-area-inset-bottom))] sm:hidden" />
      <nav
        aria-label="Atajos"
        data-teclado={teclado || undefined}
        className="barra-inferior fixed inset-x-0 bottom-0 z-40 border-t border-plum/10 bg-ivory/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
      >
        <ul className="flex px-1">
          {pestanas.map(({ clave, texto, activo }) => (
            <li key={clave} className="flex flex-1">
              {clave === "inicio" ? (
                <Link href="/" aria-current={activo ? "page" : undefined} className={clase}>{contenido(clave, texto, activo)}</Link>
              ) : clave === "buscar" ? (
                <button type="button" onClick={buscador.abrir} aria-haspopup="dialog" aria-expanded={buscador.montada} className={clase}>
                  {contenido(clave, texto, activo)}
                </button>
              ) : clave === "carrito" ? (
                <a
                  href="/carrito"
                  aria-label={unidades ? `Carrito, ${unidades} ${unidades === 1 ? "producto" : "productos"}` : "Carrito"}
                  aria-haspopup="dialog"
                  aria-current={activo ? "page" : undefined}
                  onClick={(e) => {
                    if (ruta === "/carrito") return;
                    e.preventDefault();
                    dispatchEvent(new Event(EVENTO_ABRIR_CARRITO));
                  }}
                  className={clase}
                >
                  {contenido(clave, texto, activo)}
                </a>
              ) : (
                // Cuenta y favoritos recargan la página: así arrancan con la sesión recién recuperada.
                <a
                  href={clave === "favoritos" ? "/perfil/favoritos" : conSesion ? "/perfil" : "/ingresar"}
                  aria-current={activo ? "page" : undefined}
                  className={clase}
                >
                  {contenido(clave, texto, activo)}
                </a>
              )}
            </li>
          ))}
        </ul>
      </nav>
      {buscador.montada && (
        <HojaBuscar categorias={categorias} cerrando={buscador.cerrando} pedirCierre={buscador.cerrar} alTerminar={buscador.terminar} />
      )}
    </>
  );
}
