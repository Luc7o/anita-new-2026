import React, { useState } from "react";
import { IconClose } from "../Icons.jsx";

// Lista de palabras cortas (tallas, colores) como etiquetas: se escriben y se agregan con Enter o
// coma, se pegan varias de una vez («35, 36, 37») y se quitan con la X o con Retroceso. Debajo,
// sugerencias para agregar con un toque.
//   valores: ["36", "37"]    alAgregar(["38"])    alQuitar("36")
//   sugerencias: [{ nombre: "Calzado", valores: ["35", "36", …] }]
export default function EtiquetasInput({ id, titulo, ejemplo, valores, alAgregar, alQuitar, sugerencias = [], maximo = 30 }) {
  const [texto, setTexto] = useState("");
  const existe = (v, lista = valores) => lista.some((x) => x.toLowerCase() === v.toLowerCase());

  const agregar = (crudo) => {
    const nuevos = [];
    crudo.split(/[,;\n]/).map((t) => t.trim().slice(0, 30)).filter(Boolean).forEach((v) => {
      if (!existe(v) && !existe(v, nuevos) && valores.length + nuevos.length < maximo) nuevos.push(v);
    });
    if (nuevos.length) alAgregar(nuevos);
    setTexto("");
  };

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-plum">{titulo} <span className="font-normal text-plum-soft">(opcional)</span></label>
      <div className="mt-1.5 flex min-h-11 flex-wrap items-center gap-1.5 rounded-[10px] border border-plum/20 bg-[var(--admin-surface)] p-1.5 focus-within:border-plum">
        {valores.map((v) => (
          <span key={v} className="inline-flex h-8 items-center rounded-full bg-plum/[0.07] pl-3 text-sm font-semibold text-plum">
            {v}
            <button type="button" onClick={() => alQuitar(v)} aria-label={`Quitar ${v}`} className="grid h-8 w-8 place-items-center rounded-full text-plum-soft hover:text-peligro"><IconClose size={11} /></button>
          </span>
        ))}
        <input
          id={id}
          value={texto}
          autoComplete="off"
          enterKeyHint="done"
          placeholder={valores.length ? "" : ejemplo}
          onChange={(e) => (/[,;\n]/.test(e.target.value) ? agregar(e.target.value) : setTexto(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault(); // Enter agrega la etiqueta; no guarda el formulario
              agregar(texto);
            } else if (e.key === "Backspace" && !texto && valores.length) {
              alQuitar(valores[valores.length - 1]);
            }
          }}
          onBlur={() => texto.trim() && agregar(texto)}
          className="h-8 min-w-24 flex-1 bg-transparent px-2 text-sm text-plum !shadow-none placeholder:text-plum-soft focus:outline-hidden"
        />
      </div>
      {sugerencias.map((g) => {
        const faltan = g.valores.filter((v) => !existe(v));
        if (!faltan.length) return null;
        return (
          <div key={g.nombre} className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="w-16 text-xs text-plum-soft">{g.nombre}</span>
            {faltan.map((v) => (
              <button key={v} type="button" onClick={() => alAgregar([v])} className="min-h-8 rounded-full border border-plum/15 px-3 text-xs font-semibold text-plum transition-colors hover:border-plum">{v}</button>
            ))}
          </div>
        );
      })}
    </div>
  );
}
