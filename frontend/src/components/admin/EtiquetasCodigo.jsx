import React, { useState } from "react";
import Dialog from "../Dialog.jsx";
import { IconClose } from "../Icons.jsx";
import { soles } from "../../formato.js";
import { svgCodigo } from "../../utils/codigoBarras.js";

// Imprimir las etiquetas con código de barras: cuántas de cada talla y color, en hoja A4
// (para recortar) o en etiquetadora de 50 × 25 mm (una por etiqueta).

const FORMATOS = {
  a4: { nombre: "Hoja A4", pagina: "A4", css: ".hoja{display:grid;grid-template-columns:repeat(4,48mm);gap:2mm;padding:8mm}.et{height:30mm;border:0.2mm dashed #bbb}" },
  rollo: { nombre: "Etiquetadora 50 × 25 mm", pagina: "50mm 25mm", css: ".et{width:50mm;height:25mm;break-after:page}" },
};

const escapar = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function imprimir(lista, formato) {
  const f = FORMATOS[formato];
  const etiquetas = lista.flatMap((e) => Array.from({ length: e.cantidad }, () => `
    <div class="et">
      <div class="nom">${escapar(e.nombre)}</div>
      <div class="det">${escapar([e.detalle, e.precio > 0 ? soles(e.precio) : ""].filter(Boolean).join(" · "))}</div>
      ${svgCodigo(e.codigo)}
    </div>`)).join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Etiquetas</title><style>
    @page{size:${f.pagina};margin:0}*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif;color:#000}
    .et{padding:1.5mm 2.5mm;overflow:hidden;display:flex;flex-direction:column}
    .nom{font-size:8pt;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .det{font-size:7pt;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .et svg{flex:1;min-height:0;width:100%;margin-top:0.5mm}
    ${f.css}</style></head><body><div class="hoja">${etiquetas}</div></body></html>`;

  // Se imprime desde un marco oculto: no abre otra ventana y no lo frena el bloqueo de ventanas.
  const marco = document.createElement("iframe");
  marco.setAttribute("aria-hidden", "true");
  marco.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
  document.body.appendChild(marco);
  marco.contentDocument.open();
  marco.contentDocument.write(html);
  marco.contentDocument.close();
  setTimeout(() => {
    marco.contentWindow.focus();
    marco.contentWindow.print();
    setTimeout(() => marco.remove(), 1000);
  }, 100);
}

// etiquetas: [{ codigo, nombre, detalle, precio, cantidad }]
export default function EtiquetasCodigo({ etiquetas, onClose }) {
  const [cantidades, setCantidades] = useState(() => Object.fromEntries(etiquetas.map((e) => [e.codigo, String(Math.max(e.cantidad || 0, 0))])));
  const [formato, setFormato] = useState(() => localStorage.getItem("etiquetas-formato") || "a4");
  const lista = etiquetas.map((e) => ({ ...e, cantidad: Math.min(Number(cantidades[e.codigo]) || 0, 500) })).filter((e) => e.cantidad > 0);
  const total = lista.reduce((n, e) => n + e.cantidad, 0);

  return (
    <Dialog labelledBy="titulo-etiquetas" onClose={onClose} className="glass-strong max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="titulo-etiquetas" className="text-lg font-bold text-plum">Imprimir códigos de barras</h2>
          <p className="mt-0.5 text-sm text-plum-soft">Cuántas etiquetas de cada uno. Se escanean en Nueva venta.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-plum-soft hover:text-plum"><IconClose size={14} /></button>
      </div>

      <ul className="mt-4 divide-y divide-plum/10">
        {etiquetas.map((e) => (
          <li key={e.codigo} className="flex items-center gap-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-plum">{e.detalle || e.nombre}</p>
              <p className="font-mono text-xs text-plum-soft">{e.codigo}</p>
            </div>
            <input
              type="text"
              inputMode="numeric"
              maxLength={3}
              aria-label={`Etiquetas de ${e.detalle || e.nombre}`}
              value={cantidades[e.codigo]}
              onChange={(ev) => { const v = ev.target.value.replace(/\D/g, ""); setCantidades((c) => ({ ...c, [e.codigo]: v })); }}
              className="h-10 w-16 rounded-[10px] border border-plum/20 bg-[var(--admin-surface)] text-center font-bold tabular-nums text-plum focus:border-plum focus:outline-hidden"
            />
          </li>
        ))}
      </ul>

      <div role="group" aria-label="Dónde se imprime" className="mt-4 flex flex-wrap gap-2">
        {Object.entries(FORMATOS).map(([clave, f]) => (
          <button key={clave} type="button" aria-pressed={formato === clave} onClick={() => { setFormato(clave); localStorage.setItem("etiquetas-formato", clave); }} className={`min-h-9 rounded-full border px-4 text-sm font-semibold transition-colors ${formato === clave ? "border-plum bg-plum text-ivory" : "border-plum/15 text-plum hover:border-plum"}`}>{f.nombre}</button>
        ))}
      </div>

      <button type="button" disabled={!total} onClick={() => imprimir(lista, formato)} className="mt-5 w-full rounded-full bg-plum py-3 font-semibold text-ivory transition-colors hover:bg-plum/85 disabled:opacity-50">
        {total ? `Imprimir ${total} ${total === 1 ? "etiqueta" : "etiquetas"}` : "Elige cuántas imprimir"}
      </button>
    </Dialog>
  );
}
