"use client";

// Al agregar un producto, una miniatura de su foto «vuela» en arco desde el botón que se tocó
// hasta el carrito que se ve en pantalla (el botón de la cabecera o la pestaña de la barra
// inferior, marcados con data-carrito-destino). Al llegar, el carrito da un pequeño salto.
// Sin carrito a la vista o con «reducir movimiento» activado, no hay animación.

const DURACION_MS = 650;

function visible(el: Element) {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight;
}

/** La foto principal del producto que se ve en pantalla (la más grande), si hay alguna. */
function fotoVisible() {
  let mejor: HTMLImageElement | null = null;
  let area = 0;
  for (const img of document.querySelectorAll<HTMLImageElement>("main img")) {
    if (!img.currentSrc || !visible(img)) continue;
    const r = img.getBoundingClientRect();
    if (r.width * r.height > area) {
      area = r.width * r.height;
      mejor = img;
    }
  }
  return mejor;
}

/** Hace volar la foto desde `origen` hasta el carrito. La promesa se cumple al llegar. */
export function volarAlCarrito(origen: HTMLElement): Promise<void> {
  const destino = [...document.querySelectorAll<HTMLElement>("[data-carrito-destino]")].find(visible);
  if (!destino || matchMedia("(prefers-reduced-motion: reduce)").matches || !("animate" in Element.prototype)) {
    return Promise.resolve();
  }

  const desde = origen.getBoundingClientRect();
  const hasta = destino.getBoundingClientRect();
  const lado = 56;
  const x0 = desde.left + desde.width / 2 - lado / 2;
  const y0 = desde.top + desde.height / 2 - lado / 2;
  const dx = hasta.left + hasta.width / 2 - lado / 2 - x0;
  const dy = hasta.top + hasta.height / 2 - lado / 2 - y0;

  // Dos capas: la de afuera avanza en horizontal a ritmo parejo y la de adentro en vertical
  // acelerando; juntas dibujan un arco. La de adentro además se achica al acercarse.
  const capaX = document.createElement("div");
  capaX.setAttribute("aria-hidden", "true");
  capaX.style.cssText = `position:fixed;left:${x0}px;top:${y0}px;width:${lado}px;height:${lado}px;z-index:2147483647;pointer-events:none;`;
  const capaY = document.createElement("div");
  capaY.className = "vuelo-carrito";
  const foto = fotoVisible();
  if (foto) capaY.style.backgroundImage = `url("${foto.currentSrc.replace(/"/g, '\\"')}")`;
  capaX.append(capaY);
  document.body.append(capaX);

  const tiempo = { duration: DURACION_MS, fill: "forwards" as const };
  capaX.animate([{ transform: "translateX(0)" }, { transform: `translateX(${dx}px)` }], { ...tiempo, easing: "cubic-bezier(0.3, 0, 0.6, 1)" });
  const vuelo = capaY.animate(
    [
      { transform: "translateY(0) scale(1)", opacity: 1 },
      { transform: `translateY(${Math.min(-60, dy * 0.15)}px) scale(0.9)`, opacity: 1, offset: 0.25 },
      { transform: `translateY(${dy}px) scale(0.3)`, opacity: 0.85 },
    ],
    { ...tiempo, easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" },
  );

  return vuelo.finished
    .catch(() => undefined)
    .then(() => {
      capaX.remove();
      destino.animate(
        [{ transform: "scale(1)" }, { transform: "scale(1.15)" }, { transform: "scale(0.95)" }, { transform: "scale(1)" }],
        { duration: 380, easing: "ease-out" },
      );
    });
}
