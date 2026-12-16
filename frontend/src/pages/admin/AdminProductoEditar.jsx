import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../../api/client.js";
import { soles } from "../../formato.js";
import { rutaAdmin, TIENDA_URL } from "../../lib/appMode.js";
import { PUEDE_GESTIONAR_PRODUCTOS } from "../../roles.js";
import { ordenarTallas } from "../../utils/tallas.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useConfirm } from "../../components/ConfirmDialog.jsx";
import { useBloquearSalida, useSinGuardar } from "../../hooks/useSinGuardar.js";
import ErrorCarga from "../../components/ErrorCarga.jsx";
import ImagenOptimizada from "../../components/ImagenOptimizada.jsx";
import Spinner from "../../components/Spinner.jsx";
import EtiquetasInput from "../../components/admin/EtiquetasInput.jsx";
import EtiquetasCodigo from "../../components/admin/EtiquetasCodigo.jsx";
import { SkeletonFormularioAdmin } from "../../components/admin/EsqueletosAdmin.jsx";
import { CAJA, ENLACE, Tarjeta } from "../../components/admin/Tarjetas.jsx";
import { IconArrowLeft, IconChevronLeft, IconChevronRight, IconClose, IconUpload } from "../../components/Icons.jsx";
import Desplegable from "../../components/Desplegable.jsx";

// Crear o editar un producto, a página completa: fotos primero, tallas y colores como etiquetas y
// el stock en un cuadro de talla por color. Almacén entra aquí solo para el stock: el resto lo ve
// bloqueado (el servidor también se lo rechaza).

const MINIMO_IMAGENES = 4;
const GENEROS = [["mujer", "Mujer"], ["hombre", "Hombre"], ["unisex", "Unisex"], ["nina", "Niña"], ["nino", "Niño"]];
const TALLAS = [
  { nombre: "Calzado", valores: ["35", "36", "37", "38", "39", "40"] },
  { nombre: "Ropa", valores: ["S", "M", "L", "XL"] },
];
const COLORES = [{ nombre: "Comunes", valores: ["Negro", "Blanco", "Beige", "Marrón", "Rojo", "Rosado", "Azul"] }];
const VACIO = { nombre: "", descripcion: "", precio: "", precio_oferta: "", stock: "", sku: "", categoria_id: "", genero: "", destacado: false, es_nuevo: true, activo: true };

const clave = (talla, color) => `${talla || ""}||${color || ""}`;
// Si ya hay tallas de un tipo (calzado o ropa), solo se sugieren las de ese tipo.
const sugerir = (lista) => {
  const delTipo = TALLAS.filter((g) => g.valores.some((v) => lista.includes(v)));
  return lista.length ? delTipo : TALLAS;
};
// Producto dado de alta al registrar una compra: sin precio y oculto hasta completarlo.
const pendienteDe = (p) => !p.activo && !(Number(p.precio) > 0);
const ordenarPorTalla = (variantes) => {
  const orden = ordenarTallas([...new Set(variantes.map((v) => v.talla).filter(Boolean))]);
  return [...variantes].sort((a, b) => orden.indexOf(a.talla) - orden.indexOf(b.talla) || (a.color || "").localeCompare(b.color || ""));
};
const entero = (v) => Math.max(0, parseInt(v, 10) || 0);
// Las combinaciones que debe tener el producto (las mismas que exige el servidor).
function combinaciones(tallas, colores) {
  if (tallas.length && colores.length) return tallas.flatMap((talla) => colores.map((color) => ({ talla, color })));
  if (tallas.length) return tallas.map((talla) => ({ talla, color: null }));
  return colores.map((color) => ({ talla: null, color }));
}

const CAMPO = "mt-1.5 block h-11 w-full rounded-[10px] border border-plum/20 bg-[var(--admin-surface)] px-3.5 text-sm text-plum placeholder:text-plum-soft focus:border-plum focus:outline-hidden disabled:opacity-60";
const ETIQUETA = "block text-sm font-semibold text-plum";
const opcional = <span className="font-normal text-plum-soft">(opcional)</span>;

export default function AdminProductoEditar() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const toast = useToast();
  const confirmar = useConfirm();
  const cambios = useSinGuardar();
  useBloquearSalida(cambios);
  const soloStock = !PUEDE_GESTIONAR_PRODUCTOS.includes(usuario?.rol);

  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState("");
  const [categorias, setCategorias] = useState([]);
  const [form, setForm] = useState(VACIO);
  const [imagenes, setImagenes] = useState([]); // [{ url, color }]
  const [tallas, setTallas] = useState([]);
  const [colores, setColores] = useState([]);
  const [stocks, setStocks] = useState({}); // { "talla||color": stock }
  // El stock que había al abrir. Al guardar se manda junto al nuevo y el servidor aplica solo la
  // DIFERENCIA: así no se pierden las ventas hechas con el formulario abierto.
  const [original, setOriginal] = useState(null); // { simple, combos, usaVariantes }
  const [subiendo, setSubiendo] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [pendiente, setPendiente] = useState(false);
  const [codigos, setCodigos] = useState([]); // etiquetas con código de barras (las variantes guardadas)
  const [imprimiendo, setImprimiendo] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setErrorCarga("");
    try {
      const [cats, p] = await Promise.all([api.adminCategorias(), id ? api.adminProducto(id) : null]);
      setCategorias(cats);
      if (p) {
        const combos = Object.fromEntries((p.variantes || []).map((v) => [clave(v.talla, v.color), v.stock]));
        setForm({
          nombre: p.nombre, descripcion: p.descripcion || "", precio: Number(p.precio) > 0 ? p.precio.toFixed(2) : "", precio_oferta: p.precio_oferta ? p.precio_oferta.toFixed(2) : "",
          stock: String(p.stock), sku: p.sku || "", categoria_id: String(p.categoria_id || ""), genero: p.genero || "",
          // Dado de alta en una compra (sin precio, oculto): al completarlo se publica.
          destacado: p.destacado, es_nuevo: p.es_nuevo, activo: p.activo || pendienteDe(p),
        });
        setPendiente(pendienteDe(p));
        const precioVenta = p.precio_oferta || p.precio;
        setCodigos(p.usa_variantes
          ? ordenarPorTalla(p.variantes || []).map((v) => ({ codigo: v.codigo_barras, nombre: p.nombre, detalle: [v.talla, v.color].filter(Boolean).join(" · "), precio: precioVenta, cantidad: v.stock }))
          : p.codigo_barras ? [{ codigo: p.codigo_barras, nombre: p.nombre, detalle: "", precio: precioVenta, cantidad: p.stock }] : []);
        setImagenes((p.imagenes || []).map((img) => ({ url: img.url, color: img.color || "" })));
        setTallas(ordenarTallas(p.tallas || []));
        setColores(p.colores || []);
        setStocks(combos);
        setOriginal({ simple: p.stock, combos, usaVariantes: p.usa_variantes });
      }
    } catch (err) {
      setErrorCarga(err.message || "Revisa tu conexión e inténtalo de nuevo.");
    } finally {
      setCargando(false);
    }
  }, [id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const combos = combinaciones(tallas, colores);
  const usaVariantes = combos.length > 0;
  const total = usaVariantes ? combos.reduce((n, c) => n + entero(stocks[clave(c.talla, c.color)]), 0) : entero(form.stock);
  const precio = parseFloat(form.precio);
  const oferta = parseFloat(form.precio_oferta);
  const descuento = precio > 0 && oferta > 0 && oferta < precio ? Math.round((1 - oferta / precio) * 100) : null;

  const campo = (nombre) => (e) => {
    const valor = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [nombre]: valor }));
  };

  // Quitar una talla o un color borra su stock al guardar: si tenía unidades, se avisa antes.
  const quitar = async (eje, valor) => {
    const unidades = combos.filter((c) => c[eje] === valor).reduce((n, c) => n + entero(stocks[clave(c.talla, c.color)]), 0);
    if (unidades > 0) {
      const ok = await confirmar({
        title: `¿Quitar ${eje === "talla" ? `la talla ${valor}` : `el color ${valor}`}?`,
        message: `Tiene ${unidades} ${unidades === 1 ? "unidad" : "unidades"} en stock, que se descontarán al guardar.`,
        tone: "danger",
        confirmText: "Sí, quitar",
      });
      if (!ok) return;
    }
    cambios.tocar();
    if (eje === "talla") setTallas((l) => l.filter((x) => x !== valor));
    else {
      setColores((l) => l.filter((x) => x !== valor));
      setImagenes((l) => l.map((img) => (img.color === valor ? { ...img, color: "" } : img)));
    }
  };

  const subir = async (archivos) => {
    const lista = [...(archivos || [])].filter((a) => a.type.startsWith("image/"));
    if (!lista.length) return;
    cambios.tocar();
    setError("");
    setSubiendo((n) => n + lista.length);
    // Una por una, para que queden en el orden en que se eligieron.
    for (const archivo of lista) {
      try {
        const { url } = await api.adminSubirImagenProducto(archivo);
        setImagenes((l) => [...l, { url, color: "" }]);
      } catch (err) {
        toast.error(`${archivo.name}: ${err.message || "no se pudo subir"}`);
      } finally {
        setSubiendo((n) => n - 1);
      }
    }
  };

  const mover = (i, delta) => {
    cambios.tocar();
    setImagenes((l) => {
      const copia = [...l];
      [copia[i], copia[i + delta]] = [copia[i + delta], copia[i]];
      return copia;
    });
  };

  // Primer problema del formulario: [id del campo, mensaje] o null.
  const revisar = () => {
    if (!soloStock) {
      if (imagenes.length < MINIMO_IMAGENES) return ["prod-fotos", `Sube al menos ${MINIMO_IMAGENES} fotos (llevas ${imagenes.length}).`];
      if (!form.nombre.trim()) return ["prod-nombre", "Escribe el nombre del producto."];
      if (!(precio > 0)) return ["prod-precio", "Pon el precio."];
      if (form.precio_oferta !== "" && !(oferta > 0 && oferta < precio)) return ["prod-oferta", "El precio de oferta debe ser menor que el precio normal."];
      if (!form.categoria_id) return ["prod-categoria", "Elige una categoría."];
    }
    return null;
  };

  const guardar = async (e) => {
    e.preventDefault();
    setError("");
    const problema = revisar();
    if (problema) {
      setError(problema[1]);
      document.getElementById(problema[0])?.focus();
      return;
    }
    const datosStock = {
      stock: usaVariantes ? 0 : entero(form.stock),
      ...(id && !usaVariantes && original ? { stock_original: original.simple } : {}),
      tallas,
      colores,
      variantes: combos.map((c) => {
        const k = clave(c.talla, c.color);
        const antes = original?.combos?.[k];
        return { ...c, stock: entero(stocks[k]), ...(antes !== undefined ? { stock_original: antes } : {}) };
      }),
    };
    // Almacén solo puede enviar los campos de stock, y el SKU lo genera siempre el servidor.
    const { sku: _sku, stock: _stock, ...datos } = form;
    const payload = soloStock ? datosStock : {
      ...datos,
      nombre: form.nombre.trim(),
      precio,
      precio_oferta: form.precio_oferta === "" ? null : oferta,
      categoria_id: parseInt(form.categoria_id, 10),
      imagenes: imagenes.map((img) => ({ url: img.url, color: img.color || null })),
      ...datosStock,
    };
    setGuardando(true);
    try {
      if (id) await api.adminActualizarProducto(id, payload);
      else await api.adminCrearProducto(payload);
      cambios.limpiar();
      toast.success(!id ? "Producto creado" : pendiente && form.activo && !soloStock ? "Producto listo: ya sale a la venta" : "Producto actualizado");
      navigate(rutaAdmin("/productos"), { replace: true });
    } catch (err) {
      setError(err.message || "No se pudo guardar el producto.");
      setGuardando(false);
    }
  };

  const volver = <Link to={rutaAdmin("/productos")} className={`${ENLACE} inline-flex items-center gap-1.5`}><IconArrowLeft size={14} /> Volver a productos</Link>;
  if (errorCarga) return <>{volver}<ErrorCarga className="mt-4" titulo="No se pudo abrir el producto" mensaje={errorCarga} onReintentar={cargar} /></>;
  if (cargando) return <>{volver}<div className="mt-4"><SkeletonFormularioAdmin etiqueta="Abriendo el producto" /></div></>;

  return (
    <form onSubmit={guardar} onInput={cambios.tocar} noValidate>
      {volver}
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold text-plum wrap-anywhere">{id ? form.nombre || "Producto" : "Nuevo producto"}</h1>
          <p className="mt-0.5 text-sm text-plum-soft">
            {soloStock ? "Con tu rol puedes cambiar el stock, las tallas y los colores." : form.sku ? <>Código <span className="font-mono">{form.sku}</span></> : "El código (SKU) se crea solo al guardar."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {codigos.length > 0 && <button type="button" onClick={() => setImprimiendo(true)} className={ENLACE}>Imprimir códigos de barras</button>}
          {id && form.activo && !pendiente && TIENDA_URL && <a href={`${TIENDA_URL}/producto/${id}`} target="_blank" rel="noopener noreferrer" className={ENLACE}>Ver en la tienda</a>}
        </div>
      </div>

      {imprimiendo && <EtiquetasCodigo etiquetas={codigos} onClose={() => setImprimiendo(false)} />}

      {pendiente && !soloStock && (
        <p role="status" className="mt-4 rounded-[12px] bg-berry/10 px-4 py-3 text-sm text-plum">
          <b className="font-semibold">Producto nuevo comprado.</b> Ya está en el almacén: ingresa su precio, sus datos y sus fotos, y al guardar sale a la venta.
        </p>
      )}

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <fieldset disabled={soloStock} className="contents">
            <Tarjeta
              titulo="Fotos"
              nota="La primera es la que se ve en la tienda."
              accion={<span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${imagenes.length < MINIMO_IMAGENES ? "bg-aviso/15 text-aviso" : "bg-exito/15 text-exito"}`}>{imagenes.length < MINIMO_IMAGENES ? `${imagenes.length} de ${MINIMO_IMAGENES} mínimo` : `${imagenes.length} fotos`}</span>}
            >
              <ul
                className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); if (!soloStock) subir(e.dataTransfer.files); }}
              >
                {imagenes.map((img, i) => (
                  <li key={`${img.url}-${i}`} className="overflow-hidden rounded-[12px] border border-plum/10">
                    <div className="relative">
                      <ImagenOptimizada src={img.url} variante="med" alt={`Foto ${i + 1}`} className="aspect-square w-full bg-plum/[0.05] object-cover" />
                      {i === 0 && <span className="absolute left-2 top-2 rounded-full bg-[#1c1a1d] px-2.5 py-1 text-xs font-semibold text-[#fff]">Principal</span>}
                      {!soloStock && (
                        <>
                          <button type="button" onClick={() => { cambios.tocar(); setImagenes((l) => l.filter((_, j) => j !== i)); }} aria-label={`Quitar la foto ${i + 1}`} className={`${SOBRE_FOTO} right-2 top-2`}><IconClose size={12} /></button>
                          {i > 0 && <button type="button" onClick={() => mover(i, -1)} aria-label={`Mover la foto ${i + 1} antes`} className={`${SOBRE_FOTO} bottom-2 left-2`}><IconChevronLeft size={16} /></button>}
                          {i < imagenes.length - 1 && <button type="button" onClick={() => mover(i, 1)} aria-label={`Mover la foto ${i + 1} después`} className={`${SOBRE_FOTO} bottom-2 right-2`}><IconChevronRight size={16} /></button>}
                        </>
                      )}
                    </div>
                    {colores.length > 0 && (
                      <Desplegable value={img.color} onChange={(e) => setImagenes((l) => l.map((x, j) => (j === i ? { ...x, color: e.target.value } : x)))} aria-label={`Color de la foto ${i + 1}`} className="h-10 w-full border-t border-plum/10 bg-transparent px-2.5 text-sm text-plum">
                        <option value="">Todos los colores</option>
                        {colores.map((c) => <option key={c} value={c}>{c}</option>)}
                      </Desplegable>
                    )}
                  </li>
                ))}
                {!soloStock && (
                  <li>
                    <label className="grid h-full min-h-40 cursor-pointer place-items-center rounded-[12px] border border-dashed border-plum/30 p-4 text-center transition-colors focus-within:border-plum hover:border-plum">
                      <span className="text-sm text-plum-soft">
                        {subiendo > 0 ? <><Spinner />Subiendo {subiendo}…</> : <><IconUpload size={22} className="mx-auto mb-2 text-berry" /><b className="block text-plum">Agregar fotos</b>Elige varias o suéltalas aquí</>}
                      </span>
                      <input id="prod-fotos" type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => { subir(e.target.files); e.target.value = ""; }} className="sr-only" />
                    </label>
                  </li>
                )}
              </ul>
              {colores.length > 0 && imagenes.length > 0 && <p className="mt-3 text-sm text-plum-soft">Si le pones un color a una foto, la tienda la muestra cuando el cliente elige ese color.</p>}
            </Tarjeta>

            <Tarjeta titulo="Nombre y descripción">
              <label htmlFor="prod-nombre" className={ETIQUETA}>Nombre</label>
              <input id="prod-nombre" maxLength={150} placeholder="Ej. Cartera Bandolera Mini" value={form.nombre} onChange={campo("nombre")} className={CAMPO} />
              <label htmlFor="prod-descripcion" className={`${ETIQUETA} mt-5`}>Descripción {opcional}</label>
              <textarea id="prod-descripcion" rows={4} maxLength={1000} placeholder="Material, medidas, para qué ocasión…" value={form.descripcion} onChange={campo("descripcion")} className={`${CAMPO} !h-auto py-2.5 leading-relaxed`} />
            </Tarjeta>
          </fieldset>

          <Tarjeta titulo="Tallas, colores y stock" accion={<span className="shrink-0 text-sm text-plum-soft"><b className="text-base text-plum">{total}</b> {total === 1 ? "unidad" : "unidades"}</span>}>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2">
              <EtiquetasInput id="prod-tallas" titulo="Tallas" ejemplo="Escribe una y pulsa Enter" valores={tallas} alAgregar={(n) => { cambios.tocar(); setTallas((l) => ordenarTallas([...l, ...n])); }} alQuitar={(v) => quitar("talla", v)} sugerencias={sugerir(tallas)} />
              <EtiquetasInput id="prod-colores" titulo="Colores" ejemplo="Escribe uno y pulsa Enter" valores={colores} alAgregar={(n) => { cambios.tocar(); setColores((l) => [...l, ...n]); }} alQuitar={(v) => quitar("color", v)} sugerencias={COLORES} />
            </div>
            <div className="mt-6 border-t border-plum/10 pt-5">
              {usaVariantes ? (
                <>
                  {original && !original.usaVariantes && original.simple > 0 && (
                    <p className="mb-4 rounded-[10px] bg-aviso/10 px-4 py-2.5 text-sm text-aviso">Este producto tenía {original.simple} {original.simple === 1 ? "unidad" : "unidades"} sin talla ni color: repártelas en el cuadro.</p>
                  )}
                  <CuadroStock tallas={tallas} colores={colores} stocks={stocks} alCambiar={(k, v) => setStocks((s) => ({ ...s, [k]: v }))} />
                </>
              ) : (
                <div className="max-w-48">
                  <label htmlFor="prod-stock" className={ETIQUETA}>Stock</label>
                  <input id="prod-stock" type="number" min={0} inputMode="numeric" placeholder="0" value={form.stock} onChange={campo("stock")} className={CAMPO} />
                </div>
              )}
            </div>
          </Tarjeta>
        </div>

        <fieldset disabled={soloStock} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
          <Tarjeta titulo="Precio">
            <label htmlFor="prod-precio" className={ETIQUETA}>Precio normal</label>
            <Soles id="prod-precio" value={form.precio} onChange={campo("precio")} />
            <label htmlFor="prod-oferta" className={`${ETIQUETA} mt-5`}>Precio de oferta {opcional}</label>
            <Soles id="prod-oferta" value={form.precio_oferta} onChange={campo("precio_oferta")} />
            {descuento != null && <p className="mt-3 rounded-[10px] bg-exito/10 px-3.5 py-2.5 text-sm text-exito"><b>{descuento}% de descuento</b>: de {soles(precio)} a {soles(oferta)}.</p>}
          </Tarjeta>

          <Tarjeta titulo="Dónde aparece">
            <label htmlFor="prod-categoria" className={ETIQUETA}>Categoría</label>
            <Desplegable id="prod-categoria" value={form.categoria_id} onChange={campo("categoria_id")} className={CAMPO}>
              <option value="">Elige una…</option>
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </Desplegable>
            <label htmlFor="prod-genero" className={`${ETIQUETA} mt-5`}>Para quién {opcional}</label>
            <Desplegable id="prod-genero" value={form.genero} onChange={campo("genero")} className={CAMPO}>
              <option value="">Sin definir</option>
              {GENEROS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </Desplegable>
          </Tarjeta>

          <Tarjeta titulo="En la tienda">
            <div className="-my-3 divide-y divide-plum/10">
              <Interruptor titulo="Visible" detalle="Se puede ver y comprar." checked={form.activo} onChange={campo("activo")} />
              <Interruptor titulo="Nuevo" detalle="Lleva la etiqueta «Nuevo»." checked={form.es_nuevo} onChange={campo("es_nuevo")} />
              <Interruptor titulo="Destacado" detalle="Sale primero en «También te puede interesar»." checked={form.destacado} onChange={campo("destacado")} />
            </div>
          </Tarjeta>
        </fieldset>
      </div>

      <div className={`${CAJA} sticky bottom-4 z-20 mt-4 flex flex-wrap items-center justify-end gap-3 p-4 !shadow-lg`}>
        {error
          ? <p role="alert" className="min-w-0 flex-[1_1_16rem] text-sm font-semibold text-peligro">{error}</p>
          : cambios.tocado && <p className="hidden flex-1 text-sm text-plum-soft sm:block">Tienes cambios sin guardar.</p>}
        <Link to={rutaAdmin("/productos")} className="inline-flex min-h-11 items-center rounded-full border border-plum/25 px-5 text-sm font-semibold text-plum transition-colors hover:border-plum">Cancelar</Link>
        <button type="submit" disabled={guardando || subiendo > 0} className="min-h-11 rounded-full bg-plum px-6 text-sm font-semibold text-ivory transition-colors hover:bg-plum/85 disabled:opacity-50">
          {guardando ? <><Spinner />Guardando...</> : id ? "Guardar cambios" : "Crear producto"}
        </button>
      </div>
    </form>
  );
}

// Botones encima de una foto: colores fijos, porque la foto no cambia con el tema.
const SOBRE_FOTO = "absolute grid h-8 w-8 place-items-center rounded-full bg-[#fff]/95 text-[#1c1a1d] shadow-sm transition-colors hover:bg-[#1c1a1d] hover:text-[#fff]";

function Soles({ id, value, onChange }) {
  return (
    <div className="relative">
      <span aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-plum-soft">S/</span>
      <input id={id} type="number" min={0} step="0.01" inputMode="decimal" placeholder="0.00" value={value} onChange={onChange} className={`${CAMPO} pl-10 text-base font-semibold tabular-nums`} />
    </div>
  );
}

function Interruptor({ titulo, detalle, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-3">
      <span className="text-sm"><b className="block text-plum">{titulo}</b><span className="text-plum-soft">{detalle}</span></span>
      <input type="checkbox" role="switch" checked={checked} onChange={onChange} className="peer sr-only" />
      <span aria-hidden="true" className="relative h-7 w-12 shrink-0 rounded-full bg-plum/25 transition-colors after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-[#fff] after:transition-transform peer-checked:bg-exito-fuerte peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-berry" />
    </label>
  );
}

// El stock de cada combinación. Con tallas y colores es un cuadro (tallas en filas, colores en
// columnas); con uno solo, una fila de casillas.
function CuadroStock({ tallas, colores, stocks, alCambiar }) {
  const casilla = (talla, color) => {
    const k = clave(talla, color);
    return (
      <input
        type="number"
        min={0}
        inputMode="numeric"
        placeholder="0"
        value={stocks[k] ?? ""}
        onChange={(e) => alCambiar(k, e.target.value === "" ? "" : entero(e.target.value))}
        onFocus={(e) => e.target.select()}
        aria-label={`Stock ${[talla && `talla ${talla}`, color].filter(Boolean).join(", ")}`}
        className="h-11 w-20 rounded-[10px] border border-plum/20 bg-[var(--admin-surface)] text-center text-sm font-semibold tabular-nums text-plum focus:border-plum focus:outline-hidden"
      />
    );
  };

  if (!tallas.length || !colores.length) {
    const eje = tallas.length ? tallas.map((t) => [t, t, null]) : colores.map((c) => [c, null, c]);
    return (
      <div className="flex flex-wrap gap-4">
        {eje.map(([nombre, t, c]) => <label key={nombre} className="grid justify-items-center gap-1.5 text-sm font-semibold text-plum">{nombre}{casilla(t, c)}</label>)}
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-[10px] border border-plum/10">
      <table className="w-full text-sm text-plum">
        <thead>
          <tr>
            <th scope="col" className="px-4 text-left">Talla</th>
            {colores.map((c) => <th key={c} scope="col" className="px-2 text-center">{c}</th>)}
            <th scope="col" className="px-4 text-right">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-plum/10">
          {tallas.map((t) => (
            <tr key={t}>
              <th scope="row" className="px-4 py-2 text-left font-bold">{t}</th>
              {colores.map((c) => <td key={c} className="px-2 py-2 text-center">{casilla(t, c)}</td>)}
              <td className="px-4 py-2 text-right font-semibold tabular-nums">{colores.reduce((n, c) => n + entero(stocks[clave(t, c)]), 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
