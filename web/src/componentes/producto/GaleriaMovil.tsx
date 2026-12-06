"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { avisar } from "@/componentes/Avisos";
import { Foto } from "@/componentes/Foto";
import { IconoAtras } from "@/componentes/Iconos";
import { EVENTO_COLOR } from "@/lib/eventos";
import { VisorFotos } from "./VisorFotos";

// Galería de la ficha en celular y tablet: las fotos a todo el ancho, se pasan deslizando el dedo
// (siguen al dedo, como en las apps), con puntos que dicen en cuál vas. Tocar una foto la abre a
// pantalla completa para acercarla. Arriba, «Atrás» y «Compartir» al alcance del pulgar.
// En computadora se usa GaleriaProducto (fundido con miniaturas y zoom con el mouse).

type FotoGaleria = { id: number; url: string; color: string | null };

function Puntos({ total, indice }: { total: number; indice: number }) {
  // Con muchas fotos, solo se dibujan las cercanas a la actual (máximo 7 puntos).
  const max = 7;
  const desde = Math.max(0, Math.min(indice - Math.floor(max / 2), total - max));
  const visibles = Array.from({ length: Math.min(total, max) }, (_, k) => desde + k);
  return (
    <div aria-hidden="true" className="flex items-center gap-1.5 rounded-full bg-black/30 px-2.5 py-1.5 backdrop-blur-sm">
      {visibles.map((i) => (
        <span
          key={i}
          className={`h-1.5 rounded-full bg-white transition-all duration-300 ${i === indice ? "w-4 opacity-100" : "w-1.5 opacity-55"} ${
            (i === visibles[0] && desde > 0) || (i === visibles.at(-1) && desde + max < total) ? "scale-75" : ""
          }`}
        />
      ))}
    </div>
  );
}

export function GaleriaMovil({ fotos, nombre }: { fotos: FotoGaleria[]; nombre: string }) {
  const router = useRouter();
  const tira = useRef<HTMLDivElement>(null);
  const [indice, setIndice] = useState(0);
  const [visor, setVisor] = useState<"cerrado" | "abierto" | "cerrando">("cerrado");
  const total = fotos.length;

  const irA = useCallback((i: number, suave = true) => {
    const el = tira.current;
    if (!el) return;
    const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: i * el.clientWidth, behavior: suave && !quieto ? "smooth" : "auto" });
  }, []);

  // Color elegido en «Comprar» -> su primera foto.
  useEffect(() => {
    const alElegir = (e: Event) => {
      const color = (e as CustomEvent<string | null>).detail?.toLowerCase();
      const i = fotos.findIndex((f) => f.color?.toLowerCase() === color);
      if (i >= 0) irA(i);
    };
    addEventListener(EVENTO_COLOR, alElegir);
    return () => removeEventListener(EVENTO_COLOR, alElegir);
  }, [fotos, irA]);

  const alDesplazar = () => {
    const el = tira.current;
    if (!el) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== indice && i >= 0 && i < total) setIndice(i);
  };

  const volver = () => {
    // Desde la app o un enlace directo no hay a dónde volver: se va a la tienda.
    if (history.length > 1 && document.referrer.startsWith(location.origin)) router.back();
    else router.push("/tienda");
  };

  const compartir = async () => {
    const datos = { title: nombre, url: location.href };
    try {
      if (navigator.share) await navigator.share(datos);
      else {
        await navigator.clipboard.writeText(location.href);
        avisar("success", "Pégalo en WhatsApp o donde quieras.", { titulo: "Enlace copiado" });
      }
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") avisar("error", "No se pudo compartir. Copia el enlace desde el navegador.");
    }
  };

  const cerrarVisor = useCallback(() => setVisor((v) => (v === "abierto" ? "cerrando" : v)), []);
  const terminarVisor = useCallback(() => setVisor("cerrado"), []);
  const seguirVisor = useCallback((i: number) => irA(i, false), [irA]);

  if (total === 0) return null;

  const botonFlotante = "grid h-11 w-11 place-items-center rounded-full bg-ivory/85 text-plum shadow-[0_4px_14px_-6px_rgb(28_26_29/0.45)] backdrop-blur-md transition-transform active:scale-90";

  return (
    <div className="relative -mx-4 -mt-6 sm:mx-0 sm:mt-0">
      <section aria-roledescription="carrusel" aria-label={`Fotos de ${nombre}`} className="relative">
        <div
          ref={tira}
          onScroll={alDesplazar}
          className="flex aspect-4/5 snap-x snap-mandatory overflow-x-auto overscroll-x-contain bg-[#ecebee] [scrollbar-width:none] sm:rounded-md [&::-webkit-scrollbar]:hidden"
        >
          {fotos.map((f, i) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setVisor("abierto")}
              aria-label={`Ver foto ${i + 1} de ${total} a pantalla completa`}
              aria-hidden={i !== indice || undefined}
              tabIndex={i === indice ? 0 : -1}
              className="relative h-full w-full shrink-0 snap-center snap-always"
            >
              <Foto url={f.url || null} alt={i === 0 ? nombre : `${nombre}, foto ${i + 1}`} prioridad={i === 0} sizes="100vw" />
            </button>
          ))}
        </div>
        {total > 1 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
            <Puntos total={total} indice={indice} />
          </div>
        )}
        <p className="sr-only" aria-live="polite">Foto {indice + 1} de {total}</p>
      </section>

      <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-between p-3">
        <button type="button" onClick={volver} aria-label="Volver" className={`pointer-events-auto ${botonFlotante}`}>
          <IconoAtras size={20} />
        </button>
        <button type="button" onClick={compartir} aria-label="Compartir producto" className={`pointer-events-auto ${botonFlotante}`}>
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3v12" />
            <path d="m7.5 7.5 4.5-4.5 4.5 4.5" />
            <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
          </svg>
        </button>
      </div>

      {visor !== "cerrado" && (
        <VisorFotos
          fotos={fotos}
          nombre={nombre}
          inicial={indice}
          cerrando={visor === "cerrando"}
          pedirCierre={cerrarVisor}
          alTerminar={terminarVisor}
          alCambiar={seguirVisor}
        />
      )}
    </div>
  );
}
