// Código de barras de cada variante (talla y color) en EAN-13: "20" (uso interno de la tienda)
// + id de la variante en 10 dígitos + dígito de control. La misma cuenta está en el backend
// (backend/app/utils/codigo_barras.py), que es quien lo resuelve al escanear.

const PREFIJO = "20";

export function digitoControl(doce) {
  const suma = [...doce].reduce((n, d, i) => n + Number(d) * (i % 2 ? 3 : 1), 0);
  return String((10 - (suma % 10)) % 10);
}

export function codigoDeVariante(varianteId) {
  if (!varianteId) return null;
  const doce = PREFIJO + String(varianteId).padStart(10, "0");
  return doce + digitoControl(doce);
}

// ¿Parece lo que manda un lector al escanear una etiqueta de la tienda?
export const esCodigoTienda = (texto) => /^\d{13}$/.test(texto) && texto.startsWith(PREFIJO) && digitoControl(texto.slice(0, 12)) === texto[12];

const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const G = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"];
const R = ["1110010", "1100110", "1101100", "1000010", "1011100", "1001110", "1010000", "1000100", "1001000", "1110100"];
const PARIDAD = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

// Las 95 barras del código: "1" negra, "0" blanca.
function modulos(codigo) {
  const d = [...codigo].map(Number);
  const paridad = PARIDAD[d[0]];
  let m = "101";
  for (let i = 1; i <= 6; i++) m += (paridad[i - 1] === "L" ? L : G)[d[i]];
  m += "01010";
  for (let i = 7; i <= 12; i++) m += R[d[i]];
  return m + "101";
}

// SVG del código con sus números debajo. Las barras de guarda bajan un poco más, como en el estándar.
export function svgCodigo(codigo, { alto = 50 } = {}) {
  const m = modulos(codigo);
  const guarda = new Set([0, 1, 2, 45, 46, 47, 48, 49, 92, 93, 94]);
  const margen = 9;
  let barras = "";
  for (let i = 0; i < m.length; i++) {
    if (m[i] === "1") barras += `<rect x="${margen + i}" y="0" width="1" height="${guarda.has(i) ? alto + 5 : alto}"/>`;
  }
  const texto = (x, t) => `<text x="${x}" y="${alto + 11}" text-anchor="middle">${t}</text>`;
  const numeros = texto(4, codigo[0]) + texto(margen + 3 + 21, codigo.slice(1, 7)) + texto(margen + 50 + 21, codigo.slice(7));
  const ancho = 95 + margen * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ancho} ${alto + 13}" font-family="monospace" font-size="9" fill="#000" shape-rendering="crispEdges">${barras}${numeros}</svg>`;
}
