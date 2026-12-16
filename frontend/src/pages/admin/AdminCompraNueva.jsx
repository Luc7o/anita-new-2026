import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../api/client.js";
import { rutaAdmin } from "../../lib/appMode.js";
import { useToast } from "../../context/ToastContext.jsx";
import { useConfirm } from "../../components/ConfirmDialog.jsx";
import { useBloquearSalida, useSinGuardar } from "../../hooks/useSinGuardar.js";
import { hoyISO, soles } from "../../formato.js";
import { ordenarTallas, textoVariante } from "../../utils/tallas.js";
import ErrorCarga from "../../components/ErrorCarga.jsx";
import ImagenOptimizada from "../../components/ImagenOptimizada.jsx";
import Spinner from "../../components/Spinner.jsx";
import { CAJA } from "../../components/admin/Tarjetas.jsx";
import { IconArrowLeft, IconCheck, IconPackage, IconPlus, IconSearch, IconTrash } from "../../components/Icons.jsx";
import { ETIQUETA_DOCUMENTO } from "./AdminCompras.jsx";
import Desplegable from "../../components/Desplegable.jsx";

// Registrar lo que llegó de un proveedor: se toca el producto en la lista, se escribe cuántas
// unidades llegaron de cada talla y color, y lo que costó cada una. Si es algo que la tienda aún
// no tiene, se da de alta aquí mismo con lo mínimo (nombre, categoría, tallas y colores): queda
// oculto en la tienda y el Inicio avisa que falta ponerle precio y fotos.

const CAMPO = "mt-1.5 block h-11 w-full rounded-[10px] border border-plum/20 bg-[var(--admin-surface)] px-3.5 text-sm text-plum placeholder:text-plum-soft focus:border-plum focus:outline-hidden";
const CELDA = "h-11 w-16 rounded-[10px] border border-plum/20 bg-[var(--admin-surface)] text-center font-bold tabular-nums text-plum placeholder:font-normal placeholder:text-plum/30 focus:border-plum focus:outline-hidden";
const ETIQUETA = "block text-sm font-semibold text-plum";
const POR_TANDA = 8;
const UNICA = "unica"; // producto sin tallas ni colores: una sola cantidad

const entero = (v) => /^\d+$/.test(v || "") && Number(v) > 0;
const unidadesDe = (l) => Object.values(l.cantidades).reduce((n, v) => n + (entero(v) ? Number(v) : 0), 0);
const subtotalDe = (l) => Math.round(unidadesDe(l) * (Number(l.costo) || 0) * 100) / 100;
// "36, 37 38" → ["36", "37", "38"], sin repetidos.
const separar = (texto) => [...new Map((texto || "").split(/[,;/]+|(?<=\d)\s+(?=\d)/).map((t) => t.trim()).filter(Boolean).map((t) => [t.toLowerCase(), t])).values()];
// Para comparar nombres sin mayúsculas, tildes ni espacios de más: «Botín  Chelsea» = «botin chelsea».
const comparable = (t) => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/\s+/).filter(Boolean).join(" ");
// Las combinaciones de un producto nuevo; la clave es "talla|color".
const combosNuevo = (l) => {
  const tallas = separar(l.tallas);
  const colores = separar(l.colores);
  return (tallas.length ? tallas : [""]).flatMap((t) => (colores.length ? colores : [""]).map((c) => ({ talla: t, color: c, clave: `${t}|${c}` })));
};
const unidadesNuevo = (l) => combosNuevo(l).reduce((n, c) => n + (entero(l.cantidades[c.clave]) ? Number(l.cantidades[c.clave]) : 0), 0);
const cuantas = (l) => (l.nuevo ? unidadesNuevo(l) : unidadesDe(l));
const subtotal = (l) => Math.round(cuantas(l) * (Number(l.costo) || 0) * 100) / 100;

export default function AdminCompraNueva() {
  const toast = useToast();
  const confirmar = useConfirm();
  const navigate = useNavigate();
  const cambios = useSinGuardar();
  useBloquearSalida(cambios);

  const [proveedores, setProveedores] = useState(null);
  const [proveedorId, setProveedorId] = useState(() => new URLSearchParams(window.location.search).get("proveedor") || "");
  const [precios, setPrecios] = useState({}); // precio acordado con el proveedor, por producto
  const [surtido, setSurtido] = useState(false); // el proveedor tiene productos anotados
  const [tipoDocumento, setTipoDocumento] = useState("factura");
  const [numeroDocumento, setNumeroDocumento] = useState("");
  const [fecha, setFecha] = useState(hoyISO());
  const [notas, setNotas] = useState("");

  // ?q=SKU (desde «Reponer» o «Registrar compra») llega con ese producto ya agregado.
  const llegada = useRef(new URLSearchParams(window.location.search).get("q") || "");
  const [busqueda, setBusqueda] = useState(llegada.current);
  const [soloProveedor, setSoloProveedor] = useState(false);
  const [limite, setLimite] = useState(POR_TANDA);
  const [lista, setLista] = useState(null); // { productos, total }
  const [errorLista, setErrorLista] = useState(false);
  const turno = useRef(0);

  const [lineas, setLineas] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const nuevos = useRef(0);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    api.adminProveedores().then((l) => setProveedores(l.filter((p) => p.activo))).catch(() => {
      setProveedores([]);
      toast.error("No se pudieron cargar los proveedores. Recarga la página.");
    });
    api.adminCategorias().then((c) => setCategorias(c.filter((x) => x.activo !== false))).catch(() => setCategorias([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Al elegir proveedor se sugiere como costo el precio acordado con él. Un costo escrito a mano no
  // se toca; uno sugerido por el proveedor anterior, sí.
  useEffect(() => {
    let vigente = true;
    const aplicar = (nuevos, hay) => {
      if (!vigente) return;
      setPrecios(nuevos);
      setSurtido(hay);
      setSoloProveedor(hay);
      setLineas((ls) => ls.map((l) => (!l.nuevo && (l.costo === "" || l.sugerido) ? { ...l, ...costoSugerido(nuevos, l.p.producto_id) } : l)));
    };
    if (!proveedorId) aplicar({}, false);
    else {
      api.adminProveedor(proveedorId).then((p) => {
        const suyos = (p.productos || []).filter((x) => x.activo);
        aplicar(Object.fromEntries(suyos.filter((x) => x.precio_compra != null).map((x) => [x.producto_id, x.precio_compra])), suyos.length > 0);
      }).catch(() => aplicar({}, false));
    }
    return () => { vigente = false; };
  }, [proveedorId]);

  const poner = (p) => setLineas((ls) => (ls.some((l) => l.p.producto_id === p.producto_id) ? ls : [...ls, { p, cantidades: {}, ...costoSugerido(precios, p.producto_id) }]));
  // Al agregar (o tocar uno ya agregado) se pasa directo a escribir sus cantidades.
  const [irA, setIrA] = useState(null); // { id }
  useEffect(() => {
    const ficha = irA && document.getElementById(`linea-${irA.id}`);
    ficha?.scrollIntoView({ block: "nearest" });
    ficha?.querySelector("input")?.focus({ preventScroll: true });
  }, [irA]);
  const agregar = (p) => {
    cambios.tocar();
    setError("");
    poner(p);
    setIrA({ id: p.producto_id });
  };
  // Algo que la tienda todavía no tiene: se agrega con el nombre que se buscó.
  const agregarNuevo = (nombre) => {
    cambios.tocar();
    setError("");
    const ref = `nuevo-${++nuevos.current}`;
    setLineas((ls) => [...ls, { nuevo: true, p: { producto_id: ref, nombre }, nombre, categoria_id: "", tallas: "", colores: "", cantidades: {}, costo: "", sugerido: false }]);
    setBusqueda("");
    setIrA({ id: ref });
  };

  // Sin buscar, primero lo agotado y lo que está por acabarse. Al buscar entran también los ocultos
  // de la tienda: se puede comprar algo antes de publicarlo.
  const cargar = useCallback(async () => {
    const t = ++turno.current;
    const q = busqueda.trim().split(/\s+/).join(" "); // "botin  chelsea" busca como "botin chelsea"
    try {
      const d = await api.adminAlmacenStock({
        orden: "urgencia", por_pagina: limite,
        ...(q ? { q, activo: "todos" } : soloProveedor && { proveedor_id: proveedorId, activo: "todos" }),
      });
      if (t !== turno.current) return;
      setErrorLista(false);
      const pedido = llegada.current && d.productos.find((p) => (p.sku || "").toLowerCase() === llegada.current.toLowerCase());
      llegada.current = "";
      if (pedido) {
        poner(pedido);
        setBusqueda("");
      } else setLista(d);
    } catch {
      if (t === turno.current) setErrorLista(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busqueda, limite, soloProveedor, proveedorId]);

  useEffect(() => {
    const espera = setTimeout(cargar, busqueda && !llegada.current ? 250 : 0);
    return () => clearTimeout(espera);
  }, [cargar, busqueda]);

  const editar = (id, cambio) => setLineas((ls) => ls.map((l) => (l.p.producto_id === id ? { ...l, ...cambio(l) } : l)));
  const quitar = (id) => {
    cambios.tocar();
    setLineas((ls) => ls.filter((l) => l.p.producto_id !== id));
  };

  const unidades = lineas.reduce((n, l) => n + cuantas(l), 0);
  const total = lineas.reduce((n, l) => n + subtotal(l), 0);

  // Marca el error y lleva al campo que hay que corregir.
  const fallar = (mensaje, campo) => {
    setError(mensaje);
    document.getElementById(campo)?.focus();
  };

  const guardar = async (e) => {
    e.preventDefault();
    setError("");
    if (!proveedorId) return fallar("Elige el proveedor.", "compra-proveedor");
    if (!fecha) return fallar("Elige la fecha de la compra.", "compra-fecha");
    if (!lineas.length) return fallar("Agrega al menos un producto.", "compra-buscar");
    for (const l of lineas) {
      const id = l.p.producto_id;
      if (l.nuevo) {
        const nombre = l.nombre.trim() || "el producto nuevo";
        if (l.nombre.trim().length < 2) return fallar("Escribe el nombre del producto nuevo.", `nombre-${id}`);
        if (!l.categoria_id) return fallar(`Elige la categoría de ${nombre}.`, `categoria-${id}`);
        const combos = combosNuevo(l);
        const malaN = combos.find((c) => (l.cantidades[c.clave] || "") !== "" && !/^\d+$/.test(l.cantidades[c.clave]));
        if (malaN) return fallar(`Las cantidades de ${nombre} deben ser números enteros.`, `cant-${id}-${malaN.clave}`);
        if (!unidadesNuevo(l)) return fallar(`Escribe cuántas unidades llegaron de ${nombre}, o quítalo de la compra.`, `cant-${id}-${combos[0].clave}`);
        if (l.costo === "" || !(Number(l.costo) >= 0)) return fallar(`Escribe cuánto costó cada unidad de ${nombre}.`, `costo-${id}`);
        continue;
      }
      const mala = Object.entries(l.cantidades).find(([, v]) => v !== "" && !/^\d+$/.test(v));
      if (mala) return fallar(`Las cantidades de ${l.p.nombre} deben ser números enteros.`, `cant-${id}-${mala[0]}`);
      if (!unidadesDe(l)) return fallar(`Escribe cuántas unidades llegaron de ${l.p.nombre}, o quítalo de la compra.`, `cant-${id}-${l.p.variantes[0]?.variante_id ?? UNICA}`);
      if (l.costo === "" || !(Number(l.costo) >= 0)) return fallar(`Escribe cuánto costó cada unidad de ${l.p.nombre}.`, `costo-${id}`);
    }

    const nuevas = lineas.filter((l) => l.nuevo);
    setGuardando(true);
    try {
      const compra = await api.adminCrearCompra({
        productos_nuevos: nuevas.map((l) => ({
          ref: l.p.producto_id,
          nombre: l.nombre.trim(),
          categoria_id: Number(l.categoria_id),
          tallas: separar(l.tallas),
          colores: separar(l.colores),
        })),
        proveedor_id: Number(proveedorId),
        tipo_documento: numeroDocumento.trim() ? tipoDocumento : null,
        numero_documento: numeroDocumento.trim() || null,
        fecha_compra: fecha,
        notas: notas.trim() || null,
        items: lineas.flatMap((l) => (l.nuevo
          ? combosNuevo(l).filter((c) => entero(l.cantidades[c.clave])).map((c) => ({
            nuevo: l.p.producto_id,
            talla: c.talla || null,
            color: c.color || null,
            cantidad: Number(l.cantidades[c.clave]),
            costo_unitario: Number(l.costo),
          }))
          : Object.entries(l.cantidades).filter(([, v]) => entero(v)).map(([clave, v]) => ({
          producto_id: l.p.producto_id,
          variante_id: clave === UNICA ? null : Number(clave),
          cantidad: Number(v),
          costo_unitario: Number(l.costo),
        })))),
      });
      cambios.limpiar();
      toast.success(`Compra ${compra.numero} registrada. El stock ya subió.`);
      if (nuevas.length) {
        // Lo recién creado: los productos de la compra que no se eligieron de la lista.
        const elegidos = new Set(lineas.filter((l) => !l.nuevo).map((l) => l.p.producto_id));
        const creados = [...new Map((compra.items || []).filter((d) => !elegidos.has(d.producto_id)).map((d) => [d.producto_id, d])).values()];
        const uno = creados.length === 1 ? creados[0] : null;
        const ahora = await confirmar({
          title: uno ? "Producto nuevo comprado" : `${creados.length} productos nuevos comprados`,
          message: uno
            ? `«${uno.producto_nombre}» ya está en el almacén. Ingresa su precio, sus datos y sus fotos para que salga a la venta.`
            : "Ya están en el almacén. Ingresa su precio, sus datos y sus fotos para que salgan a la venta. Te esperan en Pendientes, en el Inicio.",
          confirmText: uno ? "Completar ahora" : "Ver pendientes",
          cancelText: "Después",
        });
        if (ahora) return navigate(rutaAdmin(uno ? `/productos/${uno.producto_id}` : "/"));
      }
      navigate(rutaAdmin(`/compras/${compra.id}`));
    } catch (err) {
      setError(err.message || "No se pudo registrar la compra.");
      setGuardando(false);
    }
  };

  const proveedor = proveedores?.find((p) => String(p.id) === proveedorId);

  return (
    <form onSubmit={guardar} onInput={(e) => { setError(""); if (e.target.id !== "compra-buscar") cambios.tocar(); }} noValidate>
      <Link to={rutaAdmin("/compras")} className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-plum-soft hover:text-plum">
        <IconArrowLeft size={16} /> Compras
      </Link>
      <h1 className="mt-2 text-2xl font-extrabold text-plum">Nueva compra</h1>
      <p className="mt-0.5 text-sm text-plum-soft">Al registrarla, el stock sube de inmediato.</p>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem] lg:grid-rows-[auto_1fr] xl:grid-cols-[minmax(0,1fr)_24rem]">
        <section aria-labelledby="titulo-datos" className={`${CAJA} p-5`}>
          <h2 id="titulo-datos" className="text-base font-bold text-plum">Datos de la compra</h2>
          {proveedores?.length === 0 && (
            <p className="mt-3 rounded-[12px] bg-aviso/10 px-4 py-3 text-sm text-plum">No hay proveedores activos. <Link to={rutaAdmin("/proveedores")} className="font-semibold text-berry hover:underline">Agrega uno</Link> para registrar la compra.</p>
          )}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="compra-proveedor" className={ETIQUETA}>Proveedor</label>
              <Desplegable id="compra-proveedor" value={proveedorId} onChange={(e) => setProveedorId(e.target.value)} className={CAMPO}>
                <option value="">Elige un proveedor</option>
                {proveedores?.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </Desplegable>
            </div>
            <div>
              <label htmlFor="compra-fecha" className={ETIQUETA}>Fecha de la compra</label>
              <input id="compra-fecha" type="date" value={fecha} max={hoyISO()} onChange={(e) => setFecha(e.target.value)} className={CAMPO} />
            </div>
            <div>
              <label htmlFor="compra-tipo" className={ETIQUETA}>Documento <span className="font-normal text-plum-soft">(opcional)</span></label>
              <div className="flex gap-2">
                <Desplegable id="compra-tipo" value={tipoDocumento} onChange={(e) => setTipoDocumento(e.target.value)} className={`${CAMPO} !w-32 shrink-0`}>
                  {Object.entries(ETIQUETA_DOCUMENTO).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
                </Desplegable>
                <input aria-label="Número del documento" maxLength={40} value={numeroDocumento} onChange={(e) => setNumeroDocumento(e.target.value)} placeholder="F001-00123" className={`${CAMPO} min-w-0`} />
              </div>
            </div>
            <div>
              <label htmlFor="compra-notas" className={ETIQUETA}>Notas <span className="font-normal text-plum-soft">(opcional)</span></label>
              <input id="compra-notas" maxLength={1000} value={notas} onChange={(e) => setNotas(e.target.value)} className={CAMPO} />
            </div>
          </div>
        </section>

        {/* Qué agregar: a la derecha en computadora; en celular, antes de lo ya agregado */}
        <section aria-labelledby="titulo-agregar" className={`${CAJA} p-5 lg:sticky lg:top-6 lg:row-span-2`}>
          <h2 id="titulo-agregar" className="text-base font-bold text-plum">Agregar productos</h2>
          <div className="relative mt-3">
            <IconSearch size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-plum-soft" />
            <input
              id="compra-buscar"
              type="search"
              aria-label="Buscar producto por nombre o SKU"
              value={busqueda}
              onChange={(e) => { setBusqueda(e.target.value); setLimite(POR_TANDA); }}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault(); // Enter aquí busca; no registra la compra
                if (busqueda.trim() && lista?.productos.length === 1) { agregar(lista.productos[0]); setBusqueda(""); }
              }}
              placeholder="Nombre o SKU"
              autoComplete="off"
              maxLength={80}
              className="h-11 w-full rounded-full border border-plum/15 bg-transparent pl-11 pr-4 text-sm text-plum placeholder:text-plum-soft focus:border-plum focus:outline-hidden"
            />
          </div>
          {surtido && !busqueda.trim() && (
            <div role="group" aria-label="Qué productos mostrar" className="mt-3 flex flex-wrap gap-2">
              {[[true, `De ${proveedor?.nombre || "este proveedor"}`], [false, "Todos"]].map(([valor, texto]) => (
                <button key={texto} type="button" aria-pressed={soloProveedor === valor} onClick={() => { setSoloProveedor(valor); setLimite(POR_TANDA); }} className={`min-h-9 max-w-full truncate rounded-full border px-4 text-sm font-semibold transition-colors ${soloProveedor === valor ? "border-plum bg-plum text-ivory" : "border-plum/15 text-plum hover:border-plum"}`}>{texto}</button>
              ))}
            </div>
          )}

          {errorLista ? (
            <ErrorCarga className="mt-3" titulo="No se pudieron cargar los productos" onReintentar={cargar} />
          ) : !lista ? (
            <div aria-hidden="true" className="mt-4 grid gap-3">{Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton h-12 rounded-[10px]" />)}</div>
          ) : lista.productos.length === 0 ? (
            <p className="mt-4 py-6 text-center text-sm text-plum-soft">{busqueda.trim() ? <>Ningún producto coincide con «{busqueda.trim()}».</> : "No hay productos aquí."}</p>
          ) : null}
          {lista && !errorLista && busqueda.trim().length >= 2 && !lista.productos.some((p) => comparable(p.nombre) === comparable(busqueda)) && !lineas.some((l) => l.nuevo && comparable(l.nombre) === comparable(busqueda)) && (
            <button type="button" onClick={() => agregarNuevo(busqueda.trim())} className="mt-2 flex w-full items-center gap-3 rounded-[12px] border border-dashed border-plum/25 px-3 py-2.5 text-left transition-colors hover:border-plum hover:bg-plum/[0.04]">
              <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-berry/10 text-berry"><IconPlus size={18} /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-plum">Producto nuevo: «{busqueda.trim()}»</span>
                <span className="block text-xs text-plum-soft">{lista.productos.length ? "¿No es ninguno de los de arriba? " : ""}Lo agregas a la compra y luego le pones precio y fotos.</span>
              </span>
            </button>
          )}
          {!errorLista && lista?.productos.length > 0 && (
            <>
              <ul className="-mx-2 mt-3 max-h-80 overflow-y-auto lg:max-h-[calc(100vh-24rem)]">
                {lista.productos.map((p) => {
                  const puesto = lineas.some((l) => l.p.producto_id === p.producto_id);
                  return (
                    <li key={p.producto_id}>
                      <button type="button" onClick={() => agregar(p)} className="flex w-full items-center gap-3 rounded-[12px] px-2 py-2 text-left transition-colors hover:bg-plum/[0.05]">
                        <Foto p={p} className="h-12 w-12" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-plum">{p.nombre}</span>
                          <span className={`block text-sm ${p.estado === "agotado" ? "font-semibold text-peligro" : p.estado === "bajo" ? "font-semibold text-aviso" : "text-plum-soft"}`}>
                            {p.estado === "agotado" ? "Agotado" : p.estado === "bajo" ? `Quedan ${p.stock_total}` : `${p.stock_total} en stock`}
                            {!p.activo && <span className="font-normal text-plum-soft"> · Oculto en la tienda</span>}
                          </span>
                        </span>
                        {puesto
                          ? <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-exito"><IconCheck size={14} /> Agregado</span>
                          : <span className="shrink-0 text-sm font-semibold text-berry">Agregar</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {lista.productos.length < lista.total && limite < 100 && (
                <button type="button" onClick={() => setLimite((n) => Math.min(n + 20, 100))} className="mt-2 min-h-10 w-full rounded-full text-sm font-semibold text-berry hover:underline">Ver más productos</button>
              )}
            </>
          )}
        </section>

        <section aria-labelledby="titulo-llego" className="grid gap-3">
          <h2 id="titulo-llego" className="text-base font-bold text-plum">Qué llegó</h2>
          {lineas.length === 0 ? (
            <div className="rounded-[14px] border border-dashed border-plum/25 px-5 py-12 text-center">
              <IconPackage size={26} className="mx-auto text-plum-soft" />
              <p className="mt-2 text-sm text-plum-soft">Toca un producto de la lista para agregarlo. Si es nuevo, escribe su nombre en el buscador.</p>
            </div>
          ) : (
            lineas.map((l) => (l.nuevo
              ? <LineaNueva key={l.p.producto_id} l={l} categorias={categorias} editar={(c) => editar(l.p.producto_id, c)} quitar={() => quitar(l.p.producto_id)} />
              : <Linea key={l.p.producto_id} l={l} editar={(c) => editar(l.p.producto_id, c)} quitar={() => quitar(l.p.producto_id)} />))
          )}
        </section>
      </div>

      <div className={`${CAJA} sticky bottom-4 z-20 mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4 !shadow-lg sm:px-5`}>
        <div>
          <p className="text-xl font-extrabold tabular-nums text-plum">{soles(total)}</p>
          <p className="text-sm text-plum-soft">{unidades} {unidades === 1 ? "unidad" : "unidades"}</p>
        </div>
        {error && <p role="alert" className="order-last w-full text-sm font-semibold text-peligro sm:order-none sm:w-auto sm:flex-1 sm:text-right">{error}</p>}
        <button type="submit" disabled={guardando} className="inline-flex min-h-11 items-center rounded-full bg-plum px-6 text-sm font-semibold text-ivory transition-colors hover:bg-plum/85 disabled:opacity-50">
          {guardando ? <><Spinner />Registrando...</> : "Registrar compra"}
        </button>
      </div>
    </form>
  );
}

const costoSugerido = (precios, id) => (precios[id] != null ? { costo: String(precios[id]), sugerido: true } : { costo: "", sugerido: false });

const Foto = ({ p, className }) => (p.imagen_url
  ? <ImagenOptimizada src={p.imagen_url} className={`${className} shrink-0 rounded-[10px] object-cover`} />
  : <span aria-hidden="true" className={`${className} grid shrink-0 place-items-center rounded-[10px] bg-plum/[0.05] text-plum-soft`}><IconPackage size={18} /></span>);

// Un producto de la compra: cuántas llegaron de cada talla y color, y cuánto costó cada una.
function Linea({ l, editar, quitar }) {
  const { p, costo, cantidades } = l;
  const id = p.producto_id;
  const tallas = ordenarTallas([...new Set(p.variantes.map((v) => v.talla).filter(Boolean))]);
  const colores = [...new Set(p.variantes.map((v) => v.color).filter(Boolean))];
  const porTalla = tallas.length > 0 && tallas.length === p.variantes.length; // un solo color: no hace falta el cuadro
  const unidades = unidadesDe(l);
  const caro = costo !== "" && p.precio > 0 && Number(costo) >= p.precio;

  const celda = (clave, stock, nombre) => (
    <span className="inline-grid justify-items-center gap-1">
      <input
        id={`cant-${id}-${clave}`}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        placeholder="0"
        aria-label={`Cuántas llegaron de ${nombre}`}
        value={cantidades[clave] || ""}
        onChange={(e) => editar((x) => ({ cantidades: { ...x.cantidades, [clave]: e.target.value.trim() } }))}
        className={CELDA}
      />
      <span className={`text-xs ${stock <= 0 ? "font-semibold text-peligro" : "text-plum-soft"}`}>hay {stock}</span>
    </span>
  );
  const deVariante = (v) => (v ? celda(v.variante_id, v.stock, [p.nombre, textoVariante(v)].filter(Boolean).join(", ")) : <span className="text-plum-soft">–</span>);

  return (
    <article id={`linea-${id}`} aria-label={p.nombre} className={`${CAJA} scroll-mb-28 scroll-mt-20 p-4 sm:p-5`}>
      <div className="flex items-center gap-4">
        <Foto p={p} className="h-14 w-14" />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold text-plum" title={p.nombre}>{p.nombre}</h3>
          <p className="text-sm text-plum-soft"><span className="font-mono text-xs">{p.sku}</span> <span className="whitespace-nowrap">se vende a {soles(p.precio)}</span></p>
        </div>
        <button type="button" onClick={quitar} aria-label={`Quitar ${p.nombre} de la compra`} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-plum-soft transition-colors hover:bg-peligro/10 hover:text-peligro"><IconTrash size={17} /></button>
      </div>

      <div className="mt-4 flex flex-wrap items-start gap-x-10 gap-y-5">
        <fieldset className="min-w-0 max-w-full">
          <legend className={ETIQUETA}>Cuántas llegaron{porTalla && <span className="font-normal text-plum-soft"> por talla{colores.length === 1 && `, ${colores[0].toLowerCase()}`}</span>}</legend>
          {!porTalla && tallas.length > 0 && colores.length > 0 ? (
            <div className="mt-2 max-w-full overflow-x-auto">
              <table className="text-sm">
                <thead className="!bg-transparent"><tr><th scope="col" className="pr-4 text-left font-normal text-plum-soft">Talla</th>{colores.map((c) => <th key={c} scope="col" className="px-2 pb-1.5 text-center font-semibold text-plum">{c}</th>)}</tr></thead>
                <tbody>
                  {tallas.map((t) => (
                    <tr key={t}>
                      <th scope="row" className="pb-6 pr-4 text-left text-plum">{t}</th>
                      {colores.map((c) => <td key={c} className="px-2 pb-2 text-center">{deVariante(p.variantes.find((v) => v.talla === t && v.color === c))}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : p.variantes.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-4">
              {(porTalla ? tallas.map((t) => p.variantes.find((v) => v.talla === t)) : p.variantes).map((v) => (
                <li key={v.variante_id} className="grid justify-items-center gap-1.5 text-sm font-semibold text-plum">{v.talla || v.color || "Única"}{deVariante(v)}</li>
              ))}
            </ul>
          ) : <div className="mt-2">{celda(UNICA, p.stock_total, p.nombre)}</div>}
        </fieldset>

        <div className="w-52">
          <label htmlFor={`costo-${id}`} className={ETIQUETA}>Costo de cada una</label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-plum-soft">S/</span>
            <input id={`costo-${id}`} type="number" inputMode="decimal" min="0" step="0.01" value={costo} onChange={(e) => { const v = e.target.value; editar(() => ({ costo: v, sugerido: false })); }} className={`${CAMPO} pl-10 font-bold tabular-nums`} />
          </div>
          {l.sugerido ? (
            <p className="mt-1.5 text-xs text-plum-soft">Precio acordado con el proveedor</p>
          ) : caro ? (
            <p className="mt-1.5 text-xs font-semibold text-aviso">No ganas nada: lo vendes a {soles(p.precio)}</p>
          ) : costo === "" && p.costo_promedio != null && (
            <button type="button" onClick={() => editar(() => ({ costo: String(p.costo_promedio), sugerido: false }))} className="mt-1 min-h-8 text-left text-xs font-semibold text-berry hover:underline">Usar el costo promedio, {soles(p.costo_promedio)}</button>
          )}
        </div>

        <p className="ml-auto self-end text-right text-sm text-plum-soft">
          {unidades} {unidades === 1 ? "unidad" : "unidades"}
          <b className="block text-lg font-extrabold tabular-nums text-plum">{soles(subtotalDe(l))}</b>
        </p>
      </div>
    </article>
  );
}

// Un producto que la tienda aún no tiene: lo mínimo para darlo de alta y cuántas llegaron.
function LineaNueva({ l, categorias, editar, quitar }) {
  const id = l.p.producto_id;
  const nombre = l.nombre.trim() || "el producto nuevo";
  const tallas = separar(l.tallas);
  const colores = separar(l.colores);
  const unidades = unidadesNuevo(l);

  const celda = (t, c) => {
    const clave = `${t}|${c}`;
    return (
      <input
        id={`cant-${id}-${clave}`}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        placeholder="0"
        aria-label={`Cuántas llegaron de ${[nombre, t, c].filter(Boolean).join(", ")}`}
        value={l.cantidades[clave] || ""}
        onChange={(e) => editar((x) => ({ cantidades: { ...x.cantidades, [clave]: e.target.value.trim() } }))}
        className={CELDA}
      />
    );
  };

  return (
    <article id={`linea-${id}`} aria-label={nombre} className={`${CAJA} scroll-mb-28 scroll-mt-20 p-4 sm:p-5`}>
      <div className="flex items-start gap-4">
        <span aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center rounded-[10px] bg-berry/10 text-berry"><IconPlus size={20} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-berry">Producto nuevo</p>
          <p className="text-sm text-plum-soft">Queda oculto en la tienda hasta que le pongas precio y fotos.</p>
        </div>
        <button type="button" onClick={quitar} aria-label={`Quitar ${nombre} de la compra`} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-plum-soft transition-colors hover:bg-peligro/10 hover:text-peligro"><IconTrash size={17} /></button>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`nombre-${id}`} className={ETIQUETA}>Nombre</label>
          <input id={`nombre-${id}`} maxLength={150} value={l.nombre} onChange={(e) => { const v = e.target.value; editar(() => ({ nombre: v })); }} className={CAMPO} />
        </div>
        <div>
          <label htmlFor={`categoria-${id}`} className={ETIQUETA}>Categoría</label>
          <Desplegable id={`categoria-${id}`} value={l.categoria_id} onChange={(e) => { const v = e.target.value; editar(() => ({ categoria_id: v })); }} className={CAMPO}>
            <option value="">Elige una categoría</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </Desplegable>
        </div>
        <div>
          <label htmlFor={`tallas-${id}`} className={ETIQUETA}>Tallas <span className="font-normal text-plum-soft">(si tiene)</span></label>
          <input id={`tallas-${id}`} maxLength={200} value={l.tallas} onChange={(e) => { const v = e.target.value; editar(() => ({ tallas: v })); }} placeholder="36, 37, 38" className={CAMPO} />
        </div>
        <div>
          <label htmlFor={`colores-${id}`} className={ETIQUETA}>Colores <span className="font-normal text-plum-soft">(si tiene)</span></label>
          <input id={`colores-${id}`} maxLength={200} value={l.colores} onChange={(e) => { const v = e.target.value; editar(() => ({ colores: v })); }} placeholder="Negro, Camel" className={CAMPO} />
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-start gap-x-10 gap-y-5">
        <fieldset className="min-w-0 max-w-full">
          <legend className={ETIQUETA}>Cuántas llegaron</legend>
          {tallas.length > 0 && colores.length > 0 ? (
            <div className="mt-2 max-w-full overflow-x-auto">
              <table className="text-sm">
                <thead className="!bg-transparent"><tr><th scope="col" className="pr-4 text-left font-normal text-plum-soft">Talla</th>{colores.map((c) => <th key={c} scope="col" className="px-2 pb-1.5 text-center font-semibold text-plum">{c}</th>)}</tr></thead>
                <tbody>
                  {tallas.map((t) => (
                    <tr key={t}>
                      <th scope="row" className="pb-2 pr-4 text-left text-plum">{t}</th>
                      {colores.map((c) => <td key={c} className="px-2 pb-2 text-center">{celda(t, c)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : tallas.length > 0 || colores.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-4">
              {(tallas.length ? tallas.map((t) => [t, ""]) : colores.map((c) => ["", c])).map(([t, c]) => (
                <li key={t || c} className="grid justify-items-center gap-1.5 text-sm font-semibold text-plum">{t || c}{celda(t, c)}</li>
              ))}
            </ul>
          ) : <div className="mt-2">{celda("", "")}</div>}
        </fieldset>

        <div className="w-52">
          <label htmlFor={`costo-${id}`} className={ETIQUETA}>Costo de cada una</label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-plum-soft">S/</span>
            <input id={`costo-${id}`} type="number" inputMode="decimal" min="0" step="0.01" value={l.costo} onChange={(e) => { const v = e.target.value; editar(() => ({ costo: v })); }} className={`${CAMPO} pl-10 font-bold tabular-nums`} />
          </div>
        </div>

        <p className="ml-auto self-end text-right text-sm text-plum-soft">
          {unidades} {unidades === 1 ? "unidad" : "unidades"}
          <b className="block text-lg font-extrabold tabular-nums text-plum">{soles(subtotal(l))}</b>
        </p>
      </div>
    </article>
  );
}
