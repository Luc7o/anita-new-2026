import React from "react";
import { fechaServidor } from "../../formato.js";
import { IconCheck } from "../Icons.jsx";

const cuando = (iso) =>
  iso && fechaServidor(iso).toLocaleString("es-PE", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

// Avance del pedido con la fecha de cada paso. En celular va en vertical.
export default function LineaAvancePedido({ pedido }) {
  const pasos = [
    ["pendiente", "Recibido"],
    ["confirmado", "Confirmado"],
    ["preparando", "En preparación"],
    pedido.tipo_entrega === "recojo" ? ["listo_recojo", "Listo para recoger"] : ["enviado", "Enviado"],
    ["entregado", "Entregado"],
  ];
  const actual = pasos.findIndex(([clave]) => clave === pedido.estado);
  const registro = (clave) => pedido.historial?.findLast((h) => h.estado === clave);

  return (
    <ol className="grid gap-4 sm:grid-cols-5 sm:gap-0" aria-label="Avance del pedido">
      {pasos.map(([clave, etiqueta], i) => {
        const hecho = i <= actual;
        const r = registro(clave);
        const fecha = clave === "pendiente" ? pedido.fecha_creacion : r?.fecha || (clave === "entregado" && pedido.fecha_entregado);
        return (
          <li key={clave} aria-current={i === actual ? "step" : undefined} className="relative flex gap-3 sm:block sm:pr-3">
            {i < pasos.length - 1 && (
              <span aria-hidden="true" className={`absolute left-[11px] top-6 h-[calc(100%-8px)] w-0.5 sm:left-6 sm:top-[11px] sm:h-0.5 sm:w-[calc(100%-24px)] ${i < actual ? "bg-berry" : "bg-plum/15"}`} />
            )}
            <span aria-hidden="true" className={`relative grid h-6 w-6 shrink-0 place-items-center rounded-full ${hecho ? "bg-berry text-[#fff]" : "border-2 border-plum/20 bg-[var(--admin-surface)]"}`}>
              {hecho && <IconCheck size={13} />}
            </span>
            <div className="sm:mt-2">
              <p className={`text-sm ${i === actual ? "font-bold text-plum" : hecho ? "font-semibold text-plum" : "text-plum-soft"}`}>{etiqueta}</p>
              {hecho && fecha && <p className="text-xs text-plum-soft">{cuando(fecha)}{r?.por && <span className="block">por {r.por}</span>}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
