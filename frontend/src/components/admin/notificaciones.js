import { api } from "../../api/client.js";

// Notificaciones de la campanita: salen de la misma bandeja de pendientes del Inicio
// (GET /admin/dashboard/bandeja). No se consulta cada pocos segundos (cada consulta cuesta en
// Vercel): el Inicio comparte lo que ya cargó, y la campanita solo vuelve a pedirla si lo que
// tiene es de hace más de 3 minutos, al abrir el panel o al volver a la pestaña.

const VIGENCIA_MS = 3 * 60 * 1000;

let estado = { bandeja: null, cuando: 0, cargando: false };
const oyentes = new Set();
const avisar = () => oyentes.forEach((o) => o());

export function suscribir(oyente) {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}
export const leer = () => estado;

/** El Inicio llama a esto al cargar su bandeja: la campanita se actualiza sin pedir nada. */
export function publicarBandeja(bandeja) {
  estado = { bandeja, cuando: Date.now(), cargando: false };
  avisar();
}

/** Pide la bandeja si no hay o si ya pasó la vigencia (o siempre, con forzar). */
export async function cargarBandeja({ forzar = false } = {}) {
  if (estado.cargando) return;
  if (!forzar && estado.bandeja && Date.now() - estado.cuando < VIGENCIA_MS) return;
  estado = { ...estado, cargando: true };
  avisar();
  try {
    publicarBandeja(await api.adminBandeja());
  } catch {
    estado = { ...estado, cargando: false };
    avisar();
  }
}

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/** Lista de avisos a partir de la bandeja: { clave, tono: urgente|hoy|semana, titulo, detalle, ruta }. */
export function notificacionesDe(b) {
  if (!b) return [];
  const lista = [];
  (b.reembolsos || []).forEach((p) =>
    lista.push({ clave: `reembolso-${p.id}`, tono: "urgente", titulo: "Reembolso por devolver", detalle: [p.numero_pedido, p.cliente].filter(Boolean).join(" · "), ruta: `/pedidos/${p.id}` }),
  );
  (b.agotados || []).forEach((p) =>
    lista.push({ clave: `agotado-${p.id}`, tono: "urgente", titulo: "Producto agotado", detalle: p.nombre, ruta: `/productos/${p.id}` }),
  );
  (b.reclamos || []).forEach((r) => {
    const plazo = r.dias_restantes <= 0 ? "vence hoy" : `vence en ${plural(r.dias_restantes, "día", "días")}`;
    lista.push({
      clave: `reclamo-${r.id}`,
      tono: r.dias_restantes <= 3 ? "urgente" : "semana",
      titulo: `${r.tipo === "queja" ? "Queja" : "Reclamo"} · ${plazo}`,
      detalle: [r.codigo, r.bien].filter(Boolean).join(" · "),
      ruta: "/reclamaciones",
    });
  });
  if (b.pagos_revision_total) lista.push({ clave: "revisiones", tono: "hoy", titulo: plural(b.pagos_revision_total, "pago por revisar", "pagos por revisar"), detalle: "Confirma o rechaza el comprobante", ruta: "/pedidos" });
  if (b.recojos_total) lista.push({ clave: "recojos", tono: "hoy", titulo: plural(b.recojos_total, "recojo listo para entregar", "recojos listos para entregar"), detalle: "El cliente viene con su código", ruta: "/pedidos/recojos" });
  if (b.por_preparar?.total) lista.push({ clave: "preparar", tono: "hoy", titulo: plural(b.por_preparar.total, "pedido por preparar", "pedidos por preparar"), detalle: [b.por_preparar.delivery && plural(b.por_preparar.delivery, "delivery", "delivery"), b.por_preparar.recojo && plural(b.por_preparar.recojo, "recojo", "recojos")].filter(Boolean).join(" · "), ruta: "/pedidos" });
  if (b.por_completar_total) lista.push({ clave: "completar", tono: "hoy", titulo: plural(b.por_completar_total, "producto nuevo por completar", "productos nuevos por completar"), detalle: "Ponles precio y fotos para venderlos", ruta: "/productos" });
  if (b.poco_stock?.length) lista.push({ clave: "poco-stock", tono: "semana", titulo: plural(b.poco_stock.length, "producto con poco stock", "productos con poco stock"), detalle: b.poco_stock.slice(0, 2).map((p) => p.nombre).join(", "), ruta: "/almacen" });
  if (b.pendientes_pago) lista.push({ clave: "sin-pagar", tono: "semana", titulo: plural(b.pendientes_pago, "pedido esperando pago", "pedidos esperando pago"), detalle: "Se cancelan solos si no se pagan", ruta: "/pedidos" });
  const orden = { urgente: 0, hoy: 1, semana: 2 };
  return lista.sort((a, z) => orden[a.tono] - orden[z.tono]);
}
