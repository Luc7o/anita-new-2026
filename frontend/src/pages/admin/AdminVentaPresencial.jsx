import Spinner from "../../components/Spinner.jsx";
import React, { useEffect, useRef, useState } from "react";
import { useToast } from "../../context/ToastContext.jsx";
import { api } from "../../api/client.js";
import { soles } from "../../formato.js";
import Dialog from "../../components/Dialog.jsx";
import ErrorCarga from "../../components/ErrorCarga.jsx";
import ImagenOptimizada from "../../components/ImagenOptimizada.jsx";
import { CAJA } from "../../components/admin/Tarjetas.jsx";
import { IconCart, IconCheckCircle, IconChevronDown, IconClose, IconPackage, IconSearch, IconTrash } from "../../components/Icons.jsx";
import { soloDni } from "../../validacion.js";
import { esCodigoTienda } from "../../utils/codigoBarras.js";
import EscanerCamara, { hayCamaraEscaner } from "../../components/admin/EscanerCamara.jsx";

const METODOS_PAGO = [
  { valor: "efectivo", label: "Efectivo" },
  { valor: "yape", label: "Yape" },
  { valor: "tarjeta", label: "Tarjeta" },
];

const POR_TANDA = 12;
const centimos = (n) => Math.round(n * 100) / 100;
// Billetes con los que el cliente podría pagar ese total (los 3 primeros que alcanzan).
const billetes = (total) => [10, 20, 50, 100, 200].filter((x) => x > total).slice(0, 3);

// Un pitido corto al escanear: el cajero sabe que entró sin mirar la pantalla.
function pitido(bien = true) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const vol = ctx.createGain();
    osc.frequency.value = bien ? 1400 : 300;
    vol.gain.value = 0.08;
    osc.connect(vol).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (bien ? 0.08 : 0.25));
    osc.onended = () => ctx.close();
  } catch { /* sin audio, no pasa nada */ }
}

const claveItem = (id, talla, color) => `${id}|${talla || ""}|${color || ""}`;

// Stock disponible de un producto para una talla/color (misma regla que el backend)
function stockDe(producto, talla, color) {
  if (!producto.usa_variantes) return producto.stock ?? 0;
  const t = producto.tallas?.length ? talla || "" : "";
  const c = producto.colores?.length ? color || "" : "";
  const v = (producto.variantes || []).find((x) => (x.talla || "") === t && (x.color || "") === c);
  return v ? v.stock : 0;
}

export default function AdminVentaPresencial() {
  const toast = useToast();
  const ticketRef = useRef(null);
  const inputRef = useRef(null);
  const ultimaBusqueda = useRef(0);

  const [busqueda, setBusqueda] = useState("");
  const [resultados, setResultados] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [cargado, setCargado] = useState(false);
  const [errorLista, setErrorLista] = useState(false);
  const [totalProductos, setTotalProductos] = useState(0);
  const [categorias, setCategorias] = useState([]);
  const [categoria, setCategoria] = useState("");
  const [limite, setLimite] = useState(POR_TANDA);
  const [aviso, setAviso] = useState("");
  const [escaneado, setEscaneado] = useState(""); // lo último que entró escaneando
  const [camara, setCamara] = useState(false);

  // Producto seleccionado, pendiente de elegir talla/color/cantidad
  const [seleccion, setSeleccion] = useState(null);
  const [talla, setTalla] = useState("");
  const [color, setColor] = useState("");
  const [cantidad, setCantidad] = useState(1);

  // Carrito local de la venta
  const [items, setItems] = useState([]);

  const [metodoPago, setMetodoPago] = useState("efectivo");
  const [montoRecibido, setMontoRecibido] = useState("");
  const [clienteNombre, setClienteNombre] = useState("");
  const [clienteTelefono, setClienteTelefono] = useState("");
  const [clienteDni, setClienteDni] = useState("");
  const [consultandoDni, setConsultandoDni] = useState(false);
  const [avisoDni, setAvisoDni] = useState("");

  const [registrando, setRegistrando] = useState(false);
  const [error, setError] = useState("");
  const [pedidoConfirmado, setPedidoConfirmado] = useState(null);
  const [descargandoBoleta, setDescargandoBoleta] = useState(false);

  useEffect(() => { inputRef.current?.focus(); }, [pedidoConfirmado]);

  // Celular: la barra «Cobrar» se esconde cuando el ticket ya está en pantalla.
  const [ticketALaVista, setTicketALaVista] = useState(false);
  useEffect(() => {
    if (!ticketRef.current) return undefined;
    const ob = new IntersectionObserver(([e]) => setTicketALaVista(e.isIntersecting), { rootMargin: "0px 0px -120px 0px" });
    ob.observe(ticketRef.current);
    return () => ob.disconnect();
  }, [pedidoConfirmado]);

  const total = centimos(items.reduce((acc, it) => acc + it.precio_unit * it.cantidad, 0));
  const unidades = items.reduce((acc, it) => acc + it.cantidad, 0);
  const vuelto = metodoPago === "efectivo" && montoRecibido !== "" ? centimos(Number(montoRecibido) - total) : null;

  // Unidades de un producto/variante que ya están en el carrito
  const enCarrito = (producto, t, c) =>
    items.find((it) => it.clave === claveItem(producto.id, producto.tallas?.length ? t : "", producto.colores?.length ? c : ""))?.cantidad || 0;

  // Las categorías solo sirven para filtrar: si no cargan, se vende igual.
  useEffect(() => {
    api.categorias().then((c) => setCategorias(Array.isArray(c) ? c : [])).catch(() => {});
  }, []);

  // La lista está siempre a la vista: al abrir muestra lo más nuevo y se filtra por texto (con una
  // espera corta para no saturar al escribir) o por categoría. Tras cada venta se vuelve a pedir,
  // porque cambió el stock.
  useEffect(() => {
    if (pedidoConfirmado) return undefined;
    if (/^\d{8,}$/.test(busqueda.trim())) return undefined; // es un código escaneado: lo resuelve el Enter
    const t = setTimeout(() => buscar(busqueda.trim()), busqueda.trim() ? 250 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busqueda, categoria, limite, pedidoConfirmado]);

  const buscar = async (q) => {
    const id = ++ultimaBusqueda.current;
    setBuscando(true);
    try {
      const data = await api.adminProductos({ ...(q && { q }), ...(categoria && { categoria }), activo: "true", por_pagina: limite });
      if (id !== ultimaBusqueda.current) return undefined; // llegó una respuesta más nueva
      setResultados(data.productos);
      setTotalProductos(data.total);
      setErrorLista(false);
      setCargado(true);
      return data.productos;
    } catch {
      if (id === ultimaBusqueda.current) setErrorLista(true);
      return undefined;
    } finally {
      if (id === ultimaBusqueda.current) setBuscando(false);
    }
  };

  const limpiarBusqueda = () => {
    setBusqueda("");
    setLimite(POR_TANDA);
    inputRef.current?.focus();
  };

  const elegirProducto = (producto) => {
    setAviso("");
    // Se abre en la primera combinación que tenga stock.
    const v = (producto.variantes || []).find((x) => x.stock > 0);
    setSeleccion(producto);
    setTalla(producto.tallas?.length ? v?.talla || producto.tallas[0] : "");
    setColor(producto.colores?.length ? v?.color || producto.colores[0] : "");
    setCantidad(1);
  };

  // Al cambiar de talla, si el color elegido no la tiene se pasa a uno que sí (y al revés): así
  // se puede llegar a cualquier combinación con stock.
  const elegirTalla = (t) => {
    setTalla(t);
    setCantidad(1);
    if (stockDe(seleccion, t, color) <= 0) setColor(seleccion.colores?.find((c) => stockDe(seleccion, t, c) > 0) || color);
  };
  const elegirColor = (c) => {
    setColor(c);
    setCantidad(1);
    if (stockDe(seleccion, talla, c) <= 0) setTalla(seleccion.tallas?.find((t) => stockDe(seleccion, t, c) > 0) || talla);
  };

  // Tocar un producto: sin tallas ni colores se agrega de una vez; con ellos, se elige primero.
  const tocarProducto = (producto) => (producto.usa_variantes ? elegirProducto(producto) : agregar(producto, "", "", 1));

  const agregar = (producto, t, c, cant) => {
    const tallaFinal = producto.tallas?.length ? t : null;
    const colorFinal = producto.colores?.length ? c : null;
    const clave = claveItem(producto.id, tallaFinal, colorFinal);
    const disponible = stockDe(producto, tallaFinal, colorFinal);
    const ya = items.find((it) => it.clave === clave)?.cantidad || 0;
    if (ya + cant > disponible) {
      setAviso(`Solo hay ${disponible} unidad(es) de «${producto.nombre}»${ya ? ` (ya tienes ${ya} en la venta)` : ""}.`);
      return false;
    }
    setAviso("");
    setItems((prev) => {
      const existe = prev.find((it) => it.clave === clave);
      if (existe) {
        return prev.map((it) => (it.clave === clave ? { ...it, cantidad: it.cantidad + cant } : it));
      }
      return [
        ...prev,
        {
          clave,
          producto_id: producto.id,
          nombre: producto.nombre,
          sku: producto.sku,
          imagen: producto.imagen_url,
          talla: tallaFinal,
          color: colorFinal,
          cantidad: cant,
          precio_unit: producto.precio_final,
          stock_max: disponible,
        },
      ];
    });
    return true;
  };

  const confirmarSeleccion = () => {
    if (!seleccion) return;
    if (agregar(seleccion, talla, color, Math.max(1, Number(cantidad) || 1))) {
      setSeleccion(null);
      limpiarBusqueda();
    }
  };

  // Enter en el buscador: pensado para escribir el SKU (o escanearlo) y seguir.
  // - SKU exacto de un producto sin tallas/colores → se agrega directo.
  // - SKU exacto con variantes → se abre para elegir talla/color.
  // - Un solo resultado → igual que si lo tocaras.
  // Lo que manda el lector de códigos (o la cámara): busca la talla y color exactos y lo agrega.
  const escanear = async (codigo) => {
    setAviso("");
    setEscaneado("");
    try {
      const r = await api.adminProductoPorCodigo(codigo);
      const p = r.producto;
      const nombre = [p.nombre, r.talla, r.color].filter(Boolean).join(" · ");
      if (!p.activo) {
        pitido(false);
        setAviso(`«${nombre}» no está a la venta (está oculto en la tienda).`);
      } else if (agregar(p, r.talla || "", r.color || "", 1)) {
        pitido();
        setEscaneado(nombre);
      } else pitido(false);
    } catch (err) {
      pitido(false);
      setAviso(err.status === 404 ? `El código ${codigo} no es de ningún producto de la tienda.` : err.message || "No se pudo leer el código.");
    }
  };
  const escanearRef = useRef(escanear);
  escanearRef.current = escanear;

  // El lector escribe como un teclado muy rápido y termina con Enter. Si el cursor no está en
  // ningún campo (por ejemplo, después de tocar un botón), igual se recoge aquí.
  useEffect(() => {
    let buffer = "";
    let ultima = 0;
    const alTeclear = (e) => {
      const t = e.target;
      if (t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      const ahora = Date.now();
      if (ahora - ultima > 60) buffer = "";
      ultima = ahora;
      if (/^\d$/.test(e.key)) buffer += e.key;
      else if (e.key === "Enter" && esCodigoTienda(buffer)) {
        e.preventDefault();
        escanearRef.current(buffer);
        buffer = "";
      }
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, []);

  const alEnviarBusqueda = async (e) => {
    e.preventDefault();
    const q = busqueda.trim();
    if (!q) return;
    if (/^\d{13}$/.test(q)) {
      setBusqueda("");
      escanear(q);
      return;
    }
    const lista = (await buscar(q)) || [];
    const exacto = lista.find((p) => (p.sku || "").toLowerCase() === q.toLowerCase());
    const candidato = exacto || (lista.length === 1 ? lista[0] : null);
    if (!candidato) return;
    if (candidato.sin_stock) {
      setAviso(`«${candidato.nombre}» no tiene stock.`);
      return;
    }
    if (candidato.usa_variantes) elegirProducto(candidato);
    else if (agregar(candidato, "", "", 1)) limpiarBusqueda();
  };

  const cambiarCantidad = (clave, delta) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.clave !== clave) return it;
        const nueva = it.cantidad + delta;
        if (nueva < 1) return it;
        if (nueva > it.stock_max) {
          setAviso(`Solo hay ${it.stock_max} unidad(es) de «${it.nombre}».`);
          return it;
        }
        setAviso("");
        return { ...it, cantidad: nueva };
      })
    );
  };

  const quitarDelCarrito = (clave) => setItems((prev) => prev.filter((it) => it.clave !== clave));

  const registrarVenta = async () => {
    if (items.length === 0) return;
    setRegistrando(true);
    setError("");
    try {
      const pedido = await api.adminVentaPresencial({
        productos: items.map((it) => ({
          producto_id: it.producto_id,
          talla: it.talla,
          color: it.color,
          cantidad: it.cantidad,
        })),
        metodo_pago: metodoPago,
        cliente_nombre: clienteNombre || undefined,
        cliente_telefono: clienteTelefono || undefined,
        cliente_dni: clienteDni || undefined,
      });
      setPedidoConfirmado({ ...pedido, vuelto, metodo: METODOS_PAGO.find((m) => m.valor === metodoPago).label });
      setItems([]);
      setMontoRecibido("");
      setClienteNombre("");
      setClienteTelefono("");
      setClienteDni("");
      setAvisoDni("");
      setAviso("");
    } catch (err) {
      setError(err.message);
    } finally {
      setRegistrando(false);
    }
  };

  // Autocompleta el nombre con RENIEC (solo cuando el cajero lo pide, así no
  // se gastan consultas de la API en cada tecleo).
  const consultarDni = async () => {
    if (clienteDni.length !== 8) return;
    setConsultandoDni(true);
    setAvisoDni("");
    try {
      const d = await api.consultarDocumento("dni", clienteDni);
      const nombre = [d.nombres, d.apellido_paterno, d.apellido_materno].filter(Boolean).join(" ");
      if (nombre) setClienteNombre(nombre);
      setAvisoDni(nombre ? "DNI verificado." : "");
    } catch (err) {
      setAvisoDni(err.status === 404 ? "No se encontró ese DNI." : "No se pudo consultar ahora; puedes escribir el nombre a mano.");
    } finally {
      setConsultandoDni(false);
    }
  };

  const descargarBoleta = async () => {
    setDescargandoBoleta(true);
    try {
      await api.adminBoletaPedido(pedidoConfirmado.id, pedidoConfirmado.numero_pedido);
    } catch (err) {
      toast.error(err.message || "No se pudo descargar la boleta");
    } finally {
      setDescargandoBoleta(false);
    }
  };

  // Pantalla de confirmación después de registrar la venta
  if (pedidoConfirmado) {
    return (
      <div className={`${CAJA} mx-auto mt-6 max-w-md p-8 text-center`}>
        <IconCheckCircle size={52} className="mx-auto text-exito" />
        <h1 className="mt-4 text-2xl font-extrabold text-plum">Venta registrada</h1>
        <p className="mt-1 text-sm text-plum-soft">{pedidoConfirmado.numero_pedido}</p>
        <dl className="mt-6 divide-y divide-plum/10 rounded-[10px] bg-plum/[0.04] px-4 text-sm text-plum">
          <div className="flex justify-between py-3"><dt>Total ({pedidoConfirmado.metodo.toLowerCase()})</dt><dd className="font-bold tabular-nums">{soles(pedidoConfirmado.total)}</dd></div>
          {pedidoConfirmado.vuelto > 0 && (
            <div className="flex items-baseline justify-between py-3"><dt>Vuelto para el cliente</dt><dd className="text-2xl font-extrabold tabular-nums">{soles(pedidoConfirmado.vuelto)}</dd></div>
          )}
        </dl>
        <button type="button" autoFocus onClick={() => setPedidoConfirmado(null)} className="mt-6 w-full rounded-full bg-plum py-3 font-semibold text-ivory transition-colors hover:bg-plum/85">
          Registrar otra venta
        </button>
        <button
          type="button"
          onClick={descargarBoleta}
          disabled={descargandoBoleta}
          className="mt-3 w-full rounded-full border border-plum/25 py-3 font-semibold text-plum transition-colors hover:border-plum disabled:opacity-60"
        >
          {descargandoBoleta ? <><Spinner />Generando boleta...</> : "Descargar boleta"}
        </button>
      </div>
    );
  }

  const stockSel = seleccion ? stockDe(seleccion, talla, color) : 0;
  const yaSel = seleccion ? enCarrito(seleccion, talla, color) : 0;
  const maxSel = Math.max(stockSel - yaSel, 0);
  const unidadesDe = (id) => items.filter((it) => it.producto_id === id).reduce((n, it) => n + it.cantidad, 0);
  const dniMalo = clienteDni !== "" && clienteDni.length !== 8;

  return (
    <div className={items.length ? "pb-20 lg:pb-0" : ""}>
      <h1 className="text-2xl font-extrabold text-plum">Nueva venta</h1>
      <p className="mt-0.5 text-sm text-plum-soft">Venta en el mostrador: el pago queda como recibido al registrarla.</p>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_23rem] xl:grid-cols-[minmax(0,1fr)_26rem]">
        {/* Izquierda: productos */}
        <section aria-label="Productos" className="min-w-0">
          <form onSubmit={alEnviarBusqueda} role="search" className="relative">
            <IconSearch size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-plum-soft" />
            <input
              ref={inputRef}
              value={busqueda}
              onChange={(e) => { setBusqueda(e.target.value); setLimite(POR_TANDA); }}
              placeholder="Escanea el código, o busca por nombre o SKU"
              aria-label="Escanear código de barras, o buscar producto por nombre o SKU"
              autoComplete="off"
              maxLength={80}
              className="h-12 w-full rounded-full border border-plum/15 bg-[var(--admin-surface)] pl-11 pr-12 text-base text-plum placeholder:text-plum-soft focus:border-plum focus:outline-hidden"
            />
            {buscando && cargado ? (
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-plum-soft"><Spinner /></span>
            ) : busqueda && (
              <button type="button" onClick={limpiarBusqueda} aria-label="Limpiar búsqueda" className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-plum-soft hover:text-plum">
                <IconClose size={14} />
              </button>
            )}
          </form>

          {categorias.length > 1 && (
            <div role="group" aria-label="Filtrar por categoría" className="mt-3 flex flex-wrap gap-2">
              {[{ slug: "", nombre: "Todo" }, ...categorias].map((c) => (
                <button
                  key={c.slug || "todo"}
                  type="button"
                  aria-pressed={categoria === c.slug}
                  onClick={() => { setCategoria(c.slug); setLimite(POR_TANDA); }}
                  className={`min-h-9 rounded-full border px-4 text-sm font-semibold transition-colors ${categoria === c.slug ? "border-plum bg-plum text-ivory" : "border-plum/15 bg-[var(--admin-surface)] text-plum hover:border-plum"}`}
                >
                  {c.nombre}
                </button>
              ))}
            </div>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <span className="inline-flex items-center gap-2 text-plum-soft">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M3 5v14M7 5v14M10 5v14M14 5v14M17 5v14M21 5v14" /></svg>
              Con lector de códigos: solo escanea la etiqueta y se agrega.
            </span>
            {hayCamaraEscaner() && (
              <button type="button" onClick={() => setCamara(true)} className="min-h-9 rounded-full border border-plum/25 bg-[var(--admin-surface)] px-4 font-semibold text-plum transition-colors hover:border-plum">Escanear con la cámara</button>
            )}
          </div>
          {escaneado && !aviso && <p role="status" className="mt-3 rounded-[10px] bg-exito/10 px-4 py-2.5 text-sm font-semibold text-exito">Agregado: {escaneado}</p>}
          {camara && (
            <EscanerCamara
              onClose={() => { setCamara(false); inputRef.current?.focus(); }}
              alLeer={(c) => escanearRef.current(c)}
              estado={aviso ? { texto: aviso, bien: false } : escaneado ? { texto: `Agregado: ${escaneado}`, bien: true } : null}
              ayuda="Pon el código de la etiqueta dentro del recuadro. Cada producto que lea se agrega a la venta; puedes seguir escaneando."
            />
          )}
          {aviso && !seleccion && <p role="alert" className="mt-3 rounded-[10px] bg-peligro/10 px-4 py-2.5 text-sm font-semibold text-peligro">{aviso}</p>}

          {errorLista ? (
            <ErrorCarga className="mt-4" titulo="No se pudieron cargar los productos" onReintentar={() => buscar(busqueda.trim())} />
          ) : !cargado ? (
            <div aria-hidden="true" className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton h-60 rounded-[14px]" />)}
            </div>
          ) : resultados.length === 0 ? (
            <div className={`${CAJA} mt-4 px-5 py-12 text-center text-sm text-plum-soft`}>
              {busqueda.trim() ? <>Ningún producto activo coincide con «{busqueda.trim()}».</> : "No hay productos activos aquí."}
            </div>
          ) : (
            <>
              <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {resultados.map((p) => <li key={p.id}><Ficha producto={p} enVenta={unidadesDe(p.id)} alTocar={() => tocarProducto(p)} /></li>)}
              </ul>
              {resultados.length < totalProductos && limite < 96 && (
                <button type="button" onClick={() => setLimite((n) => n + POR_TANDA)} disabled={buscando} className="mx-auto mt-4 block min-h-10 rounded-full border border-plum/25 bg-[var(--admin-surface)] px-5 text-sm font-semibold text-plum transition-colors hover:border-plum disabled:opacity-60">
                  Ver más productos
                </button>
              )}
            </>
          )}
        </section>

        {/* Derecha: el ticket de la venta */}
        <section ref={ticketRef} aria-labelledby="titulo-ticket" className={`${CAJA} scroll-mt-20 p-5 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto`}>
          <div className="flex items-center justify-between gap-3">
            <h2 id="titulo-ticket" className="text-base font-bold text-plum">
              Venta actual
              {unidades > 0 && <span className="ml-2 text-sm font-normal text-plum-soft">{unidades} {unidades === 1 ? "unidad" : "unidades"}</span>}
            </h2>
            {items.length > 0 && <button type="button" onClick={() => setItems([])} className="text-sm font-semibold text-plum-soft hover:text-peligro">Vaciar</button>}
          </div>

          {items.length === 0 ? (
            <div className="mt-4 rounded-[10px] bg-plum/[0.04] px-4 py-8 text-center">
              <IconCart size={26} className="mx-auto text-plum-soft" />
              <p className="mt-2 text-sm text-plum-soft">Toca un producto para agregarlo.</p>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-plum/10 lg:max-h-[34vh] lg:overflow-y-auto">
              {items.map((it) => (
                <li key={it.clave} className="flex gap-3 py-3 text-sm">
                  <Foto src={it.imagen} className="h-12 w-12 rounded-[10px]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-plum">{it.nombre}</p>
                    <p className="text-xs text-plum-soft">{[it.talla && `Talla ${it.talla}`, it.color, `${soles(it.precio_unit)} c/u`].filter(Boolean).join(", ")}</p>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <Cantidad valor={it.cantidad} max={it.stock_max} nombre={it.nombre} alCambiar={(d) => cambiarCantidad(it.clave, d)} />
                      <b className="tabular-nums text-plum">{soles(it.precio_unit * it.cantidad)}</b>
                    </div>
                  </div>
                  <button type="button" onClick={() => quitarDelCarrito(it.clave)} aria-label={`Quitar ${it.nombre}`} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-plum-soft hover:text-peligro">
                    <IconTrash size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 flex items-baseline justify-between border-t border-plum/10 pt-4 text-plum">
            <span className="font-semibold">Total</span>
            <span className="text-3xl font-extrabold tracking-tight tabular-nums">{soles(total)}</span>
          </div>

          <p id="metodo-pago" className="mt-5 text-sm font-semibold text-plum">Cómo pagó</p>
          <div role="group" aria-labelledby="metodo-pago" className="mt-2 grid grid-cols-3 gap-1 rounded-full bg-plum/[0.06] p-1">
            {METODOS_PAGO.map((m) => (
              <button
                key={m.valor}
                type="button"
                onClick={() => setMetodoPago(m.valor)}
                aria-pressed={metodoPago === m.valor}
                className={`min-h-10 rounded-full px-2 text-sm font-semibold transition-colors ${metodoPago === m.valor ? "bg-plum text-ivory" : "text-plum hover:bg-plum/[0.06]"}`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {metodoPago === "efectivo" && items.length > 0 && (
            <div className="mt-4">
              <label htmlFor="venta-monto" className="text-sm font-semibold text-plum">Con cuánto paga <span className="font-normal text-plum-soft">(para el vuelto)</span></label>
              <div className="mt-2 flex flex-wrap gap-2">
                <input id="venta-monto" type="number" min={0} step="0.10" inputMode="decimal" placeholder="0.00" value={montoRecibido} onChange={(e) => setMontoRecibido(e.target.value)} className={`${CAMPO} w-28 flex-1 tabular-nums`} />
                {[{ t: "Exacto", v: total }, ...billetes(total).map((x) => ({ t: x, v: x }))].map((x) => (
                  <button key={x.t} type="button" aria-pressed={Number(montoRecibido) === x.v && montoRecibido !== ""} onClick={() => setMontoRecibido(String(x.v))} className="min-h-11 rounded-full border border-plum/15 px-3.5 text-sm font-semibold text-plum transition-colors hover:border-plum aria-pressed:border-plum aria-pressed:bg-plum/[0.06]">
                    {x.t}
                  </button>
                ))}
              </div>
              {vuelto !== null && (
                <p role="status" className={`mt-3 flex items-baseline justify-between rounded-[10px] px-4 py-2.5 text-sm font-semibold ${vuelto < 0 ? "bg-peligro/10 text-peligro" : "bg-exito/10 text-exito"}`}>
                  {vuelto < 0 ? "Falta" : "Vuelto"} <span className="text-xl font-extrabold tabular-nums">{soles(Math.abs(vuelto))}</span>
                </p>
              )}
            </div>
          )}

          <details className="group mt-4 rounded-[10px] border border-plum/10">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-semibold text-plum [&::-webkit-details-marker]:hidden">
              <span className="truncate">{clienteNombre || "Datos del cliente"} {!clienteNombre && <span className="font-normal text-plum-soft">(opcional)</span>}</span>
              <IconChevronDown size={14} className="shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <div className="grid gap-3 border-t border-plum/10 p-4">
              <div>
                <label className={ETIQUETA} htmlFor="venta-dni">DNI</label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="venta-dni"
                    value={clienteDni}
                    onChange={(e) => { setClienteDni(soloDni(e.target.value)); setAvisoDni(""); }}
                    inputMode="numeric"
                    maxLength={8}
                    placeholder="8 dígitos"
                    className={`${CAMPO} min-w-0 flex-1`}
                  />
                  <button type="button" onClick={consultarDni} disabled={clienteDni.length !== 8 || consultandoDni} className="shrink-0 rounded-full border border-plum/25 px-4 text-sm font-semibold text-plum transition-colors hover:border-plum disabled:opacity-50 disabled:hover:border-plum/25">
                    {consultandoDni ? <Spinner /> : "Buscar nombre"}
                  </button>
                </div>
                {dniMalo && <p className="mt-1 text-xs text-peligro">El DNI debe tener 8 dígitos.</p>}
                {avisoDni && <p role="status" className="mt-1 text-xs text-plum-soft">{avisoDni}</p>}
              </div>
              <label className={ETIQUETA}>Nombre<input value={clienteNombre} maxLength={160} onChange={(e) => setClienteNombre(e.target.value)} className={`${CAMPO} mt-1 w-full`} /></label>
              <label className={ETIQUETA}>Teléfono<input value={clienteTelefono} maxLength={20} onChange={(e) => setClienteTelefono(e.target.value)} inputMode="tel" className={`${CAMPO} mt-1 w-full`} /></label>
            </div>
          </details>

          {error && <p role="alert" className="mt-4 text-sm font-semibold text-peligro">{error}</p>}
          <button
            type="button"
            onClick={registrarVenta}
            disabled={registrando || items.length === 0 || (vuelto !== null && vuelto < 0) || dniMalo}
            className="mt-4 w-full rounded-full bg-plum py-3.5 font-semibold text-ivory transition-colors hover:bg-plum/85 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {registrando ? <><Spinner />Registrando...</> : items.length ? `Registrar venta de ${soles(total)}` : "Registrar venta"}
          </button>
        </section>
      </div>

      {/* Celular: el ticket queda debajo de los productos; esta barra lleva a él. */}
      {items.length > 0 && !ticketALaVista && (
        <button
          type="button"
          onClick={() => ticketRef.current?.scrollIntoView({ block: "start" })}
          className="boton-cobrar fixed inset-x-4 bottom-4 z-30 flex min-h-14 items-center justify-between rounded-full bg-plum px-6 font-semibold text-ivory shadow-lg active:scale-[0.98] lg:hidden"
        >
          <span>{unidades} {unidades === 1 ? "unidad" : "unidades"}</span>
          <span className="tabular-nums">Cobrar {soles(total)}</span>
        </button>
      )}

      {seleccion && (
        <Dialog labelledBy="titulo-variante" onClose={() => setSeleccion(null)} className="glass-strong max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl p-6">
          <div className="flex items-center gap-4 pr-8">
            <Foto src={seleccion.imagen_url} className="h-20 w-20 rounded-[12px]" />
            <div className="min-w-0">
              <h2 id="titulo-variante" className="text-lg font-bold text-plum">{seleccion.nombre}</h2>
              <p className="mt-0.5 text-xl font-extrabold tabular-nums text-plum">{soles(seleccion.precio_final)}</p>
            </div>
          </div>
          {seleccion.tallas?.length > 0 && (
            <Opciones titulo="Talla" opciones={seleccion.tallas} elegida={talla} alElegir={elegirTalla} hay={(t) => (seleccion.colores?.length ? seleccion.colores : [""]).some((c) => stockDe(seleccion, t, c) > 0)} />
          )}
          {seleccion.colores?.length > 0 && (
            <Opciones titulo="Color" opciones={seleccion.colores} elegida={color} alElegir={elegirColor} hay={(c) => (seleccion.tallas?.length ? seleccion.tallas : [""]).some((t) => stockDe(seleccion, t, c) > 0)} />
          )}
          <div className="mt-5 flex items-center justify-between gap-4">
            <p className={`text-sm ${maxSel <= 0 ? "font-semibold text-peligro" : "text-plum-soft"}`}>
              {stockSel <= 0 ? "Sin stock" : `${stockSel} en stock${yaSel ? `, ${yaSel} ya en la venta` : ""}`}
            </p>
            <Cantidad valor={cantidad} max={maxSel} nombre={seleccion.nombre} alCambiar={(d) => setCantidad((n) => Math.min(Math.max(1, n + d), Math.max(1, maxSel)))} />
          </div>
          {aviso && <p role="alert" className="mt-3 text-sm font-semibold text-peligro">{aviso}</p>}
          <button type="button" onClick={confirmarSeleccion} disabled={maxSel <= 0} className="mt-5 w-full rounded-full bg-plum py-3 font-semibold text-ivory transition-colors hover:bg-plum/85 disabled:cursor-not-allowed disabled:opacity-40">
            Agregar por {soles(seleccion.precio_final * cantidad)}
          </button>
          <button type="button" onClick={() => setSeleccion(null)} aria-label="Cerrar" className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full text-plum-soft hover:text-plum"><IconClose size={16} /></button>
        </Dialog>
      )}
    </div>
  );
}

const CAMPO = "h-11 rounded-[10px] border border-plum/20 bg-[var(--admin-surface)] px-3.5 text-sm text-plum placeholder:text-plum-soft focus:border-plum focus:outline-hidden";
const ETIQUETA = "block text-sm text-plum-soft";

function Foto({ src, className }) {
  if (!src) return <span aria-hidden="true" className={`grid shrink-0 place-items-center bg-plum/[0.05] text-plum-soft ${className}`}><IconPackage size={20} /></span>;
  return <ImagenOptimizada src={src} alt="" className={`shrink-0 bg-plum/[0.05] object-cover ${className}`} />;
}

// Un producto de la lista: se toca entero. La cifra de la esquina son las unidades ya en la venta.
function Ficha({ producto: p, enVenta, alTocar }) {
  return (
    <button
      type="button"
      onClick={alTocar}
      disabled={p.sin_stock}
      className={`relative block h-full w-full overflow-hidden rounded-[14px] border bg-[var(--admin-surface)] text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${enVenta ? "border-berry" : "border-plum/10 enabled:hover:border-plum/40"}`}
    >
      <Foto src={p.imagen_url} className="aspect-square w-full" />
      {enVenta > 0 && <span className="absolute right-2 top-2 grid h-7 min-w-7 place-items-center rounded-full bg-[#a53694] px-2 text-sm font-bold text-[#fff]"><span className="sr-only">En la venta: </span>{enVenta}</span>}
      <span className="block p-3">
        <span className="line-clamp-2 min-h-10 text-sm font-semibold leading-5 text-plum">{p.nombre}</span>
        <span className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2">
          <b className="tabular-nums text-plum">{soles(p.precio_final)}</b>
          <span className={`text-xs ${p.sin_stock ? "font-semibold text-peligro" : "text-plum-soft"}`}>{p.sin_stock ? "Agotado" : `${p.stock} en stock`}</span>
        </span>
      </span>
    </button>
  );
}

function Cantidad({ valor, max, nombre, alCambiar }) {
  const boton = "grid h-9 w-9 place-items-center rounded-full text-lg leading-none text-plum transition-colors hover:bg-plum/[0.08] disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <div className="inline-flex items-center rounded-full border border-plum/15">
      <button type="button" onClick={() => alCambiar(-1)} disabled={valor <= 1} aria-label={`Una unidad menos de ${nombre}`} className={boton}>−</button>
      <span aria-live="polite" className="min-w-6 text-center text-sm font-bold tabular-nums text-plum">{valor}</span>
      <button type="button" onClick={() => alCambiar(1)} disabled={valor >= max} aria-label={`Una unidad más de ${nombre}`} className={boton}>+</button>
    </div>
  );
}

function Opciones({ titulo, opciones, elegida, alElegir, hay }) {
  return (
    <div className="mt-5">
      <p className="text-sm font-semibold text-plum">{titulo}</p>
      <div role="group" aria-label={titulo} className="mt-2 flex flex-wrap gap-2">
        {opciones.map((o) => {
          const disponible = hay(o);
          return (
            <button
              key={o}
              type="button"
              aria-pressed={o === elegida}
              disabled={!disponible}
              onClick={() => alElegir(o)}
              className={`min-h-11 min-w-11 rounded-full border px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:line-through disabled:opacity-40 ${o === elegida ? "border-plum bg-plum text-ivory" : "border-plum/20 text-plum enabled:hover:border-plum"}`}
            >
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );
}
