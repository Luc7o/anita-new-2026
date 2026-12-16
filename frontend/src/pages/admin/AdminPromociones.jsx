import { useConfirm } from "../../components/ConfirmDialog.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import Spinner from "../../components/Spinner.jsx";
import { SkeletonFilasAdmin } from "../../components/admin/EsqueletosAdmin.jsx";
import React, { useEffect, useRef, useState } from "react";
import { api } from "../../api/client.js";
import { hoyISO, soles } from "../../formato.js";
import ImagenOptimizada from "../../components/ImagenOptimizada.jsx";
import ErrorCarga from "../../components/ErrorCarga.jsx";
import { useBloquearSalida, useSinGuardar } from "../../hooks/useSinGuardar.js";
import { CAJA, ENLACE, Tarjeta } from "../../components/admin/Tarjetas.jsx";
import { IconArrowLeft, IconChevronLeft, IconChevronRight, IconClose, IconSearch, IconUpload } from "../../components/Icons.jsx";
import { TIENDA_URL } from "../../lib/appMode.js";
import Desplegable from "../../components/Desplegable.jsx";

const VACIO = {
  etiqueta: "",
  titulo: "",
  descripcion: "",
  imagen_url: "",
  boton_texto: "Ver Todo",
  fecha_inicio: "",
  fecha_fin: "",
  activo: true,
};

const TIPOS_ENLACE = [
  { id: "tienda", label: "Toda la tienda" },
  { id: "ofertas", label: "Solo las ofertas" },
  { id: "categoria", label: "Una categoría" },
  { id: "producto", label: "Un producto" },
  { id: "otro", label: "Otro enlace" },
];

const campo =
  "mt-1.5 block h-11 w-full rounded-[10px] border border-plum/20 bg-[var(--admin-surface)] px-3.5 text-sm text-plum placeholder:text-plum-soft focus:border-plum focus:outline-hidden";
const etiquetaCampo = "block text-sm font-semibold text-plum";
const opcional = <span className="font-normal text-plum-soft">(opcional)</span>;
const BTN = "inline-flex min-h-10 items-center justify-center rounded-full border border-plum/25 bg-[var(--admin-surface)] px-4 text-sm font-semibold text-plum transition-colors hover:border-plum disabled:opacity-50";
const BTN_N = "inline-flex min-h-11 items-center justify-center rounded-full bg-plum px-6 text-sm font-semibold text-ivory transition-colors hover:bg-plum/85 disabled:opacity-50";

// A dónde lleva el botón de una promoción ya guardada (para editarla).
function tipoDeEnlace(link, productoId) {
  if (productoId || /^\/producto\/\d+/.test(link || "")) return "producto";
  if (!link || link === "/tienda") return "tienda";
  if (link === "/tienda?oferta=true") return "ofertas";
  if (link.startsWith("/tienda?categoria=")) return "categoria";
  return "otro";
}

// El banner tal como sale en la portada de la tienda (Hero.tsx): título a la izquierda, la imagen
// flotando al centro y el detalle a la derecha. Siempre en claro, como lo ve la mayoría.
const BODONI = { fontFamily: '"Bodoni Moda", Didot, Georgia, serif' };

function Banner({ form, producto }) {
  return (
    <div className="@container relative isolate overflow-hidden rounded-[10px] bg-[#fff] text-[#1c1a1d] ring-1 ring-plum/10">
      <div aria-hidden="true" className="absolute left-1/2 top-1/2 -z-10 h-[120%] w-[65%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(165_54_148/0.2),rgb(165_54_148/0.06)_55%,transparent)]" />
      <div className="grid items-center gap-4 p-6 @2xl:grid-cols-[1fr_1.3fr_1fr] @2xl:gap-8 @2xl:px-10">
        <div className="order-2 min-w-0 @2xl:order-1">
          {form.etiqueta && <span className="mb-3 inline-block border border-[#a53694] bg-[#fff] px-2 py-1 text-[11px] font-semibold uppercase leading-none tracking-[0.12em] text-[#a53694]">{form.etiqueta}</span>}
          <p className="text-3xl font-bold leading-none text-balance wrap-break-word @4xl:text-5xl" style={BODONI}>{form.titulo || "Título de la promoción"}</p>
        </div>
        <div className="order-1 h-56 @2xl:order-2 @4xl:h-72">
          {form.imagen_url ? (
            <ImagenOptimizada src={form.imagen_url} variante="med" alt="" className="h-full w-full object-contain [filter:drop-shadow(0_18px_20px_rgb(0_0_0/0.25))]" />
          ) : (
            <div className="grid h-full place-items-center rounded-[10px] border border-dashed border-[#1c1a1d]/25 text-sm text-[#5c5660]">Aquí va la imagen</div>
          )}
        </div>
        <div className="order-3 min-w-0 @2xl:justify-self-end">
          {form.descripcion && <p className="line-clamp-4 max-w-[30ch] text-sm leading-relaxed text-[#5c5660] wrap-break-word">{form.descripcion}</p>}
          {producto?.precio_final != null && (
            <p className="mt-3 flex items-baseline gap-2.5">
              <b className="text-2xl" style={BODONI}>{soles(producto.precio_final)}</b>
              {producto.precio > producto.precio_final && <s className="text-sm text-[#5c5660]">{soles(producto.precio)}</s>}
            </p>
          )}
          <span className="mt-4 inline-block bg-[#1c1a1d] px-5 py-3 text-xs font-bold uppercase tracking-[0.08em] text-[#fff]">{form.boton_texto || "Ver Todo"}</span>
        </div>
      </div>
    </div>
  );
}

export default function AdminPromociones() {
  const toast = useToast();
  const confirmar = useConfirm();
  const [promociones, setPromociones] = useState([]);
  const [cargandoLista, setCargandoLista] = useState(true);
  const [errorLista, setErrorLista] = useState(false);
  const [formAbierto, setFormAbierto] = useState(false);
  const cambios = useSinGuardar();
  useBloquearSalida(cambios);
  const [form, setForm] = useState(VACIO);
  const [editandoId, setEditandoId] = useState(null);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [subiendoImagen, setSubiendoImagen] = useState(false);
  const [reordenando, setReordenando] = useState(false);

  // A dónde lleva el botón
  const [tipoEnlace, setTipoEnlace] = useState("tienda");
  const [categorias, setCategorias] = useState([]);
  const [categoriaSlug, setCategoriaSlug] = useState("");
  const [enlaceLibre, setEnlaceLibre] = useState("");
  const [productoElegido, setProductoElegido] = useState(null); // { id, nombre }
  const [busquedaProducto, setBusquedaProducto] = useState("");
  const [resultadosProducto, setResultadosProducto] = useState([]);
  const pedidoProducto = useRef(0);

  // Si falla se avisa: una lista vacía haría creer que no hay promociones.
  const cargar = () =>
    api.adminPromociones()
      .then((lista) => { setPromociones(lista); setErrorLista(false); })
      .catch(() => setErrorLista(true))
      .finally(() => setCargandoLista(false));

  useEffect(() => {
    cargar();
    // Las categorías son solo una comodidad para armar el enlace: si este rol no puede verlas, se sigue sin ellas.
    api.adminCategorias().then(setCategorias).catch(() => setCategorias([]));
  }, []);

  // Búsqueda de producto (por nombre o SKU) para vincularlo a la promoción
  useEffect(() => {
    const q = busquedaProducto.trim();
    if (tipoEnlace !== "producto" || !q) {
      setResultadosProducto([]);
      return undefined;
    }
    const t = setTimeout(() => {
      const id = ++pedidoProducto.current;
      api
        .adminProductos({ q, activo: "true", por_pagina: 6 })
        .then((d) => { if (id === pedidoProducto.current) setResultadosProducto(d.productos); })
        .catch(() => { if (id === pedidoProducto.current) setResultadosProducto([]); });
    }, 250);
    return () => clearTimeout(t);
  }, [busquedaProducto, tipoEnlace]);

  const actualizarCampo = (nombre) => (e) => {
    const valor = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm({ ...form, [nombre]: valor });
  };

  const reiniciarEnlace = () => {
    setTipoEnlace("tienda");
    setCategoriaSlug("");
    setEnlaceLibre("");
    setProductoElegido(null);
    setBusquedaProducto("");
    setResultadosProducto([]);
  };

  const editar = (promo) => {
    setEditandoId(promo.id);
    setError("");
    setForm({
      etiqueta: promo.etiqueta || "",
      titulo: promo.titulo,
      descripcion: promo.descripcion || "",
      imagen_url: promo.imagen_url || "",
      boton_texto: promo.boton_texto || "Ver Todo",
      fecha_inicio: promo.fecha_inicio || "",
      fecha_fin: promo.fecha_fin || "",
      activo: promo.activo,
    });
    const tipo = tipoDeEnlace(promo.boton_link, promo.producto_id);
    setTipoEnlace(tipo);
    setCategoriaSlug(tipo === "categoria" ? promo.boton_link.replace("/tienda?categoria=", "") : "");
    setEnlaceLibre(tipo === "otro" ? promo.boton_link : "");
    setProductoElegido(
      tipo === "producto"
        ? { nombre: "Producto vinculado", ...promo.producto, id: promo.producto_id || Number(promo.boton_link.split("/")[2]) }
        : null
    );
    setBusquedaProducto("");
    abrirForm();
  };

  const abrirForm = () => {
    setFormAbierto(true);
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  // Cerrar a mano: pregunta si hay cambios. «cancelar» solo limpia (también se usa tras guardar).
  const cerrarForm = async () => { if (await cambios.puedeSalir()) cancelar(); };

  const cancelar = () => {
    cambios.limpiar();
    setFormAbierto(false);
    setEditandoId(null);
    setForm(VACIO);
    setError("");
    reiniciarEnlace();
  };

  const subirImagen = async (archivo) => {
    if (!archivo || subiendoImagen) return;
    setSubiendoImagen(true);
    setError("");
    try {
      const { url } = await api.adminSubirImagenPromocion(archivo);
      setForm((f) => ({ ...f, imagen_url: url }));
    } catch (err) {
      setError(err.message);
    } finally {
      setSubiendoImagen(false);
    }
  };

  // Enlace final del botón según lo elegido (o un mensaje de error si falta algo).
  const armarEnlace = () => {
    switch (tipoEnlace) {
      case "ofertas":
        return { link: "/tienda?oferta=true", productoId: null };
      case "categoria":
        if (!categoriaSlug) return { error: "Elige la categoría a la que llevará el botón." };
        return { link: `/tienda?categoria=${categoriaSlug}`, productoId: null };
      case "producto":
        if (!productoElegido) return { error: "Busca y elige el producto al que llevará el botón." };
        return { link: `/producto/${productoElegido.id}`, productoId: productoElegido.id };
      case "otro": {
        const l = enlaceLibre.trim();
        if (!/^(\/|https?:\/\/)/.test(l)) {
          return { error: "El enlace debe empezar con / (página de la tienda) o con https:// (sitio externo)." };
        }
        return { link: l, productoId: null };
      }
      default:
        return { link: "/tienda", productoId: null };
    }
  };

  const guardar = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.titulo.trim()) return setError("Escribe el título.");
    if (!form.imagen_url) return setError("Sube una imagen: sin ella la promoción no aparece en el carrusel del inicio.");
    if (form.fecha_inicio && form.fecha_fin && form.fecha_fin < form.fecha_inicio) {
      return setError("La fecha \"Hasta\" no puede ser anterior a \"Desde\".");
    }
    const enlace = armarEnlace();
    if (enlace.error) return setError(enlace.error);

    setGuardando(true);
    try {
      const payload = {
        ...form,
        boton_texto: form.boton_texto.trim() || "Ver Todo",
        boton_link: enlace.link,
        producto_id: enlace.productoId,
      };
      if (editandoId) {
        await api.adminActualizarPromocion(editandoId, payload);
      } else {
        // Las nuevas van al final del carrusel; luego se pueden subir con las flechas.
        const mayor = promociones.reduce((m, p) => Math.max(m, p.orden || 0), 0);
        await api.adminCrearPromocion({ ...payload, orden: promociones.length ? mayor + 1 : 0 });
      }
      toast.success(editandoId ? "Promoción actualizada" : "Promoción creada");
      cancelar();
      cargar();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const eliminar = async (promo) => {
    const ok = await confirmar({
      title: `¿Eliminar la promoción "${promo.titulo}"?`,
      message: "Esta acción no se puede deshacer.",
      tone: "danger",
      confirmText: "Eliminar",
    });
    if (!ok) return;
    try {
      await api.adminEliminarPromocion(promo.id);
      toast.success("Promoción eliminada");
      if (editandoId === promo.id) cancelar();
      cargar();
    } catch (err) {
      toast.error(err.message || "No se pudo eliminar la promoción");
    }
  };

  const alternarActivo = async (promo) => {
    try {
      await api.adminActualizarPromocion(promo.id, { activo: !promo.activo });
      toast.success(promo.activo ? "Promoción apagada" : "Promoción encendida");
      cargar();
    } catch (err) {
      toast.error(err.message || "No se pudo cambiar el estado");
    }
  };

  // Mueve una promoción en el carrusel (arriba = aparece antes).
  const mover = async (indice, delta) => {
    const destino = indice + delta;
    if (destino < 0 || destino >= promociones.length || reordenando) return;
    const nueva = [...promociones];
    [nueva[indice], nueva[destino]] = [nueva[destino], nueva[indice]];
    setReordenando(true);
    setPromociones(nueva); // se ve el cambio al instante
    try {
      await Promise.all(
        nueva.map((p, i) => (p.orden === i ? null : api.adminActualizarPromocion(p.id, { orden: i })))
      );
    } catch (err) {
      toast.error(err.message || "No se pudo cambiar el orden");
    } finally {
      setReordenando(false);
      cargar();
    }
  };

  const hoy = hoyISO();
  const fecha = (f) => new Date(`${f}T12:00`).toLocaleDateString("es-PE", { day: "numeric", month: "short", year: "numeric" });
  const estadoDe = (p) => {
    if (!p.activo) return { texto: "Apagada", clase: "bg-plum/10 text-plum-soft" };
    if (p.fecha_inicio && hoy < p.fecha_inicio) return { texto: "Programada", clase: "bg-info/15 text-info" };
    if (p.fecha_fin && hoy > p.fecha_fin) return { texto: "Vencida", clase: "bg-plum/10 text-plum-soft" };
    if (!p.imagen_url) return { texto: "Falta la imagen", clase: "bg-peligro/15 text-peligro" };
    return { texto: "En la portada", clase: "bg-exito/15 text-exito" };
  };
  const vigencia = (p) => {
    if (p.fecha_inicio && p.fecha_fin) return `Del ${fecha(p.fecha_inicio)} al ${fecha(p.fecha_fin)}`;
    if (p.fecha_inicio) return `Desde el ${fecha(p.fecha_inicio)}`;
    if (p.fecha_fin) return `Hasta el ${fecha(p.fecha_fin)}`;
    return "Sin fecha de fin";
  };
  const destino = (p) => p.producto?.nombre || ({ tienda: "toda la tienda", ofertas: "las ofertas" }[tipoDeEnlace(p.boton_link, p.producto_id)]) || categorias.find((c) => p.boton_link === `/tienda?categoria=${c.slug}`)?.nombre || p.boton_link;
  const enInicio = promociones.filter((p) => p.vigente && p.imagen_url);

  if (formAbierto) {
    return (
      <form onSubmit={guardar} onInput={cambios.tocar} noValidate>
        <button type="button" onClick={cerrarForm} className={`${ENLACE} inline-flex items-center gap-1.5`}><IconArrowLeft size={14} /> Volver a promociones</button>
        <h1 className="mt-3 text-2xl font-extrabold text-plum">{editandoId ? "Editar promoción" : "Nueva promoción"}</h1>

        <div className="mt-5">
          <Tarjeta titulo="Así se verá en la portada" nota="Cambia mientras escribes.">
            <Banner form={form} producto={tipoEnlace === "producto" ? productoElegido : null} />
          </Tarjeta>
        </div>

        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
          <Tarjeta titulo="Imagen y textos">
            <div className="grid gap-5">
              <div>
                <span className={etiquetaCampo}>Imagen</span>
                <label
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); subirImagen(e.dataTransfer.files?.[0]); }}
                  className="mt-1.5 flex cursor-pointer items-center gap-4 rounded-[10px] border border-dashed border-plum/30 p-4 transition-colors hover:border-plum focus-within:border-plum"
                >
                  <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-[10px] bg-berry/10 text-berry"><IconUpload size={20} /></span>
                  <span className="min-w-0 text-sm">
                    <b className="block text-plum">{subiendoImagen ? "Subiendo…" : form.imagen_url ? "Cambiar la imagen" : "Elige una imagen o suéltala aquí"}</b>
                    <span className="text-plum-soft">Se ve mejor un PNG del producto sin fondo.</span>
                  </span>
                  <input type="file" accept="image/*" onChange={(e) => { subirImagen(e.target.files?.[0]); e.target.value = ""; }} disabled={subiendoImagen} className="sr-only" />
                </label>
              </div>
              <div>
                <label htmlFor="promo-titulo" className={etiquetaCampo}>Título</label>
                <input id="promo-titulo" placeholder="Ej. Hasta 30% de descuento" required maxLength={150} value={form.titulo} onChange={actualizarCampo("titulo")} className={campo} />
              </div>
              <div>
                <label htmlFor="promo-etiqueta" className={etiquetaCampo}>Etiqueta sobre el título {opcional}</label>
                <input id="promo-etiqueta" placeholder="Ej. Día de la Madre" maxLength={60} value={form.etiqueta} onChange={actualizarCampo("etiqueta")} className={campo} />
              </div>
              <div>
                <label htmlFor="promo-desc" className={etiquetaCampo}>Descripción {opcional}</label>
                <textarea id="promo-desc" rows={3} maxLength={400} placeholder="Una línea corta que acompañe al título" value={form.descripcion} onChange={actualizarCampo("descripcion")} className={`${campo} !h-auto resize-none py-2.5`} />
              </div>
            </div>
          </Tarjeta>

          <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
            <Tarjeta titulo="Botón">
              <div className="grid gap-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="promo-boton-texto" className={etiquetaCampo}>Texto</label>
                    <input id="promo-boton-texto" maxLength={60} value={form.boton_texto} onChange={actualizarCampo("boton_texto")} className={campo} />
                  </div>
                  <div>
                    <label htmlFor="promo-tipo" className={etiquetaCampo}>A dónde lleva</label>
                    <Desplegable id="promo-tipo" value={tipoEnlace} onChange={(e) => { setTipoEnlace(e.target.value); setError(""); }} className={campo}>
                      {TIPOS_ENLACE.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                    </Desplegable>
                  </div>
                </div>

                {tipoEnlace === "categoria" && (
                  <div>
                    <label htmlFor="promo-cat" className={etiquetaCampo}>Categoría</label>
                    <Desplegable id="promo-cat" value={categoriaSlug} onChange={(e) => setCategoriaSlug(e.target.value)} className={campo}>
                      <option value="">Elige una categoría…</option>
                      {categorias.filter((c) => c.activo !== false).map((c) => <option key={c.id} value={c.slug}>{c.nombre}</option>)}
                    </Desplegable>
                  </div>
                )}

                {tipoEnlace === "producto" && (productoElegido ? (
                  <div>
                    <span className={etiquetaCampo}>Producto</span>
                    <div className="mt-1.5 flex h-11 items-center justify-between gap-3 rounded-[10px] bg-plum/[0.05] pl-3.5 pr-1 text-sm font-semibold text-plum">
                      <span className="truncate">{productoElegido.nombre}</span>
                      <button type="button" onClick={() => { cambios.tocar(); setProductoElegido(null); }} aria-label="Quitar producto" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-plum-soft hover:text-plum"><IconClose size={14} /></button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label htmlFor="promo-prod" className={etiquetaCampo}>Producto</label>
                    <div className="relative">
                      <input id="promo-prod" autoComplete="off" value={busquedaProducto} onChange={(e) => setBusquedaProducto(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} placeholder="Busca por nombre o SKU" className={`${campo} pr-10`} />
                      <IconSearch size={15} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-plum-soft" />
                    </div>
                    {resultadosProducto.length > 0 && (
                      <ul className="mt-2 divide-y divide-plum/10 rounded-[10px] border border-plum/15">
                        {resultadosProducto.map((x) => (
                          <li key={x.id}>
                            <button type="button" onClick={() => { setProductoElegido(x); setBusquedaProducto(""); setResultadosProducto([]); }} className="flex min-h-11 w-full items-center justify-between gap-3 px-3.5 text-left text-sm text-plum hover:bg-plum/[0.05]">
                              <span className="truncate">{x.nombre}</span>
                              <b className="shrink-0 tabular-nums">{soles(x.precio_final)}</b>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}

                {tipoEnlace === "otro" && (
                  <div>
                    <label htmlFor="promo-otro" className={etiquetaCampo}>Enlace</label>
                    <input id="promo-otro" maxLength={200} placeholder="https://…" value={enlaceLibre} onChange={(e) => setEnlaceLibre(e.target.value)} className={campo} />
                  </div>
                )}
              </div>
            </Tarjeta>

            <Tarjeta titulo="Cuándo se muestra">
              <label className="flex cursor-pointer items-center justify-between gap-4">
                <span className="text-sm">
                  <b className="block text-plum">{form.activo ? "Encendida" : "Apagada"}</b>
                  <span className="text-plum-soft">{form.activo ? "Sale en la portada dentro de sus fechas." : "Queda guardada sin mostrarse."}</span>
                </span>
                <input type="checkbox" role="switch" checked={form.activo} onChange={actualizarCampo("activo")} className="peer sr-only" />
                <span aria-hidden="true" className="relative h-7 w-12 shrink-0 rounded-full bg-plum/25 transition-colors after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-[#fff] after:transition-transform peer-checked:bg-exito-fuerte peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-berry" />
              </label>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="promo-desde" className={etiquetaCampo}>Desde {opcional}</label>
                  <input id="promo-desde" type="date" value={form.fecha_inicio} max={form.fecha_fin || undefined} onChange={actualizarCampo("fecha_inicio")} className={campo} />
                </div>
                <div>
                  <label htmlFor="promo-hasta" className={etiquetaCampo}>Hasta, incluido {opcional}</label>
                  <input id="promo-hasta" type="date" value={form.fecha_fin} min={form.fecha_inicio || undefined} onChange={actualizarCampo("fecha_fin")} className={campo} />
                </div>
              </div>
            </Tarjeta>
          </div>
        </div>

        <div className={`${CAJA} sticky bottom-4 z-20 mt-4 flex flex-wrap items-center justify-end gap-3 p-4 !shadow-lg`}>
          {error && <p role="alert" className="min-w-0 flex-[1_1_16rem] text-sm font-semibold text-peligro">{error}</p>}
          <button type="button" onClick={cerrarForm} className={`${BTN} min-h-11`}>Cancelar</button>
          <button type="submit" disabled={guardando || subiendoImagen} className={BTN_N}>
            {guardando ? <><Spinner />Guardando...</> : editandoId ? "Guardar cambios" : "Crear promoción"}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-plum">Promociones</h1>
          <p className="mt-0.5 text-sm text-plum-soft">
            Los banners grandes de la portada de tu tienda.
            {enInicio.length > 0 && <> Ahora {enInicio.length === 1 ? "se muestra 1" : `rotan ${enInicio.length}, en este orden`}.</>}{" "}
            <a href={TIENDA_URL || "/"} target="_blank" rel="noopener noreferrer" className={ENLACE}>Ver la portada</a>
          </p>
        </div>
        <button type="button" onClick={abrirForm} className={BTN_N}>Nueva promoción</button>
      </div>

      {cargandoLista ? (
        <div className={`${CAJA} mt-5`}><SkeletonFilasAdmin etiqueta="Cargando promociones" /></div>
      ) : errorLista ? (
        <ErrorCarga className="mt-5" titulo="No se pudieron cargar las promociones" onReintentar={cargar} />
      ) : promociones.length === 0 ? (
        <div className={`${CAJA} mt-5 p-6`}>
          <div className="mx-auto max-w-3xl" aria-hidden="true">
            <Banner form={{ etiqueta: "Día de la Madre", titulo: "Un regalo a su estilo", descripcion: "Así se vería tu promoción en la portada, con la foto de tu producto al centro.", boton_texto: "Ver regalos" }} />
          </div>
          <div className="mx-auto mt-6 max-w-lg text-center">
            <h2 className="text-lg font-bold text-plum">Todavía no tienes promociones</h2>
            <p className="mt-1 text-sm text-plum-soft">Mientras tanto, la portada muestra sola tus productos en oferta. Crea una para el Día de la Madre, Navidad o un lanzamiento.</p>
            <button type="button" onClick={abrirForm} className={`${BTN_N} mt-4`}>Crear la primera</button>
          </div>
        </div>
      ) : (
        <>
          {enInicio.length === 0 && <p className="mt-5 rounded-[10px] bg-aviso/10 px-4 py-3 text-sm font-semibold text-aviso">Ninguna se está mostrando. La portada muestra tus productos en oferta.</p>}
          <ol className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-3">
            {promociones.map((promo, i) => {
              const estado = estadoDe(promo);
              const visible = promo.vigente && promo.imagen_url;
              return (
                <li key={promo.id} className={`${CAJA} flex flex-col overflow-hidden`}>
                  <div className="relative isolate h-48 bg-[#fff]">
                    <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(closest-side,rgb(165_54_148/0.2),rgb(165_54_148/0.05)_60%,transparent)]" />
                    {promo.imagen_url && <ImagenOptimizada src={promo.imagen_url} variante="med" alt="" className={`h-full w-full object-contain p-4 ${visible ? "" : "opacity-50 grayscale"}`} />}
                    <span className="absolute left-3 top-3 grid h-8 min-w-8 place-items-center rounded-full bg-[#1c1a1d] px-2 text-sm font-bold text-[#fff]"><span className="sr-only">Posición </span>{i + 1}</span>
                    {promociones.length > 1 && (
                      <span className="absolute right-3 top-3 flex gap-1">
                        <button type="button" onClick={() => mover(i, -1)} disabled={i === 0 || reordenando} aria-label={`Mostrar antes «${promo.titulo}»`} title="Mostrar antes" className={FLECHA}><IconChevronLeft size={18} /></button>
                        <button type="button" onClick={() => mover(i, 1)} disabled={i === promociones.length - 1 || reordenando} aria-label={`Mostrar después «${promo.titulo}»`} title="Mostrar después" className={FLECHA}><IconChevronRight size={18} /></button>
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        {promo.etiqueta && <p className="truncate text-xs font-bold text-berry">{promo.etiqueta}</p>}
                        <h2 className="line-clamp-2 text-base font-bold text-plum wrap-break-word">{promo.titulo}</h2>
                      </div>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${estado.clase}`}>{estado.texto}</span>
                    </div>
                    <p className="mt-2 text-sm text-plum-soft">{vigencia(promo)}</p>
                    <p className="mb-4 truncate text-sm text-plum-soft">«{promo.boton_texto}» lleva a {destino(promo)}</p>
                    <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-plum/10 pt-4">
                      <button type="button" onClick={() => editar(promo)} className={BTN}>Editar</button>
                      <button type="button" onClick={() => alternarActivo(promo)} className={BTN}>{promo.activo ? "Apagar" : "Encender"}</button>
                      <button type="button" onClick={() => eliminar(promo)} className="min-h-10 px-2 text-sm font-semibold text-plum-soft hover:text-peligro">Eliminar</button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
}

// Van sobre la foto, que siempre es blanca: colores fijos.
const FLECHA = "grid h-9 w-9 place-items-center rounded-full border border-[#1c1a1d]/15 bg-[#fff] text-[#1c1a1d] transition-colors hover:border-[#1c1a1d] disabled:opacity-30 disabled:hover:border-[#1c1a1d]/15";
