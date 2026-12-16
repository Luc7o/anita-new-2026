import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/db";
import { temaTemporada } from "@/db/schema";

// Tema de temporada que pone el admin en Configuración (tabla tema_temporada, migración 010).
// Se consulta una vez cada 5 minutos como mucho; si la tabla no existe todavía, no hay tema.

export type TemaActivo = { tema: "navidad"; franja: string; nieve: boolean };

const FRANJA_NAVIDAD = "Feliz Navidad ✦ Ofertas de temporada en Anita New Style";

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
  const t = await leer();
  if (!t || t.tema !== "navidad") return null;
  if (t.hasta && hoyEnLima() > t.hasta) return null;
  return { tema: "navidad", franja: t.franja?.trim() || FRANJA_NAVIDAD, nieve: t.nieve };
}
