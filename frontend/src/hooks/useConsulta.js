import { useEffect, useState } from "react";

// true mientras la pantalla cumple la consulta (p. ej. "(max-width: 639px)" = celular).
export default function useConsulta(consulta) {
  const [cumple, setCumple] = useState(() => window.matchMedia?.(consulta).matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.(consulta);
    if (!mq) return;
    setCumple(mq.matches);
    const alCambiar = (e) => setCumple(e.matches);
    mq.addEventListener("change", alCambiar);
    return () => mq.removeEventListener("change", alCambiar);
  }, [consulta]);
  return cumple;
}
