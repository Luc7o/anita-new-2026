"use client";

import { useEffect, useState } from "react";
import { EVENTO_CARRITO } from "./eventos";
import { contarCarrito } from "./sesionCliente";

/** Unidades en el carrito, al día: se recuentan cuando alguien avisa con EVENTO_CARRITO
 *  (o con el total ya calculado en detail) y cuando otra pestaña cambia el carrito. */
export function usarConteoCarrito() {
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
