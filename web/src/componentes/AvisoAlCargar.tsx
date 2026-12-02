"use client";

import { AvisosPendientes, HostAvisos } from "@/componentes/Avisos";

// La pila de avisos de toda la tienda (se monta una vez, en el layout raíz) y el aviso que
// dejó otra página antes de una recarga completa (p. ej. «Iniciaste sesión», «Cerraste sesión»).
export function AvisoAlCargar() {
  return (
    <>
      <HostAvisos />
      <AvisosPendientes clave="ans_aviso_siguiente" />
    </>
  );
}
