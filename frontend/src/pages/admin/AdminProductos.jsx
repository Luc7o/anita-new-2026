import { useConfirm } from "../../components/ConfirmDialog.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import Spinner from "../../components/Spinner.jsx";
import { SkeletonFilasAdmin } from "../../components/admin/EsqueletosAdmin.jsx";
import React, { useEffect, useState } from "react";
import { api } from "../../api/client.js";
import ImagenOptimizada from "../../components/ImagenOptimizada.jsx";
import BarraFiltros, { SelectFiltro } from "../../components/admin/BarraFiltros.jsx";
import { IconUpload, IconClose, IconEdit, IconEye, IconEyeOff } from "../../components/Icons.jsx";
import { useFocusTrap } from "../../hooks/useFocusTrap.js";
import Paginador from "../../components/Paginador.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { PUEDE_GESTIONAR_PRODUCTOS, PUEDE_GESTIONAR_STOCK } from "../../roles.js";

const MINIMO_IMAGENES = 4;

const GENEROS = [
  { valor: "mujer", etiqueta: "Mujer" },
  { valor: "hombre", etiqueta: "Hombre" },
  { valor: "unisex", etiqueta: "Unisex" },
  { valor: "nina", etiqueta: "Niña" },
  { valor: "nino", etiqueta: "Niño" },
];

const VACIO = {
  nombre: "", descripcion: "", precio: "", precio_oferta: "", stock: 0,
  sku: "", categoria_id: "", genero: "", tallas: "", colores: "",
  destacado: false, es_nuevo: true, activo: true,
};

function parsearLista(texto) {
  return texto ? texto.split(",").map((t) => t.trim()).filter(Boolean) : [];
}

// Calcula qué combinaciones de talla/color debería tener el producto (igual que el backend)
function calcularCombos(tallas, colores) {
  if (tallas.length && colores.length) {
    const combos = [];
    for (const t of tallas) for (const c of colores) combos.push({ talla: t, color: c });
    return combos;
  }
  if (tallas.length) return tallas.map((t) => ({ talla: t, color: null }));
  if (colores.length) return colores.map((c) => ({ talla: null, color: c }));
  return [];
}

function claveCombo(talla, color) {
  return `${talla || ""}||${color || ""}`;
}

export default function AdminProductos() {
  const { usuario } = useAuth();
  // Super admin y administrativo gestionan todo; almacén solo puede tocar el stock
  // (stock, tallas, colores y variantes); ventas solo consulta.
  const puedeGestionar = PUEDE_GESTIONAR_PRODUCTOS.includes(usuario?.rol);
  const puedeEditarStock = PUEDE_GESTIONAR_STOCK.includes(usuario?.rol);
  const soloStock = puedeEditarStock && !puedeGestionar;
  const toast = useToast();
  const confirmar = useConfirm();
  const [productos, setProductos] = useState([]);
  const [cargandoLista, setCargandoLista] = useState(true);
  const [categorias, setCategorias] = useState([]);
  const [form, setForm] = useState(VACIO);
  const [imagenes, setImagenes] = useState([]); // [{ url, color }]
  const [stockVariantes, setStockVariantes] = useState({}); // { "talla||color": stock }
  // Stock al abrir el formulario de edición: { simple, combos: { "talla||color": stock } }
  const [stockOriginal, setStockOriginal] = useState(null);
  const [editandoId, setEditandoId] = useState(null);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [subiendoImagen, setSubiendoImagen] = useState(false);
  // ?q=… en la dirección (lo usa el buscador Ctrl + K para abrir un producto) llega ya buscado.
  const [busqueda, setBusqueda] = useState(() => new URLSearchParams(window.location.search).get("q") || "");
  const [filtroCategoria, setFiltroCategoria] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("");
  const [orden, setOrden] = useState("");
  const [pagina, setPagina] = useState(1);
  const [meta, setMeta] = useState({ total: 0, paginas: 1 });

  const refDialogo = useFocusTrap(mostrarForm, () => setMostrarForm(false));

  const cargarProductos = () => {
    const params = { pagina, por_pagina: 10 };
    if (busqueda) params.q = busqueda;
    if (filtroCategoria) params.categoria = filtroCategoria;
    if (filtroEstado) params.activo = filtroEstado;
    if (orden) params.orden = orden;
    return api.adminProductos(params).then((data) => {
      setProductos(data.productos);
      setMeta({ total: data.total, paginas: data.paginas });
    });
  };

  useEffect(() => {
    cargarProductos().finally(() => setCargandoLista(false));
    api.adminCategorias().then(setCategorias);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busqueda, filtroCategoria, filtroEstado, orden, pagina]);

  const actualizarCampo = (campo) => (e) => {
    const valor = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm({ ...form, [campo]: valor });
  };

  const tallasActuales = parsearLista(form.tallas);
  const coloresActuales = parsearLista(form.colores);
  const combosActuales = calcularCombos(tallasActuales, coloresActuales);
  const usaVariantes = combosActuales.length > 0;

  const actualizarStockVariante = (talla, color, valor) => {
    setStockVariantes((prev) => ({
      ...prev,
      [claveCombo(talla, color)]: Math.max(0, parseInt(valor, 10) || 0),
    }));
  };

  const coloresDisponibles = coloresActuales;

  const nuevoProducto = () => {
    setEditandoId(null);
    setForm({ ...VACIO, categoria_id: categorias[0]?.id || "" });
    setImagenes([]);
    setStockVariantes({});
    setStockOriginal(null);
    setMostrarForm(true);
  };

  const editar = async (p) => {
    setEditandoId(p.id);
    setForm({
      nombre: p.nombre,
      descripcion: p.descripcion || "",
      precio: p.precio,
      precio_oferta: p.precio_oferta || "",
      stock: p.stock,
      sku: p.sku || "",
      categoria_id: categorias.find((c) => c.slug === p.categoria)?.id || "",
      genero: p.genero || "",
      tallas: (p.tallas || []).join(", "),
      colores: (p.colores || []).join(", "),
      destacado: p.destacado,
      es_nuevo: p.es_nuevo,
      activo: p.activo,
    });
    // Traemos el detalle completo para tener imágenes y stock por variante
    const detalle = await api.adminProducto(p.id);
    setImagenes((detalle.imagenes || []).map((img) => ({ url: img.url, color: img.color || "" })));

    const mapaStock = {};
    (detalle.variantes || []).forEach((v) => {
      mapaStock[claveCombo(v.talla, v.color)] = v.stock;
    });
    setStockVariantes(mapaStock);
    // El stock que vio el admin al abrir el formulario. Al guardar se manda junto al nuevo:
    // el servidor aplica solo la DIFERENCIA, así no se pierden las ventas hechas mientras
    // el formulario estaba abierto.
    setStockOriginal({ simple: detalle.stock, combos: { ...mapaStock } });
    setForm((f) => ({ ...f, stock: detalle.stock }));
    setMostrarForm(true);
  };

  const subirImagen = async (e) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;

    setSubiendoImagen(true);
    setError("");
    try {
      const { url } = await api.adminSubirImagenProducto(archivo);
      setImagenes((imgs) => [...imgs, { url, color: "" }]);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubiendoImagen(false);
      e.target.value = "";
    }
  };

  const quitarImagen = (index) => {
    setImagenes((imgs) => imgs.filter((_, i) => i !== index));
  };

  const asignarColorImagen = (index, color) => {
    setImagenes((imgs) => imgs.map((img, i) => (i === index ? { ...img, color } : img)));
  };

  const guardar = async (e) => {
    e.preventDefault();
    setError("");

    if (!soloStock && imagenes.length < MINIMO_IMAGENES) {
      setError(`Sube al menos ${MINIMO_IMAGENES} imágenes del producto (llevas ${imagenes.length}).`);
      return;
    }

    setGuardando(true);
    // El SKU lo genera el backend: nunca se manda desde el formulario.
    const { sku: _skuGeneradoPorElServidor, ...datosForm } = form;
    const payloadCompleto = {
      ...datosForm,
      precio: parseFloat(form.precio),
      precio_oferta: form.precio_oferta ? parseFloat(form.precio_oferta) : null,
      stock: usaVariantes ? 0 : parseInt(form.stock, 10) || 0,
      categoria_id: parseInt(form.categoria_id, 10),
      tallas: tallasActuales,
      colores: coloresActuales,
      imagenes: imagenes.map((img) => ({ url: img.url, color: img.color || null })),
      variantes: usaVariantes
        ? combosActuales.map((combo) => {
            const clave = claveCombo(combo.talla, combo.color);
            const original = stockOriginal?.combos?.[clave];
            return {
              talla: combo.talla,
              color: combo.color,
              stock: stockVariantes[clave] || 0,
              ...(original !== undefined ? { stock_original: original } : {}),
            };
          })
        : [],
      ...(editandoId && !usaVariantes && stockOriginal?.simple !== undefined
        ? { stock_original: stockOriginal.simple }
        : {}),
    };
    // Almacén solo puede enviar los campos de stock: el servidor rechaza cualquier otro.
    const payload = soloStock
      ? {
          stock: payloadCompleto.stock,
          ...(payloadCompleto.stock_original !== undefined ? { stock_original: payloadCompleto.stock_original } : {}),
          tallas: payloadCompleto.tallas,
          colores: payloadCompleto.colores,
          variantes: payloadCompleto.variantes,
        }
      : payloadCompleto;

    try {
      if (editandoId) {
        await api.adminActualizarProducto(editandoId, payload);
      } else {
        await api.adminCrearProducto(payload);
      }
      toast.success(editandoId ? "Producto actualizado" : "Producto creado");
      setMostrarForm(false);
      cargarProductos();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  // Activa o desactiva el producto (no se borra: los pedidos históricos lo siguen necesitando).
  const alternarActivo = async (p) => {
    if (p.activo) {
      const ok = await confirmar({
        title: `¿Desactivar "${p.nombre}"?`,
        message: "Ya no se mostrará en la tienda. Podrás activarlo de nuevo cuando quieras.",
        tone: "danger",
        confirmText: "Desactivar",
      });
      if (!ok) return;
    }
    try {
      await api.adminCambiarActivoProducto(p.id, !p.activo);
      toast.success(p.activo ? "Producto desactivado" : "Producto activado");
      cargarProductos();
    } catch (err) {
      toast.error(err.message || "No se pudo cambiar el estado del producto");
    }
  };

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <p className="ceja">Catálogo</p>
          <h1 className="titulo-revista mt-2 text-4xl sm:text-5xl text-plum">Productos</h1>
          <p className="mt-2 text-sm text-plum-soft">Catálogo de la tienda: precios, stock y estado de cada producto.</p>
        </div>
        {puedeGestionar && (
          <button
            onClick={nuevoProducto}
            className="rounded-[10px] bg-berry px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-berry-dark"
          >
            + Nuevo producto
          </button>
        )}
      </div>

      <BarraFiltros
        busqueda={busqueda}
        onBusqueda={(v) => { setBusqueda(v); setPagina(1); }}
        placeholder="Buscar por nombre o SKU"
        hayFiltros={Boolean(busqueda || filtroCategoria || filtroEstado || orden)}
        onLimpiar={() => { setBusqueda(""); setFiltroCategoria(""); setFiltroEstado(""); setOrden(""); setPagina(1); }}
      >
        <SelectFiltro etiqueta="Categoría" value={filtroCategoria} onChange={(v) => { setFiltroCategoria(v); setPagina(1); }}>
          <option value="">Categoría: Todas</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.slug}>{c.nombre}</option>
          ))}
        </SelectFiltro>
        <SelectFiltro etiqueta="Estado" value={filtroEstado} onChange={(v) => { setFiltroEstado(v); setPagina(1); }}>
          <option value="">Estado: Todos</option>
          <option value="true">Activo</option>
          <option value="false">Inactivo</option>
        </SelectFiltro>
        <SelectFiltro etiqueta="Ordenar" value={orden} onChange={(v) => { setOrden(v); setPagina(1); }}>
          <option value="">Ordenar: Más recientes</option>
          <option value="nombre">Nombre (A-Z)</option>
          <option value="precio_asc">Precio: menor a mayor</option>
          <option value="precio_desc">Precio: mayor a menor</option>
        </SelectFiltro>
      </BarraFiltros>

      <Paginador pagina={pagina} porPagina={10} total={meta.total} onCambiar={setPagina} className="mb-2" />
      <div className="glass hidden overflow-x-auto rounded-2xl md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-white text-xs uppercase tracking-wide text-plum-soft">
            <tr>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3"></th>
              <th className="px-4 py-3">Producto</th>
              <th className="px-4 py-3">Categoría</th>
              <th className="px-4 py-3">Precio</th>
              <th className="px-4 py-3">Stock</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {productos.map((p) => (
              <tr key={p.id} className="border-t border-white/40">
                <td className="px-4 py-3 text-plum-soft">{p.id}</td>
                <td className="px-4 py-2">
                  {p.imagen_url ? (
                    <ImagenOptimizada src={p.imagen_url} variante="thumb" alt={p.nombre} className="h-10 w-10 rounded-xl object-cover" />
                  ) : (
                    <div className="h-10 w-10 rounded-xl bg-linear-to-br from-lilac to-white" />
                  )}
                </td>
                <td className="px-4 py-3 font-medium text-plum">{p.nombre}</td>
                <td className="px-4 py-3 text-plum-soft">{p.categoria_nombre}</td>
                <td className="px-4 py-3 text-plum-soft">S/ {p.precio_final.toFixed(2)}</td>
                <td className="px-4 py-3 text-plum-soft">
                  {p.usa_variantes ? (
                    <div>
                      <span className="font-semibold text-plum">Total: {p.stock}</span>
                      <div className="mt-1 space-y-0.5 text-xs">
                        {p.variantes.filter((v) => v.stock > 0).slice(0, 4).map((v) => (
                          <div key={v.id}>{v.talla} · {v.color}: {v.stock}</div>
                        ))}
                        {p.variantes.filter((v) => v.stock > 0).length > 4 && (
                          <div>+{p.variantes.filter((v) => v.stock > 0).length - 4} más</div>
                        )}
                      </div>
                    </div>
                  ) : (
                    p.stock
                  )}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                      p.activo ? "bg-exito/15 text-exito" : "bg-plum/10 text-plum-soft"
                    }`}
                  >
                    {p.activo ? "Activo" : "Inactivo"}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-3">
                    {puedeEditarStock && (
                      <button
                        onClick={() => editar(p)}
                        aria-label={`${soloStock ? "Editar stock de" : "Editar"} ${p.nombre}`}
                        title={soloStock ? "Editar stock" : "Editar"}
                        className="text-plum-soft hover:text-berry"
                      >
                        <IconEdit size={16} />
                      </button>
                    )}
                    {puedeGestionar && (
                      <button
                        onClick={() => alternarActivo(p)}
                        aria-label={`${p.activo ? "Desactivar" : "Activar"} ${p.nombre}`}
                        title={p.activo ? "Desactivar (ocultar de la tienda)" : "Activar (mostrar en la tienda)"}
                        className="text-plum-soft hover:text-berry"
                      >
                        {p.activo ? <IconEyeOff size={16} /> : <IconEye size={16} />}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {cargandoLista && <SkeletonFilasAdmin etiqueta="Cargando lista" />}

        {!cargandoLista && productos.length === 0 && (
          <p className="p-6 text-center text-plum-soft">No hay productos todavía.</p>
        )}
      </div>

      {/* Tarjetas — solo móvil/tablet */}
      <div className="space-y-3 md:hidden">
        {productos.map((p) => (
          <div key={p.id} className="glass flex gap-3 rounded-2xl p-4">
            {p.imagen_url ? (
              <ImagenOptimizada src={p.imagen_url} variante="thumb" alt={p.nombre} className="h-14 w-14 shrink-0 rounded-xl object-cover" />
            ) : (
              <div className="h-14 w-14 shrink-0 rounded-xl bg-linear-to-br from-lilac to-white" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p className="truncate font-medium text-plum">{p.nombre}</p>
                <span
                  className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold ${
                    p.activo ? "bg-exito/15 text-exito" : "bg-plum/10 text-plum-soft"
                  }`}
                >
                  {p.activo ? "Activo" : "Inactivo"}
                </span>
              </div>
              <p className="text-xs text-plum-soft">{p.categoria_nombre}</p>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-sm font-semibold text-berry-dark">S/ {p.precio_final.toFixed(2)}</span>
                <span className="text-xs text-plum-soft">
                  Stock: {p.stock}{p.usa_variantes && " (variante)"}
                </span>
              </div>
              <div className="mt-2 flex gap-3 text-sm">
                {puedeEditarStock && (
                  <button onClick={() => editar(p)} className="text-berry hover:underline">
                    {soloStock ? "Editar stock" : "Editar"}
                  </button>
                )}
                {puedeGestionar && (
                  <button onClick={() => alternarActivo(p)} className="text-plum-soft hover:text-berry">
                    {p.activo ? "Desactivar" : "Activar"}
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
        {cargandoLista && <SkeletonFilasAdmin etiqueta="Cargando lista" />}
        {!cargandoLista && productos.length === 0 && (
          <p className="glass rounded-2xl p-6 text-center text-plum-soft">
            No hay productos todavía.
          </p>
        )}
      </div>

      {mostrarForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            className="absolute inset-0 animate-fade-in bg-plum/30 backdrop-blur-xs"
            onClick={() => setMostrarForm(false)}
            aria-label="Cerrar"
          />
          <form
            ref={refDialogo}
            role="dialog"
            aria-modal="true"
            aria-labelledby="producto-form-titulo"
            tabIndex={-1}
            onSubmit={guardar}
            className="animate-scale-in glass-strong relative max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl p-6 shadow-glass-lg sm:p-8"
          >
            <h2 id="producto-form-titulo" className="titulo-revista mb-4 text-2xl text-plum">
              {editandoId ? "Editar producto" : "Nuevo producto"}
            </h2>

            {soloStock && (
              <p className="mb-3 rounded-xl bg-plum/5 px-3 py-2 text-xs text-plum-soft">
                Con tu rol solo puedes modificar el stock, las tallas y los colores. Lo demás es de solo lectura.
              </p>
            )}

            <div className="space-y-3">
              <fieldset disabled={soloStock} className="contents">
              <div>
                <label htmlFor="prod-nombre" className="mb-1 block text-xs font-medium text-plum-soft">
                  Nombre
                </label>
                <input
                  id="prod-nombre"
                  required
                  maxLength={150}
                  value={form.nombre}
                  onChange={actualizarCampo("nombre")}
                  className="w-full rounded-2xl bg-white px-4 py-2.5 text-plum focus:outline-hidden"
                />
              </div>
              <div>
                <label htmlFor="prod-descripcion" className="mb-1 block text-xs font-medium text-plum-soft">
                  Descripción
                </label>
                <textarea
                  id="prod-descripcion"
                  rows={2}
                  maxLength={1000}
                  value={form.descripcion}
                  onChange={actualizarCampo("descripcion")}
                  className="w-full rounded-2xl bg-white px-4 py-2.5 text-plum focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-precio" className="mb-1 block text-xs font-medium text-plum-soft">
                    Precio
                  </label>
                  <input
                    id="prod-precio"
                    type="number"
                    step="0.01"
                    required
                    value={form.precio}
                    onChange={actualizarCampo("precio")}
                    className="w-full rounded-2xl bg-white px-4 py-2.5 text-plum focus:outline-hidden"
                  />
                </div>
                <div>
                  <label htmlFor="prod-precio-oferta" className="mb-1 block text-xs font-medium text-plum-soft">
                    Precio oferta (opcional)
                  </label>
                  <input
                    id="prod-precio-oferta"
                    type="number"
                    step="0.01"
                    value={form.precio_oferta}
                    onChange={actualizarCampo("precio_oferta")}
                    className="w-full rounded-2xl bg-white px-4 py-2.5 text-plum focus:outline-hidden"
                  />
                </div>
              </div>

              </fieldset>

              <div className="grid grid-cols-2 gap-3">
                {!usaVariantes && (
                  <div>
                    <label htmlFor="prod-stock" className="mb-1 block text-xs font-medium text-plum-soft">
                      Stock
                    </label>
                    <input
                      id="prod-stock"
                      type="number"
                      required
                      value={form.stock}
                      onChange={actualizarCampo("stock")}
                      className="w-full rounded-2xl bg-white px-4 py-2.5 text-plum focus:outline-hidden"
                    />
                  </div>
                )}
                <div className={usaVariantes ? "col-span-2" : ""}>
                  <span className="mb-1 block text-xs font-medium text-plum-soft">SKU</span>
                  <p className="w-full rounded-2xl bg-white px-4 py-2.5 text-sm text-plum-soft">
                    {form.sku || "Se genera automáticamente al guardar"}
                  </p>
                </div>
              </div>

              <fieldset disabled={soloStock} className="contents">
              <div>
                <label htmlFor="prod-categoria" className="mb-1 block text-xs font-medium text-plum-soft">
                  Categoría
                </label>
                <select
                  id="prod-categoria"
                  required
                  value={form.categoria_id}
                  onChange={actualizarCampo("categoria_id")}
                  className="w-full rounded-2xl bg-white px-4 py-2.5 text-plum focus:outline-hidden"
                >
                  <option value="">Selecciona categoría</option>
                  {categorias.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="prod-genero" className="mb-1 block text-xs font-medium text-plum-soft">
                  Género (para el filtro de la tienda)
                </label>
                <select
                  id="prod-genero"
                  value={form.genero}
                  onChange={actualizarCampo("genero")}
                  className="w-full rounded-2xl bg-white px-4 py-2.5 text-plum focus:outline-hidden"
                >
                  <option value="">Sin definir</option>
                  {GENEROS.map((g) => (
                    <option key={g.valor} value={g.valor}>{g.etiqueta}</option>
                  ))}
                </select>
              </div>

              </fieldset>

              <div>
                <label htmlFor="prod-colores" className="mb-1 block text-xs font-medium text-plum-soft">
                  Colores separados por coma (ej: Negro, Beige)
                </label>
                <input
                  id="prod-colores"
                  maxLength={300}
                  value={form.colores}
                  onChange={actualizarCampo("colores")}
                  className="w-full rounded-2xl bg-white px-4 py-2.5 text-plum focus:outline-hidden"
                />
              </div>
              <div>
                <label htmlFor="prod-tallas" className="mb-1 block text-xs font-medium text-plum-soft">
                  Tallas separadas por coma (ej: S, M, L)
                </label>
                <input
                  id="prod-tallas"
                  maxLength={200}
                  value={form.tallas}
                  onChange={actualizarCampo("tallas")}
                  className="w-full rounded-2xl bg-white px-4 py-2.5 text-plum focus:outline-hidden"
                />
              </div>

              {usaVariantes && (
                <div className="rounded-2xl bg-white p-3">
                  <p className="mb-2 text-sm font-medium text-plum">
                    Stock por {tallasActuales.length && coloresActuales.length ? "talla y color" : tallasActuales.length ? "talla" : "color"}
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {combosActuales.map((combo) => {
                      const clave = claveCombo(combo.talla, combo.color);
                      const etiqueta = [combo.talla, combo.color].filter(Boolean).join(" / ");
                      return (
                        <label key={clave} className="glass flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs text-plum">
                          <span className="truncate">{etiqueta}</span>
                          <input
                            type="number"
                            min={0}
                            value={stockVariantes[clave] ?? 0}
                            onChange={(e) => actualizarStockVariante(combo.talla, combo.color, e.target.value)}
                            className="w-14 rounded-lg bg-white px-1.5 py-1 text-right text-xs focus:outline-hidden"
                          />
                        </label>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-xs text-plum-soft">
                    Total: {combosActuales.reduce((acc, combo) => acc + (stockVariantes[claveCombo(combo.talla, combo.color)] || 0), 0)} unidades
                  </p>
                </div>
              )}

              <fieldset disabled={soloStock} className="contents">
              <div>
                <label className="mb-1 flex items-center justify-between text-sm font-medium text-plum">
                  <span>Imágenes del producto</span>
                  <span className={imagenes.length < MINIMO_IMAGENES ? "text-berry-dark" : "text-plum-soft"}>
                    {imagenes.length}/{MINIMO_IMAGENES} mínimo
                  </span>
                </label>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {imagenes.map((img, i) => (
                    <div key={i} className="glass relative space-y-1 rounded-2xl p-2">
                      <button
                        type="button"
                        onClick={() => quitarImagen(i)}
                        className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-berry text-white"
                        aria-label="Quitar imagen"
                      >
                        <IconClose size={12} />
                      </button>
                      <ImagenOptimizada src={img.url} variante="thumb" alt={`Imagen ${i + 1}`} className="h-20 w-full rounded-xl object-cover" />
                      <select
                        value={img.color}
                        onChange={(e) => asignarColorImagen(i, e.target.value)}
                        aria-label={`Color asociado a la imagen ${i + 1}`}
                        className="w-full rounded-lg bg-white px-1.5 py-1 text-xs text-plum focus:outline-hidden"
                      >
                        <option value="">Sin color específico</option>
                        {coloresDisponibles.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}

                  <label className="glass flex h-full min-h-[92px] cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl text-xs text-plum hover:bg-white">
                    <IconUpload size={18} />
                    {subiendoImagen ? <><Spinner />Subiendo...</> : "Agregar imagen"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={subirImagen}
                      disabled={subiendoImagen}
                      className="hidden"
                    />
                  </label>
                </div>
                {coloresDisponibles.length > 0 && (
                  <p className="mt-1 text-xs text-plum-soft">
                    Si asignas un color a una imagen, se mostrará automáticamente cuando el
                    cliente elija ese color en la tienda.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-4 pt-1 text-sm text-plum">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={form.destacado} onChange={actualizarCampo("destacado")} />
                  Destacado
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={form.es_nuevo} onChange={actualizarCampo("es_nuevo")} />
                  Nuevo
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={form.activo} onChange={actualizarCampo("activo")} />
                  Activo
                </label>
              </div>
              </fieldset>
            </div>

            {error && <p className="mt-3 text-sm text-berry-dark" role="alert">{error}</p>}

            <div className="mt-5 flex gap-2">
              <button
                type="submit"
                disabled={guardando}
                className="flex-1 rounded-[10px] bg-berry py-2.5 text-sm font-semibold text-white transition hover:bg-berry-dark disabled:opacity-60"
              >
                {guardando ? <><Spinner />Guardando...</> : editandoId ? "Guardar cambios" : "Crear producto"}
              </button>
              <button
                type="button"
                onClick={() => setMostrarForm(false)}
                className="rounded-[10px] bg-white px-5 py-2.5 text-sm font-semibold text-plum"
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}