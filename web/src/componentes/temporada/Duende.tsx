"use client";

import { useEffect, useRef } from "react";
import { fuegosArtificiales } from "@/lib/fuegosArtificiales";
import { RelojDibujo } from "./RelojDibujo";

// Mascota de temporada que camina por abajo de la pantalla y con la que se puede jugar: el
// duendecito navideño (cargando un regalo) o, en Año Nuevo, el Relojito de medianoche. Un toque
// la hace saltar (cinco seguidos la enojan y sale corriendo), se puede agarrar con el mouse o el
// dedo y lanzarla; rebota en los bordes y, si cae fuerte o la agitan, queda mareada un rato.
// El Relojito además marca la hora de Lima, al tocarlo dice cuánto falta para el año nuevo, al
// agitarlo suenan sus campanitas, y a las 00:00 (hora de Lima) celebra con fuegos artificiales.
// Toda la física va aquí; el aspecto de cada estado está en globals.css («Duende navideño»).
// No aparece para quien pidió «reducir movimiento».

type Estado = "camina" | "descansa" | "corre" | "agarrado" | "vuela" | "mareado";
type Cara = "normal" | "sorpresa" | "mareado" | "enojado" | "feliz";
export type Personaje = "duende" | "reloj";
/** Evento para probar la celebración de medianoche sin esperar: dispatchEvent(new Event(...)). */
export const EVENTO_CELEBRAR = "anita:celebrar";

const GRAVEDAD = 2400; // px/s²
const VELOCIDAD_CAMINA = 70; // px/s
const VELOCIDAD_CORRE = 280;
const VELOCIDAD_MAX = 2600;
const TOQUES = ["¡Ey!", "¡Jiji!", "¡Oye!", "¡Cosquillas!", "¡Feliz Navidad!"];
const TOQUES_RELOJ = ["¡Tic tac!", "¡Ya casi!", "¡Prepara tus uvas! 🍇", "¡Elige tu look para la cena!", "¡Tic tac, tic tac!"];
const VUELO = ["¡Wiii!", "¡Aaah!", "¡Yujuu!"];

// Lima está siempre en UTC-5 (sin horario de verano).
const LIMA_MS = -5 * 3600 * 1000;
const ahoraEnLima = () => new Date(Date.now() + LIMA_MS);

/** Hasta cuándo esperar el año nuevo (ms) o null si ya empezó (primera semana de enero). */
function medianocheQueViene() {
  const d = ahoraEnLima();
  if (d.getUTCMonth() === 0 && d.getUTCDate() <= 7) return null;
  return Date.UTC(d.getUTCFullYear() + 1, 0, 1) - LIMA_MS;
}

/** Lo que dice el Relojito al tocarlo: cuánto falta, o ¡Feliz año! si ya pasó. */
function cuentaRegresiva() {
  const meta = medianocheQueViene();
  const anio = ahoraEnLima().getUTCFullYear() + (meta ? 1 : 0);
  if (!meta) return `¡Feliz ${anio}! 🎉`;
  const s = Math.max(0, Math.floor((meta - Date.now()) / 1000));
  const dias = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const min = Math.floor((s % 3600) / 60);
  if (dias >= 2) return `¡Faltan ${dias} días para el ${anio}!`;
  if (dias === 1) return `¡Falta 1 día y ${h} h para el ${anio}!`;
  if (h > 0) return `¡Faltan ${h} h ${min} min!`;
  if (min > 0) return `¡Faltan ${min} min! ⏰`;
  return `¡Faltan ${s} segundos! 🎆`;
}

// Dibujo del duende en piezas (public/temporada/duende), todas del mismo tamaño para que calcen
// encimadas: las dos piernas, que giran desde la cadera al caminar y patalear, y un cuerpo por
// cara; globals.css deja visible el cuerpo que toca según data-cara.
const PIERNAS = ["atras", "adelante"] as const;
const CARAS = ["normal", "sorpresa", "mareado", "enojado"] as const;

const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const alAzar = (lista: string[]) => lista[Math.floor(Math.random() * lista.length)] ?? "";

export function Duende({ personaje = "duende" }: { personaje?: Personaje }) {
  const raiz = useRef<HTMLDivElement>(null);
  const giro = useRef<HTMLDivElement>(null);
  const globo = useRef<HTMLSpanElement>(null);
  const manecillaHora = useRef<SVGLineElement>(null);
  const manecillaMinuto = useRef<SVGLineElement>(null);

  useEffect(() => {
    const el = raiz.current;
    const g = giro.current;
    const gl = globo.current;
    if (!el || !g || !gl) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const esReloj = personaje === "reloj";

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
    let golpes = 0; // toques seguidos del Relojito: uno sí uno no dice la cuenta regresiva
    let meta = esReloj ? medianocheQueViene() : null;
    let minutoMostrado = -1;
    // Agitarlo mientras se lo tiene agarrado: cambios de dirección en poco tiempo.
    let ultimoDx = 0;
    let vueltas: number[] = [];
    let agitado = false;
    let sonandoHasta = 0;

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

    const sonar = (ms: number) => {
      el.dataset.sonando = "si";
      sonandoHasta = performance.now() + ms;
    };

    // Medianoche: el Relojito suena, salta de alegría tres veces y estallan fuegos artificiales.
    const timers: number[] = [];
    const celebrar = () => {
      meta = null;
      const anio = ahoraEnLima().getUTCFullYear() + (ahoraEnLima().getUTCMonth() === 11 ? 1 : 0);
      ponerCara("feliz");
      sonar(3500);
      decir(`¡Feliz Año Nuevo ${anio}! 🎉`, 5000);
      alCaer = "camina";
      saltar(720);
      timers.push(window.setTimeout(() => { ponerCara("feliz"); saltar(620); }, 1300));
      timers.push(window.setTimeout(() => { ponerCara("feliz"); saltar(620); }, 2600));
      fuegosArtificiales(5);
    };

    const pinchar = () => {
      const t = performance.now();
      toques = toques.filter((v) => t - v < 4000);
      toques.push(t);
      if (toques.length >= 5) {
        toques = [];
        ponerCara("enojado");
        decir(esReloj ? "¡No me apures! 😠" : "¡Ya basta! 😠", 1800);
        dir = x + ancho / 2 < innerWidth / 2 ? 1 : -1;
        alCaer = "corre";
        saltar(420);
        return;
      }
      ponerCara("sorpresa");
      if (esReloj) {
        golpes += 1;
        decir(golpes % 2 === 1 ? cuentaRegresiva() : alAzar(TOQUES_RELOJ), 2000);
      } else {
        decir(alAzar(TOQUES));
      }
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
      ultimoDx = 0;
      vueltas = [];
      agitado = false;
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
      const dx = nx - x;
      if (Math.abs(dx) > 4) {
        if (ultimoDx && Math.sign(dx) !== Math.sign(ultimoDx)) {
          const ahora = performance.now();
          vueltas = vueltas.filter((v) => ahora - v < 900);
          vueltas.push(ahora);
          if (vueltas.length >= 4 && !agitado) {
            agitado = true;
            ponerCara("mareado");
            if (esReloj) sonar(1400);
            decir(esReloj ? "¡Riiiing! 🔔" : "¡Me mareo!", 1400);
          }
        }
        ultimoDx = dx;
      }
      x = nx;
      y = ny;
      const t = performance.now();
      muestras.push({ x, y, t });
      if (muestras.length > 12) muestras.shift();
      if (!movio && Math.hypot(ev.clientX - inicioX, ev.clientY - inicioY) > 6) {
        movio = true;
        if (!agitado) decir("¡Bájame!", 1200);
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
      mareaAlCaer = agitado || rapidez > 500 || y > 120;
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

      if (sonandoHasta && t >= sonandoHasta) {
        sonandoHasta = 0;
        delete el.dataset.sonando;
      }
      if (esReloj) {
        if (meta && Date.now() >= meta && puntero === -1) celebrar();
        // Manecillas con la hora de Lima (se mueven una vez por minuto).
        const lima = ahoraEnLima();
        const m = lima.getUTCMinutes();
        if (m !== minutoMostrado) {
          minutoMostrado = m;
          const h = lima.getUTCHours() % 12;
          manecillaHora.current?.setAttribute("transform", `rotate(${h * 30 + m * 0.5} 32 36)`);
          manecillaMinuto.current?.setAttribute("transform", `rotate(${m * 6} 32 36)`);
        }
      }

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
                if (!sonandoHasta) ponerCara("normal");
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
      // El Relojito es simétrico y no se voltea: así sus manecillas marcan bien la hora.
      g.style.transform = `rotate(${rot}deg) scaleX(${esReloj ? 1 : dir})`;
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
    if (esReloj) addEventListener(EVENTO_CELEBRAR, celebrar);
    return () => {
      cancelAnimationFrame(cuadro);
      timers.forEach((id) => clearTimeout(id));
      removeEventListener(EVENTO_CELEBRAR, celebrar);
      el.removeEventListener("pointerdown", alBajar);
      el.removeEventListener("pointermove", alMover);
      el.removeEventListener("pointerup", alSoltar);
      el.removeEventListener("pointercancel", alSoltar);
      removeEventListener("resize", alRedimensionar);
    };
  }, [personaje]);

  if (personaje === "reloj") {
    return (
      <div ref={raiz} aria-hidden="true" className="duende duende-reloj" data-estado="camina" data-cara="normal">
        <span ref={globo} className="duende-globo" />
        <div ref={giro} className="duende-giro">
          <div className="duende-cuerpo">
            <RelojDibujo hora={manecillaHora} minuto={manecillaMinuto} />
          </div>
        </div>
      </div>
    );
  }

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
