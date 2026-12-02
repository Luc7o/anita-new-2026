"use client";

import { Toast } from "@base-ui/react/toast";
import { useEffect, useSyncExternalStore } from "react";

// Avisos breves (toasts) de toda la tienda: «Agregado a tu carrito», «Iniciaste sesión»,
// errores… Una sola pila abajo a la derecha (abajo y al centro en celular): suben desde el
// borde, se apilan, se despliegan al pasar el mouse (y ahí se pausan), se descartan
// deslizando y muestran una barra con el tiempo que les queda. Base UI se encarga de la
// accesibilidad (anuncia el texto y los errores con prioridad).
//
//   avisar("success", "Tus datos se guardaron");
//   avisar("success", "Talla 38 · Negro", { titulo: "Agregado a tu carrito", accion: { texto: "Ver", alHacer } });

export type TipoAviso = "success" | "error" | "info";
type Extra = { titulo?: string; accion?: { texto: string; alHacer: () => void } };

const DURACION: Record<TipoAviso, number> = { success: 4000, info: 4000, error: 6500 };
const gestor = Toast.createToastManager();

// Lo que se avisa antes de que la pila esté montada (p. ej. en el primer efecto de una página)
// espera en cola: si no, el gestor lo emitiría sin nadie escuchando y se perdería.
let hostListo = false;
const enCola: [TipoAviso, string, Extra][] = [];

export function avisar(tipo: TipoAviso, texto: string, extra: Extra = {}) {
  if (!hostListo) {
    enCola.push([tipo, texto, extra]);
    return;
  }
  const id = gestor.add({
    type: tipo,
    title: extra.titulo,
    description: texto,
    timeout: DURACION[tipo],
    priority: tipo === "error" ? "high" : "low",
    actionProps: extra.accion
      ? {
          children: extra.accion.texto,
          onClick: () => {
            extra.accion!.alHacer();
            gestor.close(id);
          },
        }
      : undefined,
  });
}

/** Compatibilidad con los componentes que ya usaban el hook. */
export function useAvisos() {
  return { avisar };
}

// Mientras un <dialog> modal está abierto (p. ej. el carrito lateral), lo que está fuera queda
// debajo de él: los avisos se dibujan DENTRO de ese diálogo para seguir viéndose.
let contenedor: HTMLElement | null = null;
const oyentes = new Set<() => void>();
export function usarContenedorAvisos(el: HTMLElement | null) {
  contenedor = el;
  oyentes.forEach((o) => o());
}
const suscribir = (o: () => void) => {
  oyentes.add(o);
  return () => oyentes.delete(o);
};

/** La pila de avisos: se monta una vez, en el layout raíz. */
export function HostAvisos() {
  const destino = useSyncExternalStore(suscribir, () => contenedor, () => null);
  // El Provider (hijo) ya se suscribió al gestor cuando corre este efecto: se vacía la cola.
  useEffect(() => {
    hostListo = true;
    enCola.splice(0).forEach((a) => avisar(...a));
    return () => {
      hostListo = false;
    };
  }, []);
  return (
    <Toast.Provider toastManager={gestor} limit={4}>
      <Toast.Portal container={destino ?? undefined}>
        <Toast.Viewport className="avisos">
          <ListaAvisos />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}

const trazo = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const ICONOS: Record<string, React.ReactNode> = {
  success: <svg {...trazo} width="18" height="18"><path className="trazo-aviso" pathLength={1} d="M5 12.5l4.5 4.5L19 7.5" /></svg>,
  error: <svg {...trazo} width="18" height="18"><path className="trazo-aviso" pathLength={1} d="M7 7l10 10M17 7L7 17" /></svg>,
  info: <svg {...trazo} width="18" height="18"><circle cx="12" cy="12" r="9" /><path d="M12 16v-4.5M12 8h.01" /></svg>,
};

function ListaAvisos() {
  const { toasts } = Toast.useToastManager();
  return toasts.map((t) => (
    <Toast.Root key={t.id} toast={t} swipeDirection={["right", "down"]} className="aviso" style={{ "--duracion": `${t.timeout ?? 4000}ms` } as React.CSSProperties}>
      <Toast.Content className="aviso-contenido flex items-center gap-3 py-3 pl-3 pr-2">
        <span className={`aviso-icono grid h-9 w-9 shrink-0 place-items-center rounded-full ${t.type === "error" ? "bg-peligro-fuerte text-white" : t.type === "success" ? "bg-berry text-white" : "bg-plum text-ivory"}`}>
          {ICONOS[t.type ?? "info"] ?? ICONOS.info}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Toast.Title className="text-sm font-bold leading-snug text-plum empty:hidden" />
          <Toast.Description className={`text-sm leading-snug ${t.title ? "text-plum-soft" : "font-semibold text-plum"}`} />
        </div>
        <Toast.Action className="shrink-0 rounded-lg border border-plum/15 px-3 py-1.5 text-xs font-bold text-plum transition-colors hover:bg-plum hover:text-ivory empty:hidden" />
        <Toast.Close aria-label="Cerrar aviso" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-plum-soft transition-colors hover:bg-plum/5 hover:text-plum">
          <svg {...trazo} width="15" height="15"><path d="M7 7l10 10M17 7L7 17" /></svg>
        </Toast.Close>
      </Toast.Content>
      <span aria-hidden="true" className="aviso-tiempo" />
    </Toast.Root>
  ));
}

/** Deja un aviso para mostrarlo en la próxima página (tras una recarga completa). */
export function avisarDespues(tipo: TipoAviso, texto: string, titulo?: string, clave = "ans_aviso_siguiente") {
  try {
    sessionStorage.setItem(clave, JSON.stringify([{ tipo, texto, titulo }]));
  } catch {
    // sin sessionStorage no se muestra, no es grave
  }
}

/** Muestra los avisos que dejó otra página antes de una recarga completa. */
export function AvisosPendientes({ clave }: { clave: string }) {
  useEffect(() => {
    for (const a of tomarAvisosPendientes(clave)) avisar(a.tipo, a.texto, a.titulo ? { titulo: a.titulo } : {});
  }, [clave]);
  return null;
}

/** Lee (y borra) los avisos que dejó otra página antes de una recarga completa. */
export function tomarAvisosPendientes(clave: string): { tipo: TipoAviso; texto: string; titulo?: string }[] {
  try {
    const crudo = sessionStorage.getItem(clave);
    if (!crudo) return [];
    sessionStorage.removeItem(clave);
    const lista = JSON.parse(crudo);
    return Array.isArray(lista)
      ? lista.filter((a) => a && typeof a.texto === "string" && ["success", "error", "info"].includes(a.tipo))
      : [];
  } catch {
    return [];
  }
}
