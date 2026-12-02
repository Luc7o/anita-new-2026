import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Dialog } from "@base-ui/react/dialog";
import { api } from "../../api/client.js";
import { rutaAdmin } from "../../lib/appMode.js";
import { IconSearch } from "../Icons.jsx";
import { soles } from "../../formato.js";

// Buscador del panel (Ctrl/⌘ + K o el botón de la barra lateral). Una sola caja para ir a
// cualquier lado: secciones y páginas del menú, pedidos (por número, cliente, teléfono o correo)
// y productos (por nombre o SKU). Se maneja con las flechas y Enter; Escape lo cierra.
// Solo busca en lo que el rol puede ver: el servidor igual negaría el resto.

const ESPERA_MS = 250;

export default function BuscadorPanel({ abierto, onCerrar, secciones, puedeVerPedidos, puedeVerProductos }) {
  const navigate = useNavigate();
  const [texto, setTexto] = useState("");
  const [pedidos, setPedidos] = useState([]);
  const [productos, setProductos] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [marcado, setMarcado] = useState(0);
  const lista = useRef(null);

  useEffect(() => {
    if (!abierto) {
      setTexto("");
      setPedidos([]);
      setProductos([]);
      setMarcado(0);
    }
  }, [abierto]);

  // Páginas del menú que coinciden (sin tildes ni mayúsculas).
  const paginas = useMemo(() => {
    const q = normalizar(texto);
    const todas = secciones.flatMap((s) =>
      s.paginas.map((p) => ({ tipo: "pagina", id: p.to, titulo: p.label === s.label ? s.label : p.label, detalle: s.label, to: p.to })),
    );
    return q ? todas.filter((p) => normalizar(`${p.titulo} ${p.detalle}`).includes(q)) : todas;
  }, [texto, secciones]);

  // Pedidos y productos: se piden al servidor cuando la persona deja de escribir.
  useEffect(() => {
    const q = texto.trim();
    if (q.length < 2) {
      setPedidos([]);
      setProductos([]);
      setBuscando(false);
      return undefined;
    }
    let vigente = true;
    setBuscando(true);
    const id = setTimeout(async () => {
      const [rPed, rProd] = await Promise.all([
        puedeVerPedidos ? api.adminPedidos({ q, por_pagina: 5 }).catch(() => null) : null,
        puedeVerProductos ? api.adminProductos({ q, por_pagina: 5 }).catch(() => null) : null,
      ]);
      if (!vigente) return;
      setPedidos(rPed?.pedidos ?? []);
      setProductos(rProd?.productos ?? []);
      setBuscando(false);
    }, ESPERA_MS);
    return () => {
      vigente = false;
      clearTimeout(id);
    };
  }, [texto, puedeVerPedidos, puedeVerProductos]);

  const resultados = useMemo(
    () => [
      ...pedidos.map((p) => ({
        tipo: "pedido",
        id: `pedido-${p.id}`,
        titulo: p.numero_pedido,
        detalle: [p.cliente || p.envio_nombre, soles(p.total)].filter(Boolean).join(" · "),
        to: rutaAdmin(`/pedidos/${p.id}`),
      })),
      ...productos.map((p) => ({
        tipo: "producto",
        id: `producto-${p.id}`,
        titulo: p.nombre,
        detalle: [p.sku, soles(p.precio_final ?? p.precio)].filter(Boolean).join(" · "),
        to: rutaAdmin(`/productos?q=${encodeURIComponent(p.sku || p.nombre)}`),
      })),
      ...(texto.trim() ? paginas : paginas.slice(0, 8)),
    ],
    [pedidos, productos, paginas, texto],
  );

  useEffect(() => setMarcado(0), [texto]);
  useEffect(() => {
    lista.current?.querySelector(`[data-indice="${marcado}"]`)?.scrollIntoView({ block: "nearest" });
  }, [marcado]);

  const ir = (r) => {
    if (!r) return;
    onCerrar();
    navigate(r.to);
  };

  const alTeclear = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setMarcado((m) => Math.min(m + 1, resultados.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setMarcado((m) => Math.max(m - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      ir(resultados[marcado]);
    }
  };

  const grupos = [
    { tipo: "pedido", titulo: "Pedidos" },
    { tipo: "producto", titulo: "Productos" },
    { tipo: "pagina", titulo: texto.trim() ? "Secciones" : "Ir a" },
  ];

  return (
    <Dialog.Root open={abierto} onOpenChange={(v) => !v && onCerrar()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="buscador-fondo fixed inset-0 z-[80] bg-black/45" />
        <Dialog.Popup className="buscador fixed left-1/2 top-[12vh] z-[80] flex max-h-[70vh] w-[min(40rem,calc(100vw-2rem))] -translate-x-1/2 flex-col overflow-hidden rounded-2xl border border-plum/10 bg-white text-plum shadow-[0_30px_60px_-20px_rgb(0_0_0/0.5)] outline-none">
          <Dialog.Title className="sr-only">Buscar en el panel</Dialog.Title>
          <div className="flex items-center gap-3 border-b border-plum/10 px-4">
            <IconSearch size={18} className="shrink-0 text-plum-soft" />
            <input
              autoFocus
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={alTeclear}
              placeholder="Busca un pedido, un cliente, un producto o una sección"
              aria-label="Buscar"
              aria-controls="resultados-buscador"
              aria-activedescendant={resultados[marcado] ? `res-${marcado}` : undefined}
              role="combobox"
              aria-expanded="true"
              className="campo-buscador h-14 min-w-0 flex-1 border-0 bg-transparent text-[15px] font-medium text-plum shadow-none outline-none placeholder:text-plum-soft"
            />
            {buscando && <span className="text-xs text-plum-soft">Buscando…</span>}
            <kbd className="rounded border border-plum/15 px-1.5 text-[10px] text-plum-soft">Esc</kbd>
          </div>
          <div ref={lista} id="resultados-buscador" role="listbox" aria-label="Resultados" className="min-h-0 flex-1 overflow-y-auto p-2">
            {resultados.length === 0 && !buscando && (
              <p className="px-3 py-8 text-center text-sm text-plum-soft">Nada coincide con «{texto.trim()}».</p>
            )}
            {grupos.map((g) => {
              const delGrupo = resultados.map((r, i) => ({ r, i })).filter(({ r }) => r.tipo === g.tipo);
              if (!delGrupo.length) return null;
              return (
                <div key={g.tipo} role="group" aria-label={g.titulo} className="mb-1">
                  <p className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-[0.14em] text-plum-soft">{g.titulo}</p>
                  {delGrupo.map(({ r, i }) => (
                    <button
                      key={r.id}
                      id={`res-${i}`}
                      data-indice={i}
                      type="button"
                      role="option"
                      aria-selected={i === marcado}
                      onMouseMove={() => setMarcado(i)}
                      onClick={() => ir(r)}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm ${i === marcado ? "bg-plum text-ivory" : "text-plum"}`}
                    >
                      <span className={`min-w-0 flex-1 truncate font-semibold ${r.tipo === "pedido" ? "font-mono tabular-nums" : ""}`}>{r.titulo}</span>
                      <span className={`shrink-0 truncate text-xs ${i === marcado ? "text-ivory/75" : "text-plum-soft"}`}>{r.detalle}</span>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
          <div className="flex gap-4 border-t border-plum/10 px-4 py-2 text-[11px] text-plum-soft">
            <span><kbd className="font-sans">↑ ↓</kbd> moverte</span>
            <span><kbd className="font-sans">Enter</kbd> abrir</span>
            <span><kbd className="font-sans">Esc</kbd> cerrar</span>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function normalizar(t) {
  return (t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}
