"use client";

import { useRef, useState } from "react";
import { EVENTO_ABRIR_CARRITO, EVENTO_CARRITO, EVENTO_COLOR } from "@/lib/eventos";
import { URL_API } from "@/lib/sitio";
import { guardarLineas, leerLineas, mismaLinea } from "@/lib/carritoInvitado";
import { avisar } from "@/componentes/Avisos";
import { volarAlCarrito } from "@/lib/volarAlCarrito";

type Variante = { talla: string | null; color: string | null; colorHex: string | null; stock: number };

export function Comprar({ productoId, tallas, colores, variantes, sinStock }: {
  productoId: number;
  tallas: string[];
  colores: string[];
  variantes: Variante[];
  sinStock: boolean;
}) {
  const [talla, setTalla] = useState<string | null>(tallas.length === 1 ? tallas[0]! : null);
  const [color, setColor] = useState<string | null>(colores.length === 1 ? colores[0]! : null);
  const [cantidad, setCantidad] = useState(1);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const selectorTalla = useRef<HTMLFieldSetElement>(null);
  const selectorColor = useRef<HTMLFieldSetElement>(null);

  const faltaElegir = (tallas.length > 0 && !talla) || (colores.length > 0 && !color);
  const hayStock = (t: string | null, c: string | null) =>
    variantes.length === 0 ||
    variantes.some((v) => (t === null || v.talla === t) && (c === null || v.color === c) && v.stock > 0);
  // Tope del botón «+»: lo que hay de la talla y color elegidos (sin elegir aún, lo más que haya de alguna).
  const coinciden = variantes.filter((v) => (talla === null || v.talla === talla) && (color === null || v.color === color));
  const maximo = variantes.length === 0 ? 99 : Math.min(99, Math.max(0, ...coinciden.map((v) => v.stock)));
  const unidades = Math.max(1, Math.min(cantidad, maximo));

  async function agregar(irAlCheckout: boolean, boton?: HTMLElement) {
    setError("");
    if (faltaElegir) {
      const falta = tallas.length && !talla ? "talla" : "color";
      setError(falta === "talla" ? "Elige una talla" : "Elige un color");
      // En celular los botones están abajo y las tallas arriba: se lleva la vista a lo que falta.
      const destino = falta === "talla" ? selectorTalla.current : selectorColor.current;
      destino?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
      destino?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
      return;
    }
    setEnviando(true);
    // Carrito de invitado en el navegador; al tener sesión se fusiona con la cuenta.
    const cantidad = unidades;
    const lineas = leerLineas();
    const igual = lineas.find((l) => mismaLinea(l, { producto_id: productoId, talla, color }));
    const key = igual?.key ?? crypto.randomUUID();
    const candidatas = igual
      ? lineas.map((l) => (l === igual ? { ...l, cantidad: l.cantidad + cantidad } : l))
      : [...lineas, { key, producto_id: productoId, cantidad, talla, color }];
    try {
      // El servidor confirma stock y opciones antes de guardar nada.
      const r = await fetch(`${URL_API}/carrito/invitado/validar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: candidatas }),
      });
      const datos = await r.json();
      if (!r.ok) throw new Error(datos.error ?? "No se pudo agregar al carrito");
      const mia = (datos.items as { id: string; problema: string | null }[]).find((i) => i.id === key);
      if (mia?.problema) {
        throw new Error(igual ? `Ya tienes ${igual.cantidad} en tu carrito. ${mia.problema}` : mia.problema);
      }
      guardarLineas(candidatas);
      if (irAlCheckout) {
        dispatchEvent(new Event(EVENTO_CARRITO));
        window.location.href = "/checkout";
        return;
      }
      // «Agregar al carrito»: la foto vuela hasta el carrito y, al llegar, sube el número del
      // botón; luego avisa y abre el panel lateral con el carrito.
      if (boton) await volarAlCarrito(boton);
      dispatchEvent(new Event(EVENTO_CARRITO));
      const detalle = [talla && `Talla ${talla}`, color, cantidad > 1 && `${cantidad} unidades`].filter(Boolean).join(" · ");
      avisar("success", detalle || "Ya está en tu carrito.", { titulo: "Agregado a tu carrito" });
      dispatchEvent(new Event(EVENTO_ABRIR_CARRITO));
      setEnviando(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo agregar al carrito");
      setEnviando(false);
    }
  }

  if (sinStock) {
    return <p className="rounded-xl bg-plum/5 px-4 py-3 text-center font-bold text-plum-soft">Agotado por ahora</p>;
  }

  return (
    <div className="flex flex-col gap-5">
      {tallas.length > 0 && (
        <fieldset ref={selectorTalla} aria-invalid={error === "Elige una talla" || undefined}>
          <legend className="mb-2 text-sm font-semibold">Talla{error === "Elige una talla" && <span className="ml-2 font-bold text-peligro">· Elige una</span>}</legend>
          <div className="flex flex-wrap gap-2">
            {tallas.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={talla === t}
                disabled={!hayStock(t, color)}
                onClick={() => setTalla(t)}
                className={`min-h-11 min-w-11 rounded-xl border px-3 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:line-through disabled:opacity-40 ${
                  talla === t ? "border-plum bg-plum text-ivory" : "border-plum/20 hover:border-plum"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {colores.length > 0 && (
        <fieldset ref={selectorColor} aria-invalid={error === "Elige un color" || undefined}>
          <legend className="mb-2 text-sm font-semibold">Color{color ? `: ${color}` : ""}{error === "Elige un color" && <span className="ml-2 font-bold text-peligro">· Elige uno</span>}</legend>
          <div className="flex flex-wrap gap-2">
            {colores.map((c) => {
              const agotado = !hayStock(talla, c);
              return (
              <button
                key={c}
                type="button"
                aria-label={agotado ? `${c} (agotado)` : c}
                title={agotado ? `${c}: agotado` : c}
                aria-pressed={color === c}
                disabled={agotado}
                onClick={() => {
                  setColor(c);
                  // La galería salta a la foto de este color.
                  dispatchEvent(new CustomEvent(EVENTO_COLOR, { detail: c }));
                }}
                className={`relative h-11 w-11 overflow-hidden rounded-full border-2 disabled:cursor-not-allowed disabled:opacity-50 ${
                  color === c ? "border-plum ring-2 ring-plum ring-offset-2 ring-offset-ivory" : "border-plum/15"
                }`}
                style={{ backgroundColor: variantes.find((v) => v.color === c)?.colorHex ?? "#ccc" }}
              >
                {/* Sin stock: el color se ve tachado con una línea en diagonal. */}
                {agotado && (
                  <span aria-hidden="true" className="absolute left-1/2 top-1/2 h-[2px] w-[140%] -translate-x-1/2 -translate-y-1/2 -rotate-45 bg-plum ring-1 ring-ivory" />
                )}
              </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <div role="group" aria-label="Cantidad" className="flex items-center gap-3">
        <span className="text-sm font-semibold">Cantidad</span>
        <button type="button" aria-label="Restar una unidad" disabled={unidades <= 1} onClick={() => setCantidad(Math.max(1, unidades - 1))} className="h-11 w-11 rounded-xl border border-plum/20 text-lg disabled:cursor-not-allowed disabled:opacity-40">
          −
        </button>
        <span className="w-6 text-center font-bold tabular-nums">{unidades}</span>
        <button type="button" aria-label="Sumar una unidad" disabled={unidades >= maximo} onClick={() => setCantidad(Math.min(maximo, unidades + 1))} className="h-11 w-11 rounded-xl border border-plum/20 text-lg disabled:cursor-not-allowed disabled:opacity-40">
          +
        </button>
        {variantes.length > 0 && !faltaElegir && unidades >= maximo && maximo > 0 && (
          <span className="text-sm text-plum-soft">{maximo === 1 ? "Queda 1" : `Quedan ${maximo}`}</span>
        )}
      </div>

      {/* En celular los dos botones quedan fijos abajo, donde llega el pulgar. */}
      <div className="barra-compra fixed inset-x-0 bottom-0 z-40 flex flex-row-reverse gap-2 border-t border-plum/10 bg-ivory/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md sm:static sm:z-auto sm:flex-row sm:gap-3 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        <button type="button" onClick={(e) => agregar(false, e.currentTarget)} disabled={enviando} className="btn-primary min-h-13 flex-[1.4] whitespace-nowrap px-3! text-[0.8rem]! tracking-[0.06em]! active:scale-[0.98] sm:flex-1 sm:px-[1.375rem]! sm:text-base!">
          {enviando ? "Agregando…" : "Agregar al carrito"}
        </button>
        <button
          type="button"
          onClick={() => agregar(true)}
          disabled={enviando}
          className="min-h-13 flex-1 rounded-xl border-2 border-plum font-bold transition-colors hover:bg-plum hover:text-ivory active:scale-[0.98] disabled:opacity-50"
        >
          Comprar ahora
        </button>
      </div>
      <p role="alert" className="min-h-5 text-sm font-semibold text-peligro">
        {error}
      </p>
    </div>
  );
}
