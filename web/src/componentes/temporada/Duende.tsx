"use client";

import { useEffect, useRef } from "react";

// Duendecito navideño que camina por abajo de la pantalla cargando un regalo, y con el que se
// puede jugar: un toque lo hace saltar (cinco seguidos lo enojan y sale corriendo), se puede
// agarrar con el mouse o el dedo y lanzarlo; rebota en los bordes y, si cae fuerte, queda
// mareado un rato. Toda la física va aquí; el aspecto de cada estado está en globals.css
// («Duende navideño»). No aparece para quien pidió «reducir movimiento».

type Estado = "camina" | "descansa" | "corre" | "agarrado" | "vuela" | "mareado";
type Cara = "normal" | "sorpresa" | "mareado" | "enojado";

const GRAVEDAD = 2400; // px/s²
const VELOCIDAD_CAMINA = 70; // px/s
const VELOCIDAD_CORRE = 280;
const VELOCIDAD_MAX = 2600;
const TOQUES = ["¡Ey!", "¡Jiji!", "¡Oye!", "¡Cosquillas!", "¡Feliz Navidad!"];
const VUELO = ["¡Wiii!", "¡Aaah!", "¡Yujuu!"];

// Dibujo del duende en piezas (public/temporada/duende), todas del mismo tamaño para que calcen
// encimadas: las dos piernas, que giran desde la cadera al caminar y patalear, y un cuerpo por
// cara; globals.css deja visible el cuerpo que toca según data-cara.
const PIERNAS = ["atras", "adelante"] as const;
const CARAS = ["normal", "sorpresa", "mareado", "enojado"] as const;

const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const alAzar = (lista: string[]) => lista[Math.floor(Math.random() * lista.length)] ?? "";

export function Duende() {
  const raiz = useRef<HTMLDivElement>(null);
  const giro = useRef<HTMLDivElement>(null);
  const globo = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = raiz.current;
    const g = giro.current;
    const gl = globo.current;
    if (!el || !g || !gl) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // y se mide hacia arriba desde el «suelo» (el borde de abajo de .duende sin mover).
    let ancho = 0;
    let alto = 0;
    let suelo = 0;
    const medir = () => {
      ancho = el.offsetWidth;
      alto = el.offsetHeight;
      suelo = innerHeight - parseFloat(getComputedStyle(el).bottom);
    };
    medir();

    let x = -ancho;
    let y = 0;
    let vx = 0;
    let vy = 0;
    let dir = 1;
    let rot = 0;
    let estado: Estado = "camina";
    let hasta = 0;
    let mareaAlCaer = false;
    let alCaer: "camina" | "corre" = "camina";
    let cara: Cara = "normal";
    let globoHasta = 0;
    let toques: number[] = [];

    let puntero = -1;
    let agarreX = 0;
    let agarreY = 0;
    let inicioX = 0;
    let inicioY = 0;
    let inicioT = 0;
    let movio = false;
    let muestras: { x: number; y: number; t: number }[] = [];

    const poner = (e: Estado, ms = 0) => {
      estado = e;
      hasta = ms ? performance.now() + ms : 0;
      el.dataset.estado = e;
    };
    const ponerCara = (c: Cara) => {
      if (c === cara) return;
      cara = c;
      el.dataset.cara = c;
    };
    const decir = (texto: string, ms = 1400) => {
      gl.textContent = texto;
      gl.classList.add("visible");
      globoHasta = performance.now() + ms;
    };
    const saltar = (fuerza: number) => {
      vx = 0;
      vy = fuerza;
      mareaAlCaer = false;
      poner("vuela");
    };

    const pinchar = () => {
      const t = performance.now();
      toques = toques.filter((v) => t - v < 4000);
      toques.push(t);
      if (toques.length >= 5) {
        toques = [];
        ponerCara("enojado");
        decir("¡Ya basta! 😠", 1800);
        dir = x + ancho / 2 < innerWidth / 2 ? 1 : -1;
        alCaer = "corre";
        saltar(420);
        return;
      }
      ponerCara("sorpresa");
      decir(alAzar(TOQUES));
      alCaer = "camina";
      saltar(560);
    };

    const alBajar = (ev: PointerEvent) => {
      if (puntero !== -1) return;
      ev.preventDefault();
      try {
        el.setPointerCapture(ev.pointerId);
      } catch {
        // Sin captura igual funciona mientras el puntero siga encima del duende.
      }
      puntero = ev.pointerId;
      agarreX = ev.clientX - x;
      agarreY = suelo - ev.clientY - y;
      inicioX = ev.clientX;
      inicioY = ev.clientY;
      inicioT = performance.now();
      movio = false;
      muestras = [{ x, y, t: inicioT }];
      vx = 0;
      vy = 0;
      poner("agarrado");
      ponerCara("sorpresa");
    };

    const alMover = (ev: PointerEvent) => {
      if (ev.pointerId !== puntero) return;
      const nx = entre(ev.clientX - agarreX, 0, innerWidth - ancho);
      const ny = entre(suelo - ev.clientY - agarreY, 0, Math.max(0, suelo - alto));
      rot = entre(rot * 0.6 + (nx - x) * 1.2, -35, 35);
      x = nx;
      y = ny;
      const t = performance.now();
      muestras.push({ x, y, t });
      if (muestras.length > 12) muestras.shift();
      if (!movio && Math.hypot(ev.clientX - inicioX, ev.clientY - inicioY) > 6) {
        movio = true;
        decir("¡Bájame!", 1200);
      }
    };

    const alSoltar = (ev: PointerEvent) => {
      if (ev.pointerId !== puntero) return;
      puntero = -1;
      const t = performance.now();
      if (!movio && t - inicioT < 400) {
        pinchar();
        return;
      }
      // Velocidad del lanzamiento: lo que se movió en los últimos ~100 ms.
      const recientes = muestras.filter((m) => t - m.t < 100);
      const a = recientes[0];
      const b = recientes[recientes.length - 1];
      if (a && b && b !== a) {
        const s = Math.max(0.016, (b.t - a.t) / 1000);
        vx = entre((b.x - a.x) / s, -VELOCIDAD_MAX, VELOCIDAD_MAX);
        vy = entre((b.y - a.y) / s, -VELOCIDAD_MAX, VELOCIDAD_MAX);
      } else {
        vx = 0;
        vy = 0;
      }
      const rapidez = Math.hypot(vx, vy);
      mareaAlCaer = rapidez > 500 || y > 120;
      alCaer = "camina";
      if (rapidez > 600) decir(alAzar(VUELO), 1000);
      poner("vuela");
    };

    let previo = performance.now();
    let cuadro = 0;
    const paso = (t: number) => {
      const dt = Math.min(0.033, (t - previo) / 1000);
      previo = t;
      const anchoVentana = innerWidth;
      const techo = Math.max(0, suelo - alto);

      if (hasta && t >= hasta) {
        if (estado === "mareado" || estado === "corre") ponerCara("normal");
        poner("camina");
      }

      switch (estado) {
        case "camina":
        case "corre": {
          const v = estado === "corre" ? VELOCIDAD_CORRE : VELOCIDAD_CAMINA;
          x += dir * v * dt;
          rot *= 0.8;
          const descanso = () => {
            if (estado === "camina" && Math.random() < 0.5) poner("descansa", 1500 + Math.random() * 2000);
          };
          if (dir > 0 && x >= anchoVentana - ancho) {
            x = anchoVentana - ancho;
            dir = -1;
            descanso();
          } else if (dir < 0 && x <= 0) {
            x = 0;
            dir = 1;
            descanso();
          } else if (estado === "camina" && x > 0 && Math.random() < dt * 0.06) {
            poner("descansa", 1500 + Math.random() * 2500);
          }
          break;
        }
        case "vuela": {
          vy -= GRAVEDAD * dt;
          x += vx * dt;
          y += vy * dt;
          rot += vx * dt * 0.5;
          if (Math.abs(vx) > 60) dir = vx > 0 ? 1 : -1;
          if (x < 0) {
            x = 0;
            vx = -vx * 0.6;
          } else if (x > anchoVentana - ancho) {
            x = anchoVentana - ancho;
            vx = -vx * 0.6;
          }
          if (y > techo) {
            y = techo;
            vy = -vy * 0.5;
          }
          if (y <= 0) {
            y = 0;
            if (vy < -350) {
              vy = -vy * 0.45;
              vx *= 0.75;
            } else {
              vx = 0;
              vy = 0;
              rot = 0;
              if (mareaAlCaer) {
                ponerCara("mareado");
                decir("Uff… 💫", 1500);
                poner("mareado", 1800);
              } else if (alCaer === "corre") {
                poner("corre", 2500);
              } else {
                ponerCara("normal");
                poner("camina");
              }
            }
          }
          break;
        }
        case "agarrado":
          rot *= 0.9;
          break;
        default:
          rot *= 0.8;
      }

      if (globoHasta && t >= globoHasta) {
        globoHasta = 0;
        gl.classList.remove("visible");
      } else if (globoHasta) {
        // Que el globito no se salga por los costados de la pantalla.
        const mitad = gl.offsetWidth / 2;
        const centro = x + ancho / 2;
        const corrido = entre(centro, mitad + 4, anchoVentana - mitad - 4) - centro;
        gl.style.marginLeft = `${corrido}px`;
      }

      el.style.transform = `translate3d(${x}px, ${-y}px, 0)`;
      g.style.transform = `rotate(${rot}deg) scaleX(${dir})`;
      cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);

    const alRedimensionar = () => {
      medir();
      x = entre(x, -ancho, innerWidth - ancho);
    };
    el.addEventListener("pointerdown", alBajar);
    el.addEventListener("pointermove", alMover);
    el.addEventListener("pointerup", alSoltar);
    el.addEventListener("pointercancel", alSoltar);
    addEventListener("resize", alRedimensionar);
    return () => {
      cancelAnimationFrame(cuadro);
      el.removeEventListener("pointerdown", alBajar);
      el.removeEventListener("pointermove", alMover);
      el.removeEventListener("pointerup", alSoltar);
      el.removeEventListener("pointercancel", alSoltar);
      removeEventListener("resize", alRedimensionar);
    };
  }, []);

  return (
    <div ref={raiz} aria-hidden="true" className="duende" data-estado="camina" data-cara="normal">
      <span ref={globo} className="duende-globo" />
      <div ref={giro} className="duende-giro">
        <div className="duende-cuerpo">
          {PIERNAS.map((pierna) => (
            <img
              key={pierna}
              className={`duende-foto duende-pierna duende-pierna-${pierna}`}
              src={`/temporada/duende/pierna-${pierna}.webp`}
              alt=""
              width={139}
              height={240}
              draggable={false}
              decoding="async"
            />
          ))}
          {CARAS.map((cara) => (
            <img
              key={cara}
              className={`duende-foto duende-foto-${cara}`}
              src={`/temporada/duende/cuerpo-${cara}.webp`}
              alt=""
              width={139}
              height={240}
              draggable={false}
              decoding="async"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
