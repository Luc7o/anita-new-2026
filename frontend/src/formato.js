// Formato compartido por varias pantallas.

// 1234.5 -> "S/ 1,234.50" (null/undefined/NaN cuentan como 0)
export const soles = (n) => `S/ ${Number(n || 0).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Fecha del servidor -> Date en hora local. El servidor manda las horas en UTC sin zona (sin la
// «Z» el navegador las tomaba como locales y en Perú salían 5 horas adelantadas). Una fecha sola
// («2026-12-02») es ese día, no la medianoche UTC, que en Perú cae el día anterior.
export const fechaServidor = (iso) =>
  new Date(!iso.includes("T") ? `${iso}T00:00` : /[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
export const fechaHora = (iso) => (iso ? fechaServidor(iso).toLocaleString("es-PE", { dateStyle: "short", timeStyle: "short" }) : "—");

// Fecha de hoy en hora LOCAL del navegador, como "AAAA-MM-DD" (lo que espera <input type="date">).
// No usar toISOString(): devuelve la fecha en UTC y de noche en Perú ya marca el día siguiente.
export const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
