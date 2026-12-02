import React, { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../../api/client.js";
import { useAuth } from "../../../context/AuthContext.jsx";
import { useConfirm } from "../../../components/ConfirmDialog.jsx";
import { useToast } from "../../../context/ToastContext.jsx";
import { PUEDE_AJUSTAR_STOCK } from "../../../roles.js";
import Paginador from "../../../components/Paginador.jsx";
import Spinner from "../../../components/Spinner.jsx";
import { SkeletonFilasAdmin } from "../../../components/admin/EsqueletosAdmin.jsx";
import BarraFiltros from "../../../components/admin/BarraFiltros.jsx";
import { textoVariante } from "../../../utils/tallas.js";
import ErrorCarga from "../../../components/ErrorCarga.jsx";
import ImagenOptimizada from "../../../components/ImagenOptimizada.jsx";
import { CAJA } from "../../../components/admin/Tarjetas.jsx";
import { IconPackage } from "../../../components/Icons.jsx";

const POR_PAGINA = 10;

const claveLinea = (productoId, varianteId) => `${productoId}-${varianteId || 0}`;

// El conteo a medias se guarda en este navegador: contar una bodega toma rato y se puede cerrar la
// página, quedarse sin batería o ir a otra sección sin perder lo avanzado.
const claveGuardada = (usuarioId) => `anita-conteo-${usuarioId || "x"}`;
function leerGuardado(usuarioId) {
  try {
    const g = JSON.parse(localStorage.getItem(claveGuardada(usuarioId)));
    return g?.conteo && Object.keys(g.conteo).length ? g : null;
  } catch {
    return null;
  }
}

/**
 * Inventario físico: cuentas lo que hay en la bodega y el sistema ajusta las diferencias.
 * Lo contado se conserva aunque cambies de página o busques otro producto.
 */
export default function TabInventarioFisico() {
  const toast = useToast();
  const confirmar = useConfirm();
  const { usuario } = useAuth();
  const puedeAjustar = PUEDE_AJUSTAR_STOCK.includes(usuario?.rol);

  const [busqueda, setBusqueda] = useState("");
  const [busquedaAplicada, setBusquedaAplicada] = useState("");
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState({ productos: [], total: 0 });
  const [cargando, setCargando] = useState(true);
  const [recarga, setRecarga] = useState(0);
  const pedido = useRef(0);

  // clave -> { producto_id, variante_id, nombre, esperado, contado (texto) }
  const [retomado, setRetomado] = useState(() => leerGuardado(usuario?.id)); // conteo de otra visita
  const [conteo, setConteo] = useState(retomado?.conteo || {});
  const [nota, setNota] = useState(retomado?.nota || "");
  const [error, setError] = useState(false);

  useEffect(() => {
    try {
      const clave = claveGuardada(usuario?.id);
      if (Object.keys(conteo).length) localStorage.setItem(clave, JSON.stringify({ conteo, nota, fecha: new Date().toISOString() }));
      else localStorage.removeItem(clave);
    } catch { /* sin almacenamiento: el conteo sigue en memoria */ }
  }, [conteo, nota, usuario?.id]);

  const borrarConteo = async () => {
    const ok = await confirmar({ title: "¿Borrar lo que contaste?", message: `Se perderán ${lineas.length} ${lineas.length === 1 ? "cantidad anotada" : "cantidades anotadas"}. El stock no cambia.`, tone: "danger", confirmText: "Borrar conteo" });
    if (!ok) return;
    setConteo({});
    setNota("");
    setRetomado(null);
  };
  const [aplicando, setAplicando] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setBusquedaAplicada(busqueda.trim()), 300);
    return () => clearTimeout(t);
  }, [busqueda]);

  useEffect(() => {
    const numero = ++pedido.current;
    setCargando(true);
    const params = { pagina, por_pagina: POR_PAGINA };
    if (busquedaAplicada) params.q = busquedaAplicada;
    api
      .adminAlmacenStock(params)
      .then((r) => {
        if (numero === pedido.current) {
          setDatos(r);
          setError(false);
        }
      })
      .catch(() => {
        if (numero === pedido.current) setError(true);
      })
      .finally(() => {
        if (numero === pedido.current) setCargando(false);
      });
  }, [pagina, busquedaAplicada, recarga]);

  const contar = (linea, valor) => {
    const key = claveLinea(linea.producto_id, linea.variante_id);
    setConteo((c) => {
      if (valor === "") {
        const { [key]: _quitada, ...resto } = c;
        return resto;
      }
      // "esperado" es el stock que el sistema decía al empezar a contar esta línea; se conserva.
      const previo = c[key];
      return { ...c, [key]: { ...linea, esperado: previo ? previo.esperado : linea.esperado, contado: valor } };
    });
  };

  const lineas = useMemo(() => Object.values(conteo), [conteo]);
  const invalidas = lineas.filter((l) => !Number.isInteger(Number(l.contado)) || Number(l.contado) < 0);
  const conDiferencia = lineas.filter((l) => !invalidas.includes(l) && Number(l.contado) !== l.esperado);

  const aplicar = async () => {
    if (invalidas.length > 0) return toast.error("Hay cantidades contadas que no son válidas (deben ser enteros de 0 o más).");
    if (conDiferencia.length === 0) return toast.info("Todo lo que contaste coincide con el sistema. No hay nada que ajustar.");
    const ok = await confirmar({
      title: `¿Corregir el stock de ${conDiferencia.length} ${conDiferencia.length === 1 ? "cantidad" : "cantidades"}?`,
      message: "Cada corrección queda en el historial con tu nombre. Si te equivocas, tendrás que ajustarla a mano.",
      confirmText: "Aplicar conteo",
    });
    if (!ok) return;
    setAplicando(true);
    try {
      const r = await api.adminInventarioFisico({
        nota: nota.trim() || null,
        lineas: lineas.map((l) => ({
          producto_id: l.producto_id,
          variante_id: l.variante_id,
          esperado: l.esperado,
          contado: Number(l.contado),
        })),
      });
      toast.success(`Conteo aplicado: ${r.ajustados} ${r.ajustados === 1 ? "cantidad corregida" : "cantidades corregidas"}`);
      setConteo({});
      setNota("");
      setRetomado(null);
      setRecarga((n) => n + 1);
    } catch (err) {
      toast.error(err.message || "No se pudo aplicar el conteo");
    } finally {
      setAplicando(false);
    }
  };

  if (!puedeAjustar) {
    return <p className="glass rounded-2xl p-6 text-plum-soft">No tienes permiso para aplicar un inventario físico.</p>;
  }

  const filaLinea = (producto, variante) => {
    const linea = {
      producto_id: producto.producto_id,
      variante_id: variante ? variante.variante_id : null,
      nombre: variante ? `${producto.nombre} (${textoVariante(variante)})` : producto.nombre,
      esperado: variante ? variante.stock : producto.stock_total,
    };
    const key = claveLinea(linea.producto_id, linea.variante_id);
    const guardada = conteo[key];
    const valor = guardada ? guardada.contado : "";
    const esperado = guardada ? guardada.esperado : linea.esperado;
    const n = Number(valor);
    const diferencia = valor !== "" && Number.isInteger(n) && n >= 0 ? n - esperado : null;

    const tono = diferencia == null ? "border-plum/15" : diferencia === 0 ? "border-exito/50 bg-exito/[0.06]" : "border-aviso/60 bg-aviso/[0.08]";
    return (
      <label key={key} className={`flex w-full items-center gap-3 rounded-[10px] border px-3 py-2 transition-colors sm:w-60 ${tono}`}>
        <span className="min-w-0 flex-1 text-sm">
          <span className="block truncate font-semibold text-plum">{variante ? textoVariante(variante) || "Única" : "Unidades"}</span>
          <span className="text-xs text-plum-soft" aria-live="polite">
            Sistema: {esperado}
            {diferencia != null && diferencia !== 0 && <b className={diferencia < 0 ? "text-peligro" : "text-exito"}> ({diferencia > 0 ? "sobran" : "faltan"} {Math.abs(diferencia)})</b>}
          </span>
        </span>
        <input
          type="number"
          inputMode="numeric"
          min="0"
          step="1"
          placeholder="–"
          value={valor}
          onChange={(e) => contar(linea, e.target.value)}
          aria-label={`Cantidad contada de ${linea.nombre}`}
          className="h-11 w-16 shrink-0 rounded-[10px] border border-plum/20 bg-[var(--admin-surface)] text-center text-base font-bold tabular-nums text-plum focus:border-plum focus:outline-hidden"
        />
      </label>
    );
  };

  return (
    <div>
      <p className="max-w-3xl text-sm text-plum-soft">
        Cuenta lo que hay y anótalo. Lo que dejes vacío no cambia. Al terminar, aplica el conteo y se corrigen solo las diferencias; si se vendió algo mientras contabas, esa venta se respeta.
      </p>
      {retomado && lineas.length > 0 && (
        <p className="mt-4 rounded-[10px] bg-info/10 px-4 py-3 text-sm text-info">
          Retomaste el conteo que dejaste el {new Date(retomado.fecha).toLocaleString("es-PE", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}
        </p>
      )}

      <BarraFiltros
        busqueda={busqueda}
        onBusqueda={(v) => { setBusqueda(v); setPagina(1); }}
        placeholder="Buscar por nombre o SKU"
        hayFiltros={Boolean(busqueda)}
        onLimpiar={() => { setBusqueda(""); setBusquedaAplicada(""); setPagina(1); }}
      />

      {error ? (
        <ErrorCarga titulo="No se pudieron cargar los productos" onReintentar={() => setRecarga((n) => n + 1)} />
      ) : cargando && datos.productos.length === 0 ? (
        <div className={CAJA}><SkeletonFilasAdmin etiqueta="Cargando productos" /></div>
      ) : datos.productos.length === 0 ? (
        <p className={`${CAJA} px-5 py-12 text-center text-sm text-plum-soft`}>No hay productos con esa búsqueda.</p>
      ) : (
        <>
          <Paginador pagina={pagina} porPagina={POR_PAGINA} total={datos.total} onCambiar={setPagina} className="mb-2" />
          <ul className={`${CAJA} divide-y divide-plum/10 transition-opacity ${cargando ? "opacity-50" : ""}`}>
            {datos.productos.map((p) => (
              <li key={p.producto_id} className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-3 px-4 py-4 sm:px-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
                <div className="flex min-w-0 items-center gap-4 self-start">
                  {p.imagen_url
                    ? <ImagenOptimizada src={p.imagen_url} variante="thumb" alt="" className="h-14 w-14 shrink-0 rounded-[10px] object-cover" />
                    : <span aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center rounded-[10px] bg-plum/[0.05] text-plum-soft"><IconPackage size={20} /></span>}
                  <div className="min-w-0">
                    <p className="line-clamp-2 font-semibold text-plum">{p.nombre}</p>
                    <p className="font-mono text-xs text-plum-soft">{p.sku}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">{p.variantes.length > 0 ? p.variantes.map((v) => filaLinea(p, v)) : filaLinea(p, null)}</div>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className={`${CAJA} sticky bottom-4 z-20 mt-4 flex flex-wrap items-center gap-3 p-4 !shadow-lg`}>
        <p className="min-w-0 flex-[1_1_12rem] text-sm text-plum-soft" aria-live="polite">
          {lineas.length === 0 ? "Todavía no anotaste nada." : (
            <>
              <b className="text-plum">{lineas.length}</b> {lineas.length === 1 ? "anotada" : "anotadas"}, <b className="text-plum">{conDiferencia.length}</b> con diferencia
              {invalidas.length > 0 && <b className="text-peligro">, {invalidas.length} por corregir</b>}
            </>
          )}
        </p>
        {lineas.length > 0 && (
          <>
            <input value={nota} maxLength={150} onChange={(e) => setNota(e.target.value)} aria-label="Nota del conteo (opcional)" placeholder="Nota (opcional)" className="h-11 min-w-0 flex-[1_1_9rem] rounded-full border border-plum/15 bg-transparent px-4 text-sm text-plum placeholder:text-plum-soft focus:border-plum focus:outline-hidden sm:flex-none" />
            <button type="button" onClick={borrarConteo} className="min-h-11 px-2 text-sm font-semibold text-plum-soft hover:text-peligro">Borrar</button>
          </>
        )}
        <button type="button" onClick={aplicar} disabled={aplicando || lineas.length === 0} className="min-h-11 rounded-full bg-plum px-6 text-sm font-semibold text-ivory transition-colors hover:bg-plum/85 disabled:opacity-40">
          {aplicando ? <><Spinner />Aplicando...</> : "Aplicar conteo"}
        </button>
      </div>
    </div>
  );
}
