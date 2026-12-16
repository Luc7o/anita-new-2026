import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/db";
import { temaTemporada } from "@/db/schema";

// Tema de temporada que pone el admin en Configuración (tabla tema_temporada, migración 010).
// Se consulta una vez cada 5 minutos como mucho; si la tabla no existe todavía, no hay tema.

export type NombreTema = "navidad" | "ano_nuevo";
/** nieve: si cae el efecto del tema (copos en Navidad, confeti dorado en Año Nuevo). */
export type TemaActivo = { tema: NombreTema; franja: string; nieve: boolean };

const FRANJAS: Record<NombreTema, string> = {
  navidad: "Feliz Navidad ✦ Ofertas de temporada en Anita New Style",
  ano_nuevo: "Feliz Año Nuevo ✦ Brilla en el nuevo año con Anita New Style",
};

/** Clases del <html> para el tema: una común (modo noche por defecto) y la de cada tema. */
export function clasesTema(tema: TemaActivo | null) {
  if (!tema) return undefined;
  return `tema-temporada ${tema.tema === "ano_nuevo" ? "tema-ano-nuevo" : "tema-navidad"}`;
}

const leer = unstable_cache(
  async () => {
    try {
      const [fila] = await db.select().from(temaTemporada).limit(1);
      return fila ? { tema: fila.tema, franja: fila.franja, nieve: fila.nieve, hasta: fila.hasta } : null;
    } catch {
      return null;
    }
  },
  ["tema-temporada"],
  { revalidate: 300, tags: ["tema-temporada"] },
);

/** Hoy en Lima como AAAA-MM-DD (la fecha de fin la pone el admin en hora peruana). */
const hoyEnLima = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date());

/** El tema que se ve ahora, o null (sin tema, o ya pasó su fecha de fin). */
export async function temaActivo(): Promise<TemaActivo | null> {
  // Solo en desarrollo: TEMA_PRUEBA=navidad|ano_nuevo en .env.local fuerza un tema para verlo
  // sin cambiar la base de datos (que es la misma de la tienda real). En producción se ignora.
  const prueba = process.env.NODE_ENV !== "production" ? process.env.TEMA_PRUEBA : undefined;
  if (prueba === "navidad" || prueba === "ano_nuevo") return { tema: prueba, franja: FRANJAS[prueba], nieve: true };

  const t = await leer();
  if (!t || !(t.tema === "navidad" || t.tema === "ano_nuevo")) return null;
  if (t.hasta && hoyEnLima() > t.hasta) return null;
  return { tema: t.tema, franja: t.franja?.trim() || FRANJAS[t.tema], nieve: t.nieve };
}
