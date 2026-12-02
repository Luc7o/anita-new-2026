// De menor a mayor: números por su valor y letras por su orden de talla (no alfabético). Si hay
// alguna que no se reconoce («Única», «2 años»), se respeta el orden en que vienen.
const LETRAS = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL"];

export function ordenarTallas(lista) {
  const peso = (t) => (Number.isNaN(Number(t)) ? LETRAS.indexOf(t.toUpperCase()) : Number(t));
  return lista.some((t) => peso(t) < 0) ? lista : [...lista].sort((a, b) => peso(a) - peso(b));
}

export const textoVariante = (v) => [v.talla && `Talla ${v.talla}`, v.color].filter(Boolean).join(", ");
