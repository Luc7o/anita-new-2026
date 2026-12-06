"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { IconoBuscar, IconoDerecha, IconoEtiqueta, IconoReloj } from "../Iconos";
import { HojaMovil } from "./HojaMovil";

// Buscador del celular (pestaña «Buscar» de la barra inferior): el campo ya enfocado, las últimas
// búsquedas y las categorías, todo al alcance del pulgar.

export type CategoriaMenu = { slug: string; nombre: string };

const CLAVE = "anita-busquedas";
const MAXIMO = 6;

function leerRecientes(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, MAXIMO) : [];
  } catch {
    return [];
  }
}
function guardarRecientes(lista: string[]) {
  try {
    if (lista.length) localStorage.setItem(CLAVE, JSON.stringify(lista.slice(0, MAXIMO)));
    else localStorage.removeItem(CLAVE);
  } catch {}
}

export function HojaBuscar({ categorias, cerrando, pedirCierre, alTerminar }: {
  categorias: CategoriaMenu[];
  cerrando: boolean;
  pedirCierre: () => void;
  alTerminar: () => void;
}) {
  const campo = useRef<HTMLInputElement>(null);
  const [recientes, setRecientes] = useState<string[]>([]);

  useEffect(() => {
    setRecientes(leerRecientes());
    // Un cuadro después de abrir: así el teclado sube junto con la hoja.
    const t = setTimeout(() => campo.current?.focus(), 60);
    return () => clearTimeout(t);
  }, []);

  const router = useRouter();
  const ir = (href: string) => {
    router.push(href);
    pedirCierre();
  };

  const buscar = (texto: string) => {
    const q = texto.trim().replace(/\s+/g, " ");
    if (!q) return;
    guardarRecientes([q, ...leerRecientes().filter((r) => r.toLowerCase() !== q.toLowerCase())]);
    ir(`/tienda?q=${encodeURIComponent(q)}`);
  };

  const fila = "flex min-h-13 w-full items-center gap-3 rounded-xl px-2 text-left text-[15px] font-semibold text-plum transition-colors active:bg-plum/8";

  return (
    <HojaMovil titulo="Buscar" idTitulo="hoja-buscar-titulo" cerrando={cerrando} pedirCierre={pedirCierre} alTerminar={alTerminar}>
      <form
        role="search"
        action="/tienda"
        onSubmit={(e) => {
          e.preventDefault();
          buscar(campo.current?.value ?? "");
        }}
        className="relative mt-1"
      >
        <label htmlFor="hoja-buscar-campo" className="sr-only">Buscar en la tienda</label>
        <IconoBuscar size={19} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-plum-soft" />
        <input
          ref={campo}
          id="hoja-buscar-campo"
          name="q"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          placeholder="Vestidos, zapatillas, carteras…"
          className="h-13 w-full rounded-2xl border border-plum/15 bg-plum/[0.03] pl-11 pr-4 text-base text-plum outline-none transition-colors placeholder:text-plum-soft focus:border-berry"
        />
      </form>

      {recientes.length > 0 && (
        <section aria-labelledby="hoja-recientes" className="mt-6">
          <div className="flex items-baseline justify-between">
            <h3 id="hoja-recientes" className="text-sm font-bold text-plum">Buscaste</h3>
            <button
              type="button"
              onClick={() => {
                guardarRecientes([]);
                setRecientes([]);
              }}
              className="min-h-11 px-1 text-sm font-semibold text-plum-soft active:text-plum"
            >
              Borrar
            </button>
          </div>
          <ul className="mt-1 flex flex-wrap gap-2">
            {recientes.map((r) => (
              <li key={r}>
                <button type="button" onClick={() => buscar(r)} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-plum/15 px-3.5 text-sm font-semibold text-plum active:bg-plum/8">
                  <IconoReloj size={14} className="text-plum-soft" />
                  {r}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="hoja-categorias" className="mt-6">
        <h3 id="hoja-categorias" className="mb-1 text-sm font-bold text-plum">Explorar</h3>
        <ul className="-mx-2 divide-y divide-plum/8">
          <li>
            <Link onClick={pedirCierre} href="/tienda" className={fila}>
              <span className="flex-1">Toda la tienda</span>
              <IconoDerecha size={18} className="text-plum-soft" />
            </Link>
          </li>
          <li>
            <Link onClick={pedirCierre} href="/tienda?oferta=1" className={fila}>
              <IconoEtiqueta size={17} className="text-berry" />
              <span className="flex-1">Ofertas</span>
              <IconoDerecha size={18} className="text-plum-soft" />
            </Link>
          </li>
          {categorias.map((c) => (
            <li key={c.slug}>
              <Link onClick={pedirCierre} href={`/tienda?categoria=${encodeURIComponent(c.slug)}`} className={fila}>
                <span className="flex-1">{c.nombre}</span>
                <IconoDerecha size={18} className="text-plum-soft" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </HojaMovil>
  );
}
