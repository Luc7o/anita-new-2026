import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../api/client.js";
import { soles } from "../../formato.js";
import { rutaAdmin } from "../../lib/appMode.js";
import { PUEDE_GESTIONAR_PRODUCTOS, PUEDE_GESTIONAR_STOCK } from "../../roles.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useConfirm } from "../../components/ConfirmDialog.jsx";
import ErrorCarga from "../../components/ErrorCarga.jsx";
import ImagenOptimizada from "../../components/ImagenOptimizada.jsx";
import Paginador from "../../components/Paginador.jsx";
import BarraFiltros, { SelectFiltro } from "../../components/admin/BarraFiltros.jsx";
import { SkeletonFilasAdmin } from "../../components/admin/EsqueletosAdmin.jsx";
import { CAJA } from "../../components/admin/Tarjetas.jsx";
import { IconPackage } from "../../components/Icons.jsx";
import EtiquetasCodigo from "../../components/admin/EtiquetasCodigo.jsx";
import { esCodigoTienda, svgCodigo } from "../../utils/codigoBarras.js";
import EscanerCamara, { hayCamaraEscaner } from "../../components/admin/EscanerCamara.jsx";
import { ordenarTallas } from "../../utils/tallas.js";

// Catálogo: una fila por producto, con su foto, precio y cuánto queda. Crear y editar van en su
// propia página (AdminProductoEditar.jsx).

const POR_PAGINA = 15;
const SIN_FILTROS = { busqueda: "", categoria: "", estado: "", orden: "", pagina: 1 };
// Al volver de editar un producto se conserva la búsqueda y la página en la que estabas.
let ultimaVista = SIN_FILTROS;

function vistaInicial() {
  // ?q=… en la dirección (lo usa el buscador Ctrl + K) llega ya buscado.
  const q = new URLSearchParams(window.location.search).get("q");
  return q ? { ...SIN_FILTROS, busqueda: q } : ultimaVista;
}

export default function AdminProductos() {
  const { usuario } = useAuth();
  const toast = useToast();
  const confirmar = useConfirm();
  const navigate = useNavigate();
  // Super admin y administrativo gestionan todo; almacén solo el stock; ventas solo consulta.
  const puedeGestionar = PUEDE_GESTIONAR_PRODUCTOS.includes(usuario?.rol);
  const puedeEditar = PUEDE_GESTIONAR_STOCK.includes(usuario?.rol);

  const [vista, setVista] = useState(vistaInicial);
  const [productos, setProductos] = useState(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState(false);
  const [categorias, setCategorias] = useState([]);
  const turno = useRef(0); // solo vale la última respuesta si se escribe rápido
  const [camara, setCamara] = useState(false);
  const [estadoCamara, setEstadoCamara] = useState(null);

  // Cambiar un filtro vuelve a la primera página.
  const filtrar = (cambio) => setVista((v) => ({ ...v, pagina: 1, ...cambio }));

  const cargar = useCallback(async () => {
    const t = ++turno.current;
    try {
      const d = await api.adminProductos({
        pagina: vista.pagina,
        por_pagina: POR_PAGINA,
        ...(vista.busqueda.trim() && { q: vista.busqueda.trim() }),
        ...(vista.categoria && { categoria: vista.categoria }),
        ...(vista.estado && { activo: vista.estado }),
        ...(vista.orden && { orden: vista.orden }),
      });
      if (t !== turno.current) return;
      setProductos(d.productos);
      setTotal(d.total);
      setError(false);
    } catch {
      if (t === turno.current) setError(true);
    }
  }, [vista]);

  // Un código de etiqueta de la tienda (escaneado con la cámara, con el lector o escrito en el
  // buscador) abre directo ese producto.
  const abrirPorCodigo = useCallback(async (codigo) => {
    try {
      const r = await api.adminProductoPorCodigo(codigo);
      const detalle = [r.talla, r.color].filter(Boolean).join(" · ");
      setCamara(false);
      setEstadoCamara(null);
      setVista((v) => ({ ...v, busqueda: "" }));
      if (detalle) toast.success(`${r.producto.nombre}: ${detalle} (stock ${r.stock})`);
      navigate(rutaAdmin(`/productos/${r.producto.id}`));
    } catch (err) {
      setEstadoCamara({ texto: err.status === 404 ? `El código ${codigo} no es de ningún producto de la tienda.` : err.message || "No se pudo leer el código.", bien: false });
      return false;
    }
    return true;
  }, [navigate, toast]);

  useEffect(() => {
    ultimaVista = vista;
    const codigo = vista.busqueda.trim();
    if (esCodigoTienda(codigo)) {
      abrirPorCodigo(codigo).then((ok) => { if (!ok) toast.error(`El código ${codigo} no es de ningún producto de la tienda.`); });
      return undefined;
    }
    const espera = setTimeout(cargar, vista.busqueda ? 200 : 0);
    return () => clearTimeout(espera);
  }, [cargar, vista, abrirPorCodigo, toast]);

  useEffect(() => {
    api.adminCategorias().then(setCategorias).catch(() => {});
  }, []);

  // Mostrar u ocultar en la tienda (no se borra: los pedidos anteriores lo siguen necesitando).
  const alternarActivo = async (p) => {
    if (p.activo) {
      const ok = await confirmar({
        title: `¿Ocultar «${p.nombre}»?`,
        message: "Ya no se verá en la tienda. Puedes volver a mostrarlo cuando quieras.",
        confirmText: "Ocultar",
      });
      if (!ok) return;
    }
    try {
      await api.adminCambiarActivoProducto(p.id, !p.activo);
      toast.success(p.activo ? "Producto oculto" : "Producto visible en la tienda");
      cargar();
    } catch (err) {
      toast.error(err.message || "No se pudo cambiar el producto");
    }
  };

  const hayFiltros = Boolean(vista.busqueda || vista.categoria || vista.estado || vista.orden);
  const props = { puedeGestionar, puedeEditar, alternarActivo, abrir: (p) => navigate(rutaAdmin(`/productos/${p.id}`)) };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-plum">Productos</h1>
          <p className="mt-0.5 text-sm text-plum-soft">Lo que vendes: precio, stock y si se ve en la tienda.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        {hayCamaraEscaner() && (
          <button type="button" onClick={() => { setEstadoCamara(null); setCamara(true); }} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-plum/25 bg-[var(--admin-surface)] px-5 text-sm font-semibold text-plum transition-colors hover:border-plum">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M3 5v14M7 5v14M10 5v14M14 5v14M17 5v14M21 5v14" /></svg>
            Escanear
          </button>
        )}
        {puedeGestionar && (
          <Link to={rutaAdmin("/productos/nuevo")} className="inline-flex min-h-11 items-center rounded-full bg-plum px-6 text-sm font-semibold text-ivory transition-colors hover:bg-plum/85">
            Nuevo producto
          </Link>
        )}
        </div>
      </div>
      {camara && (
        <EscanerCamara
          continuo
          onClose={() => setCamara(false)}
          alLeer={abrirPorCodigo}
          estado={estadoCamara}
          ayuda="Pon el código de la etiqueta dentro del recuadro y se abre ese producto."
        />
      )}

      <BarraFiltros
        busqueda={vista.busqueda}
        onBusqueda={(v) => filtrar({ busqueda: v })}
        placeholder="Buscar por nombre, SKU o código de barras"
        hayFiltros={hayFiltros}
        onLimpiar={() => setVista(SIN_FILTROS)}
      >
        <SelectFiltro etiqueta="Categoría" value={vista.categoria} onChange={(v) => filtrar({ categoria: v })}>
          <option value="">Categoría: Todas</option>
          {categorias.map((c) => <option key={c.id} value={c.slug}>{c.nombre}</option>)}
        </SelectFiltro>
        <SelectFiltro etiqueta="En la tienda" value={vista.estado} onChange={(v) => filtrar({ estado: v })}>
          <option value="">Visibles y ocultos</option>
          <option value="true">Solo visibles</option>
          <option value="false">Solo ocultos</option>
        </SelectFiltro>
        <SelectFiltro etiqueta="Ordenar" value={vista.orden} onChange={(v) => filtrar({ orden: v })}>
          <option value="">Ordenar: Más recientes</option>
          <option value="nombre">Nombre (A-Z)</option>
          <option value="precio_asc">Precio: menor a mayor</option>
          <option value="precio_desc">Precio: mayor a menor</option>
        </SelectFiltro>
      </BarraFiltros>

      {error ? (
        <ErrorCarga titulo="No se pudieron cargar los productos" onReintentar={cargar} />
      ) : !productos ? (
        <div className={CAJA}><SkeletonFilasAdmin cantidad={8} etiqueta="Cargando productos" /></div>
      ) : productos.length === 0 ? (
        <div className={`${CAJA} px-5 py-12 text-center text-sm text-plum-soft`}>
          {hayFiltros ? "Ningún producto coincide con esos filtros." : "Todavía no tienes productos."}
        </div>
      ) : (
        <>
          <Paginador pagina={vista.pagina} porPagina={POR_PAGINA} total={total} onCambiar={(n) => setVista((v) => ({ ...v, pagina: n }))} className="mb-2" />
          <ul className={`${CAJA} divide-y divide-plum/10`}>
            {productos.map((p) => <Fila key={p.id} p={p} {...props} />)}
          </ul>
        </>
      )}
    </div>
  );
}

// Las etiquetas del producto: una por talla y color, o la única si no tiene.
function etiquetasDe(p) {
  const precio = p.precio_final;
  if (!p.usa_variantes) return p.codigo_barras ? [{ codigo: p.codigo_barras, nombre: p.nombre, detalle: "", precio, cantidad: p.stock }] : [];
  const orden = ordenarTallas([...new Set(p.variantes.map((v) => v.talla).filter(Boolean))]);
  return [...p.variantes]
    .sort((a, b) => orden.indexOf(a.talla) - orden.indexOf(b.talla) || (a.color || "").localeCompare(b.color || ""))
    .map((v) => ({ codigo: v.codigo_barras, nombre: p.nombre, detalle: [v.talla, v.color].filter(Boolean).join(" · "), precio, cantidad: v.stock }));
}

// El código de barras en la fila: el de verdad si es uno solo; si hay varias tallas o colores,
// el primero con cuántos son. Al tocarlo se ven todos y se imprimen.
function CodigoFila({ p }) {
  const [abierto, setAbierto] = useState(false);
  const etiquetas = etiquetasDe(p);
  if (!etiquetas.length) return <div className="hidden w-36 md:block" />;
  const varios = etiquetas.length > 1;
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        title="Ver e imprimir códigos de barras"
        aria-label={`Códigos de barras de ${p.nombre}`}
        className="relative z-10 block w-36 rounded-[8px] bg-[#fff] px-2.5 pb-1 pt-2 text-left ring-1 ring-plum/10 transition-shadow hover:ring-plum/40"
      >
        <span aria-hidden="true" className="block [&_svg]:block [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svgCodigo(etiquetas[0].codigo, { alto: 34 }) }} />
        {varios && <span className="mt-0.5 block text-center text-[11px] font-semibold text-[#3d3340]">{etiquetas.length} códigos · ver todos</span>}
      </button>
      {abierto && <EtiquetasCodigo etiquetas={etiquetas} onClose={() => setAbierto(false)} />}
    </>
  );
}

function Fila({ p, puedeGestionar, puedeEditar, alternarActivo, abrir }) {
  const agotadas = p.usa_variantes ? p.variantes.filter((v) => v.stock <= 0).length : 0;
  return (
    <li className="relative flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3 transition-colors hover:bg-plum/[0.03] sm:px-5">
      <div className="flex min-w-0 flex-[1_1_17rem] items-center gap-4">
        {p.imagen_url
          ? <ImagenOptimizada src={p.imagen_url} variante="thumb" alt="" className={`h-14 w-14 shrink-0 rounded-[10px] object-cover ${p.activo ? "" : "opacity-50 grayscale"}`} />
          : <span aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center rounded-[10px] bg-plum/[0.05] text-plum-soft"><IconPackage size={20} /></span>}
        <div className="min-w-0">
          <p className="flex items-center gap-2">
            {/* El enlace cubre toda la fila; los botones de la derecha quedan por encima. */}
            {puedeEditar ? (
              <Link to={rutaAdmin(`/productos/${p.id}`)} title={p.nombre} className="truncate font-semibold text-plum after:absolute after:inset-0">{p.nombre}</Link>
            ) : <span title={p.nombre} className="truncate font-semibold text-plum">{p.nombre}</span>}
            {!p.activo && <span className="shrink-0 rounded-full bg-plum/10 px-2 py-0.5 text-xs font-semibold text-plum-soft">Oculto</span>}
          </p>
          <p className="truncate text-sm text-plum-soft">{p.categoria_nombre || "Sin categoría"} · <span className="font-mono text-xs">{p.sku}</span></p>
        </div>
      </div>

      <div className="w-28 text-sm sm:text-right">
        <b className="tabular-nums text-plum">{soles(p.precio_final)}</b>
        {p.tiene_oferta && <span className="block text-xs text-plum-soft"><s>{soles(p.precio)}</s> -{p.descuento_porcentaje}%</span>}
      </div>

      <div className="w-40 text-sm">
        <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${{ agotado: "bg-peligro/10 text-peligro", bajo: "bg-aviso/15 text-aviso", ok: "bg-exito/15 text-exito" }[p.estado_stock]}`}>
          {p.estado_stock === "agotado" ? "Agotado" : p.estado_stock === "bajo" ? `Quedan ${p.stock}` : `${p.stock} en stock`}
        </span>
        {p.stock > 0 && agotadas > 0 && <span className="mt-1 block text-xs text-plum-soft">{agotadas} de {p.variantes.length} combinaciones agotadas</span>}
      </div>

      <div className="ml-auto"><CodigoFila p={p} /></div>

      {puedeEditar && (
        <div className="relative z-10 flex items-center gap-1">
          {puedeGestionar && <button type="button" onClick={() => alternarActivo(p)} aria-label={`${p.activo ? "Ocultar" : "Mostrar"} ${p.nombre}`} className="min-h-10 w-20 text-sm font-semibold text-plum-soft hover:text-plum">{p.activo ? "Ocultar" : "Mostrar"}</button>}
          <button type="button" onClick={() => abrir(p)} aria-label={`Editar ${p.nombre}`} className="min-h-10 rounded-full border border-plum/25 bg-[var(--admin-surface)] px-4 text-sm font-semibold text-plum transition-colors hover:border-plum">{puedeGestionar ? "Editar" : "Stock"}</button>
        </div>
      )}
    </li>
  );
}
