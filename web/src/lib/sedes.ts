import "server-only";
import { asc } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { sedes } from "@/db/schema";
import { configTienda } from "./configTienda";

// Sedes adicionales que el admin agrega en Configuración (la principal es la dirección de
// configuracion_tienda). Si la migración 009 aún no se aplicó, la tienda sigue con una sola sede.
export type Sede = {
  id: number;
  nombre: string;
  direccion: string;
  referencia: string;
  ciudad: string;
  horario_atencion: string;
  maps_url: string;
};

export const sedesTienda = cache(async (): Promise<Sede[]> => {
  try {
    const filas = await db.select().from(sedes).orderBy(asc(sedes.orden), asc(sedes.id));
    return filas.map((s) => ({
      id: s.id,
      nombre: s.nombre,
      direccion: s.direccion,
      referencia: s.referencia || "",
      ciudad: s.ciudad || "",
      horario_atencion: s.horarioAtencion || "",
      maps_url: s.mapsUrl || "",
    }));
  } catch {
    return [];
  }
});

/** Lugar donde se puede recoger un pedido. id null = la tienda principal. */
export type LugarRecojo = { id: number | null; nombre: string; detalle: string };

/** Lugares de recojo para el checkout: la tienda principal y luego las demás sedes. */
export async function lugaresRecojo(): Promise<LugarRecojo[]> {
  const [c, otras] = await Promise.all([configTienda(), sedesTienda()]);
  const detalle = (direccion: string, ciudad: string, horario: string) =>
    [[direccion, ciudad].filter(Boolean).join(", "), horario && `Horario: ${horario}`].filter(Boolean).join(" · ");
  return [
    { id: null, nombre: "Tienda principal", detalle: detalle(c.direccion, c.ciudad, c.horario_atencion) },
    ...otras.map((s) => ({ id: s.id, nombre: s.nombre, detalle: detalle(s.direccion, s.ciudad, s.horario_atencion) })),
  ];
}
