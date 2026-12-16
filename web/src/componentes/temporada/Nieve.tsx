"use client";

import { useEffect, useState } from "react";

// Copos de nieve que caen despacio sobre la tienda (tema de Navidad). Son solo CSS: cada copo
// cae con su propia velocidad, tamaño y vaivén. No tapan nada (no reciben clics), no se dibujan
// para quien pidió «reducir movimiento», en celular caen la mitad, y la persona puede apagarlos
// con el botón de la franja (se recuerda en este navegador).

export const CLAVE_NIEVE = "anita-nieve";
export const EVENTO_NIEVE = "anita:nieve";

// Valores fijos (no Math.random) para que cada visita se vea igual y no cambie al hidratar.
function semilla(n: number) {
  let x = n * 9301 + 49297;
  return () => {
    x = (x * 9301 + 49297) % 233280;
    return x / 233280;
  };
}
const azar = semilla(7);
const COPOS = Array.from({ length: 40 }, () => ({
  izquierda: azar() * 100,
  tamano: 8 + azar() * 12,
  duracion: 10 + azar() * 12,
  retraso: -azar() * 22,
  vaiven: 12 + azar() * 28,
  opacidad: 0.55 + azar() * 0.4,
}));

export function Nieve() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const leer = () => {
      try {
        setVisible(localStorage.getItem(CLAVE_NIEVE) !== "no");
      } catch {
        setVisible(true);
      }
    };
    leer();
    addEventListener(EVENTO_NIEVE, leer);
    return () => removeEventListener(EVENTO_NIEVE, leer);
  }, []);

  if (!visible) return null;
  return (
    <div aria-hidden="true" className="nieve">
      {COPOS.map((c, i) => (
        <span
          key={i}
          className="copo"
          style={
            {
              left: `${c.izquierda}%`,
              fontSize: `${c.tamano}px`,
              opacity: c.opacidad,
              "--duracion": `${c.duracion}s`,
              "--retraso": `${c.retraso}s`,
              "--vaiven": `${c.vaiven}px`,
            } as React.CSSProperties
          }
        >
          <span>❄&#xFE0E;</span>
        </span>
      ))}
    </div>
  );
}
