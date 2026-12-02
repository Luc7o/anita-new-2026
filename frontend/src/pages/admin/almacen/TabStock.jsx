import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../../api/client.js";
import { rutaAdmin } from "../../../lib/appMode.js";
import { useAuth } from "../../../context/AuthContext.jsx";
import { useToast } from "../../../context/ToastContext.jsx";
import { PUEDE_AJUSTAR_STOCK, PUEDE_REGISTRAR_COMPRAS, PUEDE_VER_COSTOS, PUEDE_VER_REPORTES } from "../../../roles.js";
import { ordenarTallas } from "../../../utils/tallas.js";
import ErrorCarga from "../../../components/ErrorCarga.jsx";
import ImagenOptimizada from "../../../components/ImagenOptimizada.jsx";
import Paginador from "../../../components/Paginador.jsx";
import { SkeletonFilasAdmin } from "../../../components/admin/EsqueletosAdmin.jsx";
import BarraFiltros from "../../../components/admin/BarraFiltros.jsx";
import { CAJA } from "../../../components/admin/Tarjetas.jsx";
import { IconChevronDown, IconPackage } from "../../../components/Icons.jsx";
import ModalAjusteStock from "./ModalAjusteStock.jsx";
import PanelReportesCostos from "./PanelReportesCostos.jsx";

// Qué hay y qué falta: primero lo agotado, luego lo que está por acabarse. Cada fila se abre para
// ver el stock por talla y color, y desde ahí mismo se corrige.

const POR_PAGINA = 20;
const ESTADOS = [
  { id: "agotado", titulo: "Agotados", detalle: "Sin unidades", tono: "text-peligro" },
  { id: "bajo", titulo: "Por acabarse", detalle: "En su mínimo o menos", tono: "text-aviso" },
  { id: "ok", titulo: "Con stock", detalle: "Por encima del mínimo", tono: "text-exito" },
];
const PILDORA = { agotado: "bg-peligro/10 text-peligro", bajo: "bg-aviso/15 text-aviso", ok: "bg-exito/15 text-exito" };
const ACCION = "inline-flex min-h-10 items-center rounded-full border border-plum/25 bg-[var(--admin-surface)] px-4 text-sm font-semibold text-plum transition-colors hover:border-plum";

export default function TabStock() {
  const { usuario } = useAuth();
  const puedeAjustar = PUEDE_AJUSTAR_STOCK.includes(usuario?.rol);
  const puedeComprar = PUEDE_REGISTRAR_COMPRAS.includes(usuario?.rol);
  // Quien ve la página Reportes los descarga ahí; aquí quedan para quien no entra a esa página.
  const reportesAqui = PUEDE_VER_COSTOS.includes(usuario?.rol) && !PUEDE_VER_REPORTES.includes(usuario?.rol);

  const [vista, setVista] = useState({ busqueda: "", estado: "", pagina: 1 });
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(false);
  const [ajuste, setAjuste] = useState(null); // { producto, variante }
  const turno = useRef(0); // solo vale la última respuesta si se escribe rápido

  const cargar = useCallback(async () => {
    const t = ++turno.current;
    try {
      const d = await api.adminAlmacenStock({
        pagina: vista.pagina,
        por_pagina: POR_PAGINA,
        orden: "urgencia",
        ...(vista.busqueda.trim() && { q: vista.busqueda.trim() }),
        ...(vista.estado && { estado: vista.estado }),
      });
      if (t !== turno.current) return;
      setDatos(d);
      setError(false);
    } catch {
      if (t === turno.current) setError(true);
    }
  }, [vista]);

  useEffect(() => {
    const espera = setTimeout(cargar, vista.busqueda ? 250 : 0);
    return () => clearTimeout(espera);
  }, [cargar, vista.busqueda]);

  const filtrar = (cambio) => setVista((v) => ({ ...v, pagina: 1, ...cambio }));
  const reemplazar = (nuevo) => setDatos((d) => ({ ...d, productos: d.productos.map((p) => (p.producto_id === nuevo.producto_id ? nuevo : p)) }));

  return (
    <div>
      <div role="group" aria-label="Filtrar por stock" className="grid grid-cols-3 gap-3 sm:gap-4">
        {ESTADOS.map((e) => (
          <button
            key={e.id}
            type="button"
            onClick={() => filtrar({ estado: vista.estado === e.id ? "" : e.id })}
            aria-pressed={vista.estado === e.id}
            className={`flex flex-col rounded-[14px] border bg-[var(--admin-surface)] p-4 text-left transition-colors sm:p-5 ${vista.estado === e.id ? "border-plum ring-1 ring-plum" : "border-plum/10 hover:border-plum/40"}`}
          >
            <span className="text-sm font-semibold text-plum-soft">{e.titulo}</span>
            <span className={`mt-1 text-2xl font-extrabold tabular-nums sm:text-3xl ${datos?.resumen[e.id] ? e.tono : "text-plum-soft"}`}>{datos ? datos.resumen[e.id] : "–"}</span>
            <span className="mt-1 hidden text-xs text-plum-soft sm:block">{e.detalle}</span>
          </button>
        ))}
      </div>

      <BarraFiltros
        busqueda={vista.busqueda}
        onBusqueda={(busqueda) => filtrar({ busqueda })}
        placeholder="Buscar por nombre o SKU"
        hayFiltros={Boolean(vista.busqueda || vista.estado)}
        onLimpiar={() => setVista({ busqueda: "", estado: "", pagina: 1 })}
      />

      {error ? (
        <ErrorCarga titulo="No se pudo cargar el stock" onReintentar={cargar} />
      ) : !datos ? (
        <div className={CAJA}><SkeletonFilasAdmin cantidad={8} etiqueta="Cargando stock" /></div>
      ) : datos.productos.length === 0 ? (
        <p className={`${CAJA} px-5 py-12 text-center text-sm text-plum-soft`}>
          {vista.estado === "agotado" && !vista.busqueda ? "No hay nada agotado." : vista.busqueda || vista.estado ? "Ningún producto coincide con esos filtros." : "Todavía no hay productos a la venta."}
        </p>
      ) : (
        <>
          <Paginador pagina={vista.pagina} porPagina={POR_PAGINA} total={datos.total} onCambiar={(pagina) => setVista((v) => ({ ...v, pagina }))} className="mb-2" />
          <ul className={`${CAJA} divide-y divide-plum/10`}>
            {datos.productos.map((p) => (
              <Fila key={p.producto_id} p={p} puedeAjustar={puedeAjustar} puedeComprar={puedeComprar} ajustar={(variante) => setAjuste({ producto: p, variante })} alGuardarMinimo={reemplazar} />
            ))}
          </ul>
        </>
      )}

      {reportesAqui && <PanelReportesCostos />}

      {ajuste && (
        <ModalAjusteStock
          {...ajuste}
          onCerrar={() => setAjuste(null)}
          onHecho={() => {
            setAjuste(null);
            cargar();
          }}
        />
      )}
    </div>
  );
}

function Fila({ p, puedeAjustar, puedeComprar, ajustar, alGuardarMinimo }) {
  const [abierta, setAbierta] = useState(false);
  const n = p.variantes.length;
  const sinStock = p.variantes.filter((v) => v.stock <= 0).length;
  return (
    <li className="px-4 py-3.5 sm:px-5">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="flex min-w-0 flex-[1_1_17rem] items-center gap-4">
          {p.imagen_url
            ? <ImagenOptimizada src={p.imagen_url} variante="thumb" alt="" className="h-14 w-14 shrink-0 rounded-[10px] object-cover" />
            : <span aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center rounded-[10px] bg-plum/[0.05] text-plum-soft"><IconPackage size={20} /></span>}
          <div className="min-w-0">
            <p className="truncate font-semibold text-plum" title={p.nombre}>{p.nombre}</p>
            <p className="truncate text-sm text-plum-soft">{p.categoria && `${p.categoria} · `}<span className="font-mono text-xs">{p.sku}</span></p>
            {n > 0 && (
              <button type="button" aria-expanded={abierta} onClick={() => setAbierta((v) => !v)} className="-my-1 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-berry hover:underline">
                {n} {n === 1 ? "combinación" : "combinaciones"}{sinStock > 0 && p.stock_total > 0 && `, ${sinStock} sin stock`}
                <IconChevronDown size={12} className={`transition-transform ${abierta ? "rotate-180" : ""}`} />
              </button>
            )}
          </div>
        </div>

        <span className={`w-28 shrink-0 rounded-full px-3 py-1.5 text-center text-sm font-bold tabular-nums ${PILDORA[p.estado]}`}>
          {p.estado === "agotado" ? "Agotado" : p.estado === "bajo" ? `Quedan ${p.stock_total}` : `${p.stock_total} en stock`}
        </span>

        <Minimo producto={p} puedeAjustar={puedeAjustar} alGuardar={alGuardarMinimo} />

        <div className={`ml-auto flex flex-wrap items-center gap-2 ${puedeComprar ? "lg:w-72" : ""}`}>
          <Link to={`${rutaAdmin("/almacen")}?vista=movimientos&producto_id=${p.producto_id}`} className="inline-flex min-h-10 items-center px-2 text-sm font-semibold text-plum-soft hover:text-plum">Historial</Link>
          {puedeAjustar && <button type="button" onClick={() => ajustar(n === 1 ? p.variantes[0] : null)} aria-label={`Ajustar el stock de ${p.nombre}`} className={ACCION}>Ajustar</button>}
          {puedeComprar && p.estado !== "ok" && (
            <Link to={`${rutaAdmin("/compras/nueva")}?q=${encodeURIComponent(p.sku || p.nombre)}`} aria-label={`Reponer ${p.nombre}`} className="inline-flex min-h-10 items-center rounded-full bg-plum px-4 text-sm font-semibold text-ivory transition-colors hover:bg-plum/85">Reponer</Link>
          )}
        </div>
      </div>
      {abierta && <Cuadro variantes={p.variantes} nombre={p.nombre} ajustar={puedeAjustar ? ajustar : null} />}
    </li>
  );
}

// Stock por talla (filas) y color (columnas). Tocar un número lo corrige.
function Cuadro({ variantes, nombre, ajustar }) {
  const tallas = ordenarTallas([...new Set(variantes.map((v) => v.talla).filter(Boolean))]);
  const colores = [...new Set(variantes.map((v) => v.color).filter(Boolean))];
  const numero = (v) => {
    if (!v) return <span className="text-plum-soft">–</span>;
    const tono = v.stock <= 0 ? "text-peligro" : "text-plum";
    if (!ajustar) return <b className={`tabular-nums ${tono}`}>{v.stock}</b>;
    return (
      <button type="button" onClick={() => ajustar(v)} aria-label={`Ajustar ${nombre} ${[v.talla, v.color].filter(Boolean).join(" ")}: hay ${v.stock}`} className={`h-10 w-14 rounded-[10px] border border-plum/15 font-bold tabular-nums transition-colors hover:border-plum ${tono}`}>{v.stock}</button>
    );
  };

  if (!tallas.length || !colores.length) {
    return (
      <ul className="mt-3 flex flex-wrap gap-4 rounded-[10px] bg-plum/[0.04] p-4 sm:ml-[4.5rem]">
        {(tallas.length ? tallas.map((t) => variantes.find((v) => v.talla === t)) : variantes).map((v) => (
          <li key={v.variante_id} className="grid justify-items-center gap-1 text-sm text-plum-soft">{v.talla || v.color || "Única"}{numero(v)}</li>
        ))}
      </ul>
    );
  }
  return (
    <div className="mt-3 w-fit max-w-full overflow-x-auto rounded-[10px] border border-plum/10 sm:ml-[4.5rem]">
      <table className="text-sm">
        <thead><tr><th scope="col" className="px-4 text-left">Talla</th>{colores.map((c) => <th key={c} scope="col" className="px-4 text-center">{c}</th>)}</tr></thead>
        <tbody className="divide-y divide-plum/10">
          {tallas.map((t) => (
            <tr key={t}>
              <th scope="row" className="px-4 py-1.5 text-left text-plum">{t}</th>
              {colores.map((c) => <td key={c} className="px-4 py-1.5 text-center">{numero(variantes.find((v) => v.talla === t && v.color === c))}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Con cuántas unidades se avisa que hay que reponer. Se guarda al salir del campo o con Enter.
function Minimo({ producto, puedeAjustar, alGuardar }) {
  const toast = useToast();
  const [valor, setValor] = useState(String(producto.stock_minimo));
  const [guardando, setGuardando] = useState(false);

  useEffect(() => setValor(String(producto.stock_minimo)), [producto.stock_minimo]);

  const guardar = async () => {
    const n = Number(valor);
    if (valor === "" || !Number.isInteger(n) || n < 0) {
      toast.error("El mínimo debe ser un número entero de 0 o más");
      setValor(String(producto.stock_minimo));
      return;
    }
    if (n === producto.stock_minimo) return;
    setGuardando(true);
    try {
      alGuardar(await api.adminCambiarStockMinimo(producto.producto_id, n));
      toast.success(`Te avisaremos cuando queden ${n} o menos`);
    } catch (err) {
      toast.error(err.message || "No se pudo guardar el mínimo");
      setValor(String(producto.stock_minimo));
    } finally {
      setGuardando(false);
    }
  };

  if (!puedeAjustar) return <span className="w-28 text-sm text-plum-soft">Mínimo {producto.stock_minimo}</span>;
  return (
    <label className="flex w-32 items-center gap-2 text-sm text-plum-soft" title="Con esta cantidad o menos, aparece como «por acabarse»">
      Mínimo
      <input
        type="number"
        inputMode="numeric"
        min="0"
        step="1"
        aria-label={`Stock mínimo de ${producto.nombre}`}
        value={valor}
        disabled={guardando}
        onChange={(e) => setValor(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={guardar}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        className="h-10 w-16 rounded-[10px] border border-plum/15 bg-transparent text-center font-semibold tabular-nums text-plum focus:border-plum focus:outline-hidden disabled:opacity-60"
      />
    </label>
  );
}
