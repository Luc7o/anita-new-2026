import type { Ref } from "react";

// Dibujo del Relojito de medianoche (mascota del tema de Año Nuevo): un despertador dorado con
// campanitas y patitas. Tiene una carita por cada estado (normal, sorpresa, mareado, enojado y
// feliz); globals.css deja visible la que toca según data-cara del contenedor (.duende). Las
// piernas llevan las mismas clases que las del duende, así caminan y patalean igual. Las
// manecillas las mueve Duende.tsx para que marquen la hora de Lima.

const TINTA = "#2b2008";

export function RelojDibujo({ hora, minuto }: { hora: Ref<SVGLineElement>; minuto: Ref<SVGLineElement> }) {
  return (
    <svg viewBox="0 0 64 80" width="64" height="80" className="reloj-svg">
      {/* Patitas (atrás y adelante), con zapatito */}
      <g className="duende-pierna duende-pierna-atras">
        <line x1="25" y1="58" x2="22" y2="74" stroke="#c99a2e" strokeWidth="3.2" strokeLinecap="round" />
        <ellipse cx="20" cy="75.5" rx="5" ry="3" fill="#a53694" />
      </g>
      <g className="duende-pierna duende-pierna-adelante">
        <line x1="39" y1="58" x2="42" y2="74" stroke="#c99a2e" strokeWidth="3.2" strokeLinecap="round" />
        <ellipse cx="44" cy="75.5" rx="5" ry="3" fill="#a53694" />
      </g>

      {/* Campanitas y martillito de arriba (se sacuden con data-sonando) */}
      <g className="reloj-campanas">
        <path d="M5 19a11 11 0 0 1 15-13z" fill="#e2b84f" stroke="#9a7015" strokeWidth="2" strokeLinejoin="round" />
        <path d="M59 19a11 11 0 0 0-15-13z" fill="#e2b84f" stroke="#9a7015" strokeWidth="2" strokeLinejoin="round" />
        <line x1="32" y1="12" x2="32" y2="6" stroke="#9a7015" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="32" cy="5" r="2.6" fill="#e2b84f" stroke="#9a7015" strokeWidth="1.5" />
      </g>

      {/* Cuerpo dorado y esfera */}
      <circle cx="32" cy="36" r="24" fill="#e2b84f" stroke="#9a7015" strokeWidth="3" />
      <circle cx="32" cy="36" r="19" fill="#fffaf0" />
      <g fill="#c99a2e">
        <circle cx="32" cy="20.5" r="1.4" />
        <circle cx="47.5" cy="36" r="1.4" />
        <circle cx="32" cy="51.5" r="1.4" />
        <circle cx="16.5" cy="36" r="1.4" />
      </g>

      {/* Manecillas (detrás de la carita, finitas) */}
      <line ref={hora} x1="32" y1="36" x2="32" y2="27" stroke="#c99a2e" strokeWidth="2" strokeLinecap="round" />
      <line ref={minuto} x1="32" y1="36" x2="32" y2="23" stroke="#c99a2e" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="32" cy="36" r="1.6" fill="#9a7015" />

      {/* Caritas */}
      <g className="reloj-cara reloj-cara-normal" fill={TINTA} stroke={TINTA} strokeLinecap="round">
        <circle cx="25" cy="33" r="2.1" stroke="none" />
        <circle cx="39" cy="33" r="2.1" stroke="none" />
        <path d="M27 43q5 4 10 0" fill="none" strokeWidth="1.8" />
        <circle cx="21" cy="40" r="2" fill="#f4b6c9" stroke="none" />
        <circle cx="43" cy="40" r="2" fill="#f4b6c9" stroke="none" />
      </g>
      <g className="reloj-cara reloj-cara-sorpresa" fill={TINTA} stroke={TINTA} strokeLinecap="round">
        <circle cx="25" cy="32.5" r="2.8" stroke="none" />
        <circle cx="39" cy="32.5" r="2.8" stroke="none" />
        <circle cx="25.8" cy="31.6" r="0.9" fill="#fff" stroke="none" />
        <circle cx="39.8" cy="31.6" r="0.9" fill="#fff" stroke="none" />
        <ellipse cx="32" cy="44" rx="2.6" ry="3.2" stroke="none" />
      </g>
      <g className="reloj-cara reloj-cara-mareado" fill="none" stroke={TINTA} strokeWidth="1.6" strokeLinecap="round">
        <path d="M22.5 30.5l5 5m0-5l-5 5" />
        <path d="M36.5 30.5l5 5m0-5l-5 5" />
        <path d="M26 44q1.5-2 3 0t3 0 3 0 3 0" />
      </g>
      <g className="reloj-cara reloj-cara-enojado" fill={TINTA} stroke={TINTA} strokeLinecap="round">
        <path d="M21.5 28.5l6.5 2.5M42.5 28.5l-6.5 2.5" fill="none" strokeWidth="1.8" />
        <circle cx="25" cy="34" r="2" stroke="none" />
        <circle cx="39" cy="34" r="2" stroke="none" />
        <path d="M27.5 45q4.5-3 9 0" fill="none" strokeWidth="1.8" />
      </g>
      <g className="reloj-cara reloj-cara-feliz" fill={TINTA} stroke={TINTA} strokeLinecap="round">
        <path d="M22 34q3-4 6 0M36 34q3-4 6 0" fill="none" strokeWidth="1.8" />
        <path d="M26 41h12q-1 7-6 7t-6-7z" stroke="none" />
        <path d="M29 45.5q3 2 6 0" fill="#e0525c" stroke="none" />
        <circle cx="21" cy="40" r="2" fill="#f4b6c9" stroke="none" />
        <circle cx="43" cy="40" r="2" fill="#f4b6c9" stroke="none" />
      </g>
    </svg>
  );
}
