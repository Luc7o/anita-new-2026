import React, { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../api/client.js";
import { rutaAdmin } from "../../lib/appMode.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useConfirm } from "../../components/ConfirmDialog.jsx";
import { linkWhatsApp } from "../../hooks/useConfigTienda.js";
import { soles } from "../../formato.js";
import { PUEDE_GESTIONAR_PROVEEDORES, PUEDE_REGISTRAR_COMPRAS, PUEDE_VER_COMPRAS } from "../../roles.js";
import ErrorCarga from "../../components/ErrorCarga.jsx";
import ImagenOptimizada from "../../components/ImagenOptimizada.jsx";
import { SkeletonDetalleAdmin } from "../../components/admin/EsqueletosAdmin.jsx";
import { Tarjeta } from "../../components/admin/Tarjetas.jsx";
import { IconArrowLeft, IconPackage, IconSearch, IconTrash, IconWhatsApp } from "../../components/Icons.jsx";
import { fechaCorta } from "./AdminCompras.jsx";
import FormProveedor from "./proveedores/FormProveedor.jsx";

const SECUNDARIO = "inline-flex min-h-11 items-center gap-2 rounded-full border border-plum/25 px-5 text-sm font-semibold text-plum transition-colors hover:border-plum";

export default function AdminProveedorDetalle() {
  const { id } = useParams();
  return <Ficha key={id} id={id} />;
}

function Ficha({ id }) {
  const { usuario } = useAuth();
  const toast = useToast();
  const confirmar = useConfirm();
  const puedeGestionar = PUEDE_GESTIONAR_PROVEEDORES.includes(usuario?.rol);
  const puedeComprar = PUEDE_REGISTRAR_COMPRAS.includes(usuario?.rol);
  const veCompras = PUEDE_VER_COMPRAS.includes(usuario?.rol);

  const [proveedor, setProveedor] = useState(null);
  const [compras, setCompras] = useState(null);
  const [errorCarga, setErrorCarga] = useState("");
  const [editando, setEditando] = useState(false);

  const cargar = () => {
    setErrorCarga("");
    return api.adminProveedor(id).then(setProveedor).catch((err) => setErrorCarga(err.message || "Revisa tu conexión e inténtalo de nuevo."));
  };
  useEffect(() => {
    cargar();
    if (veCompras) api.adminCompras({ proveedor_id: id, estado: "recibida", por_pagina: 5 }).then(setCompras).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const volver = (
    <Link to={rutaAdmin("/proveedores")} className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-plum-soft hover:text-plum">
      <IconArrowLeft size={16} /> Proveedores
    </Link>
  );
  if (!proveedor) {
    if (!errorCarga) return <SkeletonDetalleAdmin etiqueta="Cargando proveedor" />;
    return <div>{volver}<ErrorCarga className="mt-4" titulo="No se pudo cargar el proveedor" mensaje={errorCarga} onReintentar={cargar} /></div>;
  }

  const p = proveedor;
  const productos = p.productos.filter((x) => x.activo && x.producto);
  const whatsapp = p.telefono?.startsWith("9") && linkWhatsApp(p.telefono);

  const cambiarEstado = async () => {
    if (p.activo && !(await confirmar({
      title: `¿Desactivar a ${p.nombre}?`,
      message: "Ya no saldrá al registrar una compra. Sus compras anteriores se conservan y puedes reactivarlo cuando quieras.",
      tone: "danger",
      confirmText: "Sí, desactivar",
      cancelText: "No, volver",
    }))) return;
    try {
      await api.adminActualizarProveedor(p.id, { activo: !p.activo });
      toast.success(p.activo ? "Proveedor desactivado" : "Proveedor reactivado");
      cargar();
    } catch (err) {
      toast.error(err.message || "No se pudo cambiar el estado del proveedor");
    }
  };

  const agregar = async (producto) => {
    try {
      const nuevo = await api.adminAgregarProductoProveedor(p.id, { producto_id: producto.producto_id, precio_compra: null });
      setProveedor((x) => ({ ...x, productos: [...x.productos.filter((y) => y.id !== nuevo.id), nuevo] }));
      return nuevo.id;
    } catch (err) {
      toast.error(err.message || "No se pudo agregar el producto");
      return null;
    }
  };

  const quitar = async (rel) => {
    if (!(await confirmar({
      title: `¿Quitar ${rel.producto.nombre}?`,
      message: "Solo deja de figurar como producto de este proveedor. No se borra de tu catálogo ni cambia su stock.",
      tone: "danger",
      confirmText: "Sí, quitar",
      cancelText: "No, volver",
    }))) return;
    try {
      await api.adminQuitarProductoProveedor(p.id, rel.id);
      setProveedor((x) => ({ ...x, productos: x.productos.filter((y) => y.id !== rel.id) }));
      toast.success("Producto quitado del proveedor");
    } catch (err) {
      toast.error(err.message || "No se pudo quitar el producto");
    }
  };

  const guardarPrecio = async (rel, precio) => {
    const nuevo = await api.adminActualizarProductoProveedor(p.id, rel.id, { precio_compra: precio });
    setProveedor((x) => ({ ...x, productos: x.productos.map((y) => (y.id === nuevo.id ? nuevo : y)) }));
  };

  const datos = [["Contacto", p.contacto_nombre], ["Teléfono", p.telefono && <a href={`tel:${p.telefono}`} className="hover:underline">{p.telefono}</a>], ["Correo", p.email && <a href={`mailto:${p.email}`} className="hover:underline">{p.email}</a>], ["Dirección", p.direccion], ["RUC", p.ruc], ["Notas", p.notas]].filter(([, v]) => v);

  return (
    <div>
      {volver}
      <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold text-plum wrap-anywhere">{p.nombre}</h1>
          {!p.activo && <p className="mt-1 text-sm font-semibold text-peligro">Desactivado: no sale al registrar una compra.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {whatsapp && <a href={whatsapp} target="_blank" rel="noreferrer" className={SECUNDARIO}><IconWhatsApp size={17} /> WhatsApp</a>}
          {puedeComprar && p.activo && <Link to={`${rutaAdmin("/compras/nueva")}?proveedor=${p.id}`} className="inline-flex min-h-11 items-center rounded-full bg-plum px-6 text-sm font-semibold text-ivory transition-colors hover:bg-plum/85">Registrar compra</Link>}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Tarjeta titulo="Qué te vende" nota="El costo que anotes aquí se llena solo al registrar una compra.">
          {puedeGestionar && <Agregar yaEstan={new Set(productos.map((x) => x.producto_id))} agregar={agregar} />}
          {productos.length === 0 ? (
            <p className="py-8 text-center text-sm text-plum-soft">{puedeGestionar ? "Busca un producto para anotar el primero." : "Todavía no hay productos anotados."}</p>
          ) : (
            <ul className={`divide-y divide-plum/10 ${puedeGestionar ? "mt-4" : ""}`}>
              {productos.map((rel) => <Producto key={rel.id} rel={rel} puedeGestionar={puedeGestionar} guardar={(precio) => guardarPrecio(rel, precio)} quitar={() => quitar(rel)} />)}
            </ul>
          )}
        </Tarjeta>

        <div className="grid gap-4">
          <Tarjeta titulo="Datos" accion={puedeGestionar && <button type="button" onClick={() => setEditando(true)} className="-my-2 min-h-10 text-sm font-semibold text-berry hover:underline">Editar</button>}>
            {datos.length === 0 ? <p className="text-sm text-plum-soft">Solo tienes su nombre. Agrega un teléfono para escribirle desde aquí.</p> : (
              <dl className="grid gap-3 text-sm">
                {datos.map(([titulo, valor]) => <div key={titulo}><dt className="text-plum-soft">{titulo}</dt><dd className="whitespace-pre-line font-semibold text-plum wrap-anywhere">{valor}</dd></div>)}
              </dl>
            )}
          </Tarjeta>

          {compras && (
            <Tarjeta titulo="Compras" nota={compras.total > 0 && `${compras.total} en total, por ${soles(compras.monto_comprado)}`}>
              {compras.total === 0 ? <p className="text-sm text-plum-soft">Todavía no registras compras a este proveedor.</p> : (
                <ul className="-my-2 divide-y divide-plum/10">
                  {compras.compras.map((c) => (
                    <li key={c.id}>
                      <Link to={rutaAdmin(`/compras/${c.id}`)} className="group flex min-h-11 items-center justify-between gap-3 py-2 text-sm">
                        <span><b className="text-plum group-hover:underline">{c.numero}</b> <span className="ml-1 text-plum-soft">{fechaCorta(c.fecha_compra)}</span></span>
                        <b className="tabular-nums text-plum">{soles(c.total)}</b>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Tarjeta>
          )}

          {puedeGestionar && (
            <button type="button" onClick={cambiarEstado} className={`min-h-11 justify-self-start px-1 text-sm font-semibold hover:underline ${p.activo ? "text-peligro" : "text-exito"}`}>
              {p.activo ? "Desactivar proveedor" : "Reactivar proveedor"}
            </button>
          )}
        </div>
      </div>

      {editando && (
        <FormProveedor
          proveedor={p}
          onCerrar={() => setEditando(false)}
          onGuardado={(nuevo) => {
            setProveedor((x) => ({ ...x, ...nuevo }));
            setEditando(false);
            toast.success("Datos guardados");
          }}
        />
      )}
    </div>
  );
}

const Foto = ({ url, className }) => (url
  ? <ImagenOptimizada src={url} className={`${className} shrink-0 rounded-[10px] object-cover`} />
  : <span aria-hidden="true" className={`${className} grid shrink-0 place-items-center rounded-[10px] bg-plum/[0.05] text-plum-soft`}><IconPackage size={18} /></span>);

// Buscar en el catálogo y agregar con un toque; luego se escribe su costo en la lista.
function Agregar({ yaEstan, agregar }) {
  const [q, setQ] = useState("");
  const [encontrados, setEncontrados] = useState(null);
  const [error, setError] = useState(false);
  const [poniendo, setPoniendo] = useState(false);
  const [nuevo, setNuevo] = useState(null);
  const turno = useRef(0);
  const texto = q.trim();

  useEffect(() => {
    const t = ++turno.current;
    if (!texto) return setEncontrados(null);
    const espera = setTimeout(() => {
      api.adminAlmacenStock({ q: texto, activo: "todos", por_pagina: 8 })
        .then((d) => { if (t === turno.current) { setEncontrados(d.productos); setError(false); } })
        .catch(() => { if (t === turno.current) setError(true); });
    }, 250);
    return () => clearTimeout(espera);
  }, [texto]);

  useEffect(() => { if (nuevo) document.getElementById(`costo-${nuevo}`)?.focus(); }, [nuevo]);

  const elegir = async (p) => {
    setPoniendo(true);
    const id = await agregar(p);
    setPoniendo(false);
    if (!id) return;
    setQ("");
    setNuevo(id);
  };
  const libres = encontrados?.filter((p) => !yaEstan.has(p.producto_id));

  return (
    <div>
      <div className="relative">
        <IconSearch size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-plum-soft" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar un producto para agregarlo" placeholder="Buscar un producto para agregarlo" autoComplete="off" maxLength={80} className="h-11 w-full rounded-full border border-plum/15 bg-transparent pl-11 pr-4 text-sm text-plum placeholder:text-plum-soft focus:border-plum focus:outline-hidden" />
      </div>
      {texto && error && <p role="alert" className="mt-3 text-sm font-semibold text-peligro">No se pudo buscar. Revisa tu conexión.</p>}
      {texto && !error && libres && (
        <ul className="mt-2 rounded-[12px] bg-plum/[0.04] p-2">
          {libres.length === 0 && <li className="px-2 py-3 text-sm text-plum-soft">{encontrados.length ? "Lo que buscas ya está en la lista." : `Ningún producto coincide con «${texto}».`}</li>}
          {libres.map((p) => (
            <li key={p.producto_id}>
              <button type="button" disabled={poniendo} onClick={() => elegir(p)} className="flex w-full items-center gap-3 rounded-[12px] px-2 py-2 text-left transition-colors hover:bg-plum/[0.06] disabled:opacity-60">
                <Foto url={p.imagen_url} className="h-10 w-10" />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-plum">{p.nombre} <span className="ml-1 font-mono text-xs font-normal text-plum-soft">{p.sku}</span></span>
                <span className="shrink-0 text-sm font-semibold text-berry">Agregar</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Un producto del proveedor. El costo se guarda al salir del campo o con Enter.
function Producto({ rel, puedeGestionar, guardar, quitar }) {
  const toast = useToast();
  const { producto, precio_compra: precio } = rel;
  const texto = precio == null ? "" : Number(precio).toFixed(2);
  const [valor, setValor] = useState(texto);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => setValor(texto), [texto]);

  const alSalir = async () => {
    const n = valor === "" ? null : Number(valor);
    if (n === precio) return setValor(texto);
    if (n != null && !(n >= 0)) {
      toast.error("El costo debe ser un número de 0 o más");
      return setValor(texto);
    }
    setGuardando(true);
    try {
      await guardar(n);
      toast.success(n == null ? "Costo borrado" : `Costo guardado: ${soles(n)}`);
    } catch (err) {
      toast.error(err.message || "No se pudo guardar el costo");
      setValor(texto);
    }
    setGuardando(false);
  };

  const ganancia = precio != null ? producto.precio - precio : null;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3">
      <div className="flex min-w-0 flex-[1_1_15rem] items-center gap-3.5">
        <Foto url={producto.imagen_url} className="h-12 w-12" />
        <div className="min-w-0">
          <p className="truncate font-semibold text-plum" title={producto.nombre}>{producto.nombre}</p>
          <p className="text-sm text-plum-soft">
            <span className={producto.estado_stock === "agotado" ? "font-semibold text-peligro" : producto.estado_stock === "bajo" ? "font-semibold text-aviso" : ""}>{producto.stock > 0 ? `${producto.stock} en stock` : "Agotado"}</span>
            {" · "}se vende a {soles(producto.precio)}
          </p>
        </div>
      </div>
      <div className="ml-auto flex items-center gap-2">
        <div className="text-right">
          {puedeGestionar ? (
            <label className="flex items-center gap-2 text-sm text-plum-soft">
              Costo
              <span className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2">S/</span>
                <input id={`costo-${rel.id}`} type="number" inputMode="decimal" min="0" step="0.01" aria-label={`Costo de ${producto.nombre}`} value={valor} disabled={guardando} onChange={(e) => setValor(e.target.value)} onFocus={(e) => e.target.select()} onBlur={alSalir} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} className="h-10 w-28 rounded-[10px] border border-plum/20 bg-transparent pl-9 pr-2 font-semibold tabular-nums text-plum focus:border-plum focus:outline-hidden disabled:opacity-60" />
              </span>
            </label>
          ) : <p className="text-sm text-plum">{precio == null ? "Sin costo" : `Costo ${soles(precio)}`}</p>}
          {ganancia != null && <p className={`mt-1 text-xs ${ganancia > 0 ? "text-plum-soft" : "font-semibold text-aviso"}`}>{ganancia > 0 ? `Ganas ${soles(ganancia)} en cada una` : "No ganas nada a este costo"}</p>}
        </div>
        {puedeGestionar && <button type="button" onClick={quitar} aria-label={`Quitar ${producto.nombre} de este proveedor`} className="grid h-10 w-10 place-items-center rounded-full text-plum-soft transition-colors hover:bg-peligro/10 hover:text-peligro"><IconTrash size={17} /></button>}
      </div>
    </li>
  );
}
