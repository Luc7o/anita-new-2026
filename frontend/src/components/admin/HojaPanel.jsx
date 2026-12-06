import React from "react";
import { Dialog } from "@base-ui/react/dialog";
import { IconClose } from "../Icons.jsx";

// Hoja que sube desde abajo en el celular (filtros, menú): fondo oscuro, asa arriba, título y
// cerrar; el contenido se desplaza si no entra. Base UI se encarga del foco y de Escape.
export default function HojaPanel({ abierta, onCambiar, titulo, children, pie }) {
  return (
    <Dialog.Root open={abierta} onOpenChange={onCambiar}>
      <Dialog.Portal>
        <Dialog.Backdrop className="hoja-panel-fondo fixed inset-0 z-50 bg-black/45" />
        <Dialog.Popup className="hoja-panel admin-ui fixed inset-x-0 bottom-0 z-50 flex max-h-[88dvh] flex-col rounded-t-3xl bg-[var(--admin-surface)] text-plum shadow-[0_-20px_40px_-20px_rgb(0_0_0/0.5)] outline-none">
          <div className="flex justify-center pb-1 pt-3" aria-hidden="true">
            <span className="h-1.5 w-12 rounded-full bg-plum/20" />
          </div>
          <div className="flex items-center justify-between gap-3 px-5 pb-2">
            <Dialog.Title className="text-xl font-bold text-plum">{titulo}</Dialog.Title>
            <Dialog.Close aria-label="Cerrar" className="-mr-2 grid h-11 w-11 place-items-center rounded-full text-plum-soft active:bg-plum/10">
              <IconClose size={16} />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">{children}</div>
          {pie && <div className="shrink-0 border-t border-plum/10 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">{pie}</div>}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
