"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { pedir, recuperarSesion } from "@/lib/api";
import { avisar } from "./Avisos";

// Corazón para guardar un producto en favoritos (tarjetas de la tienda y ficha del producto).
// Al guardarlo, el corazón late (1 → 1,3 → 1), se rellena y suelta un estallido de chispas;
// al quitarlo se encoge un poco (1 → 0,85 → 1). El cambio se ve al instante y, si el servidor
// falla, vuelve atrás con un aviso. Sin sesión, invita a ingresar.

// Favoritos de la persona, compartidos por todos los corazones de la página: se piden una
// sola vez (GET /favoritos/ids) y cada cambio se refleja en todos a la vez.
type Estado = { cargado: boolean; conSesion: boolean; ids: Set<number> };
let estado: Estado = { cargado: false, conSesion: false, ids: new Set() };
let carga: Promise<void> | null = null;
const oyentes = new Set<() => void>();
const cambiar = (nuevo: Partial<Estado>) => {
  estado = { ...estado, ...nuevo };
  oyentes.forEach((o) => o());
};
const suscribir = (o: () => void) => {
  oyentes.add(o);
  return () => oyentes.delete(o);
};
const VACIO: Estado = { cargado: false, conSesion: false, ids: new Set() };

function cargarFavoritos() {
  carga ??= (async () => {
    try {
      if (!(await recuperarSesion())) return cambiar({ cargado: true, conSesion: false });
      const ids = await pedir<number[]>("/favoritos/ids", { auth: true });
      cambiar({ cargado: true, conSesion: true, ids: new Set(ids) });
    } catch {
      cambiar({ cargado: true });
    }
  })();
  return carga;
}

export function BotonFavorito({ productoId, nombre, variante = "tarjeta" }: { productoId: number; nombre: string; variante?: "tarjeta" | "ficha" }) {
  const { cargado, conSesion, ids } = useSyncExternalStore(suscribir, () => estado, () => VACIO);
  const guardado = ids.has(productoId);
  // Qué animación toca: solo cuando la persona hace clic (no al cargar la página).
  const [latido, setLatido] = useState<"guardar" | "quitar" | null>(null);
  const [vuelta, setVuelta] = useState(0); // remonta las chispas en cada nuevo «guardar»

  useEffect(() => {
    cargarFavoritos();
  }, []);

  const alternar = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!cargado) await cargarFavoritos();
    if (!estado.conSesion) {
      const volver = location.pathname + location.search;
      avisar("info", "Así los encuentras luego en Mi cuenta.", {
        titulo: "Ingresa para guardar favoritos",
        accion: { texto: "Ingresar", alHacer: () => location.assign(`/ingresar?volver=${encodeURIComponent(volver)}`) },
      });
      return;
    }
    const ahora = !estado.ids.has(productoId);
    const conCambio = (si: boolean) => {
      const n = new Set(estado.ids);
      if (si) n.add(productoId);
      else n.delete(productoId);
      cambiar({ ids: n });
    };
    conCambio(ahora);
    setLatido(ahora ? "guardar" : "quitar");
    if (ahora) setVuelta((v) => v + 1);
    try {
      await pedir(`/favoritos/${productoId}`, { method: ahora ? "POST" : "DELETE", auth: true });
      if (ahora) {
        avisar("success", nombre, { titulo: "Guardado en favoritos", accion: { texto: "Ver", alHacer: () => location.assign("/perfil/favoritos") } });
      }
    } catch (err) {
      conCambio(!ahora);
      setLatido(null);
      avisar("error", err instanceof Error ? err.message : "No se pudo actualizar tus favoritos");
    }
  };

  const tamano = variante === "ficha" ? "h-12 w-12" : "h-9 w-9";
  return (
    <button
      type="button"
      onClick={alternar}
      aria-pressed={conSesion ? guardado : undefined}
      aria-label={guardado ? `Quitar ${nombre} de favoritos` : `Guardar ${nombre} en favoritos`}
      title={guardado ? "Quitar de favoritos" : "Guardar en favoritos"}
      className={`boton-favorito relative grid shrink-0 place-items-center rounded-full transition-colors ${tamano} ${
        variante === "ficha"
          ? "border border-plum/15 text-plum hover:border-plum"
          : "bg-white/85 text-plum shadow-sm backdrop-blur hover:bg-white dark:bg-black/45 dark:text-ivory dark:hover:bg-black/60"
      }`}
    >
      <span
        key={latido ? `${latido}-${vuelta}` : "quieto"}
        className="corazon inline-flex"
        data-latido={latido ?? undefined}
        onAnimationEnd={() => setLatido(null)}
      >
        <svg viewBox="0 0 24 24" width={variante === "ficha" ? 22 : 18} height={variante === "ficha" ? 22 : 18} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
          className={`transition-[fill,color] duration-200 ease-out ${guardado ? "fill-berry text-berry" : "fill-transparent"}`}
        >
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        </svg>
      </span>
      {latido === "guardar" && (
        <span key={vuelta} aria-hidden="true" className="chispas pointer-events-none absolute inset-0">
          {Array.from({ length: 8 }, (_, i) => (
            <span key={i} style={{ "--ang": `${i * 45 + 22}deg` } as React.CSSProperties} />
          ))}
        </span>
      )}
    </button>
  );
}
