// Fuegos artificiales de Año Nuevo (los lanza el Relojito a medianoche). Cada estallido es un
// puñado de chispas que salen en círculo desde un punto, caen un poco y se apagan; todo con la
// Web Animations API sobre una capa fija que no recibe clics y se borra al terminar. No hace
// nada para quien pidió «reducir movimiento».

const COLORES = ["#e2b84f", "#f3ead7", "#ff7bd5", "#a53694", "#ffd76a"];

function estallido(capa: HTMLElement, x: number, y: number) {
  const color = COLORES[Math.floor(Math.random() * COLORES.length)];
  const chispas = 26;
  const radio = 70 + Math.random() * 60;
  for (let i = 0; i < chispas; i++) {
    const angulo = (i / chispas) * Math.PI * 2 + Math.random() * 0.2;
    const dx = Math.cos(angulo) * radio;
    const dy = Math.sin(angulo) * radio;
    const chispa = document.createElement("span");
    chispa.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:5px;height:5px;margin:-2.5px;border-radius:50%;background:${i % 4 === 0 ? "#fff" : color};box-shadow:0 0 6px ${color}`;
    capa.appendChild(chispa);
    chispa.animate(
      [
        { transform: "translate(0,0) scale(1)", opacity: 1 },
        { transform: `translate(${dx}px,${dy}px) scale(0.9)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dx * 1.1}px,${dy * 1.1 + 40}px) scale(0.3)`, opacity: 0 },
      ],
      { duration: 1300 + Math.random() * 400, easing: "cubic-bezier(.2,.7,.3,1)", fill: "forwards" },
    );
  }
}

/** Lanza unos segundos de fuegos artificiales sobre toda la pantalla. */
export function fuegosArtificiales(segundos = 4) {
  if (typeof document === "undefined") return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const capa = document.createElement("div");
  capa.setAttribute("aria-hidden", "true");
  capa.style.cssText = "position:fixed;inset:0;z-index:45;pointer-events:none;overflow:hidden";
  document.body.appendChild(capa);

  const total = Math.round(segundos * 2.5);
  for (let i = 0; i < total; i++) {
    setTimeout(() => {
      const x = innerWidth * (0.12 + Math.random() * 0.76);
      const y = innerHeight * (0.12 + Math.random() * 0.4);
      estallido(capa, x, y);
    }, i * 400 + Math.random() * 200);
  }
  setTimeout(() => capa.remove(), segundos * 1000 + 2500);
}
