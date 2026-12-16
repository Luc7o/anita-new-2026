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
        <svg className="duende-cuerpo" viewBox="0 0 64 88" width="64" height="88">
          {/* Pierna de atrás */}
          <g className="duende-pierna duende-pierna-b">
            <rect x="25" y="58" width="6" height="20" rx="2" fill="#fff" />
            <path d="M25 62h6M25 67h6M25 72h6" stroke="#c8303b" strokeWidth="2.6" />
            <path d="M24 77h9c4 0 6-3 8-1-1 3-4 5-8 5h-9z" fill="#1f5c34" />
          </g>
          {/* Pierna de adelante */}
          <g className="duende-pierna duende-pierna-a">
            <rect x="31" y="58" width="6" height="20" rx="2" fill="#fff" />
            <path d="M31 62h6M31 67h6M31 72h6" stroke="#c8303b" strokeWidth="2.6" />
            <path d="M30 77h9c4 0 6-3 8-1-1 3-4 5-8 5h-9z" fill="#2f8a4c" />
          </g>
          {/* Traje con el borde en picos */}
          <path d="M23 38c2-3 16-3 18 0l3 22-3 3-3-3-3 3-3-3-3 3-3-3-3 3-3-3z" fill="#2f8a4c" />
          <rect x="21.5" y="50" width="21" height="4" rx="1" fill="#5a3418" />
          <rect x="30" y="49.5" width="5" height="5" rx="1" fill="none" stroke="#e8c07a" strokeWidth="1.4" />
          {/* Cabeza */}
          <path d="M23 25l-7-4 5 8z" fill="#f2bf95" />
          <circle cx="32" cy="27" r="10" fill="#f6cfa8" />
          <circle cx="41.6" cy="28" r="1.6" fill="#f2a98a" />
          <circle cx="37" cy="30.5" r="1.8" fill="#f4a0a0" opacity="0.7" />
          {/* Caras: una por estado, se muestra la de data-cara */}
          <g className="duende-cara">
            <g className="cara-normal">
              <circle cx="36.5" cy="25.5" r="1.2" fill="#2a1c14" />
              <path d="M34 32.5c1.5 1.2 3.5 1.2 5 0" stroke="#a5523f" strokeWidth="1.1" fill="none" strokeLinecap="round" />
            </g>
            <g className="cara-sorpresa">
              <circle cx="36.5" cy="25.2" r="1.7" fill="#2a1c14" />
              <circle cx="36.5" cy="33" r="1.5" fill="#a5523f" />
            </g>
            <g className="cara-mareado">
              <path d="M35 24l3 3M38 24l-3 3" stroke="#2a1c14" strokeWidth="1.1" strokeLinecap="round" />
              <path d="M33.5 33c1-1 2 1 3 0s2 1 3 0" stroke="#a5523f" strokeWidth="1.1" fill="none" strokeLinecap="round" />
            </g>
            <g className="cara-enojado">
              <circle cx="36.5" cy="25.8" r="1.2" fill="#2a1c14" />
              <path d="M34.3 22.6l4.4 1.8" stroke="#2a1c14" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M34 33.6c1.5-1.2 3.5-1.2 5 0" stroke="#a5523f" strokeWidth="1.1" fill="none" strokeLinecap="round" />
            </g>
          </g>
          {/* Gorro con cascabel */}
          <path d="M21 22c1-9 8-14 15-13 4 1 6 4 6 9z" fill="#2f8a4c" />
          <path d="M23 13c-3-5-8-8-13-7 3 2 6 6 8 11z" fill="#2f8a4c" />
          <circle cx="9.5" cy="6.5" r="3" fill="#e8c07a" />
          <rect x="20" y="19" width="23.5" height="4.5" rx="2.2" fill="#c8303b" />
          {/* Brazo y regalo */}
          <rect x="39" y="38" width="15" height="13" rx="1.5" fill="#c8303b" />
          <rect x="45" y="38" width="3" height="13" fill="#e8c07a" />
          <rect x="39" y="43" width="15" height="3" fill="#e8c07a" />
          <path d="M46.5 38c-3-4-7-3-5 0zM46.5 38c3-4 7-3 5 0z" fill="#e8c07a" />
          <path d="M33 40c3 1 6 3 7 6" stroke="#2f8a4c" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          <circle cx="40.5" cy="46.5" r="2.4" fill="#f6cfa8" />
        </svg>
      </div>
    </div>
  );
}
