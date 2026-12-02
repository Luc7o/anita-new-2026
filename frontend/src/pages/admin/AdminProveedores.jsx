import { rutaAdmin } from "../../lib/appMode.js";
import { useConfirm } from "../../components/ConfirmDialog.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import Spinner from "../../components/Spinner.jsx";
import { SkeletonFilasAdmin } from "../../components/admin/EsqueletosAdmin.jsx";
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { PUEDE_GESTIONAR_PROVEEDORES } from "../../roles.js";
import { soloTexto, soloNumeros, soloRuc } from "../../validacion.js";
import { useFocusTrap } from "../../hooks/useFocusTrap.js";
import { useSinGuardar } from "../../hooks/useSinGuardar.js";
import Paginador from "../../components/Paginador.jsx";
import { usePaginacion } from "../../hooks/usePaginacion.js";
import BarraFiltros, { SelectFiltro, coincide } from "../../components/admin/BarraFiltros.jsx";

const VACIO = { nombre: "", contacto_nombre: "", telefono: "", email: "", direccion: "", ruc: "", notas: "" };

export default function AdminProveedores() {
  const toast = useToast();
  const confirmar = useConfirm();
  const { usuario } = useAuth();
  const puedeGestionar = PUEDE_GESTIONAR_PROVEEDORES.includes(usuario?.rol);

  const [proveedores, setProveedores] = useState([]);
  const [cargandoLista, setCargandoLista] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("");
  const proveedoresVisibles = proveedores.filter(
    (p) =>
      coincide(busqueda, p.nombre, p.contacto_nombre, p.email, p.telefono, p.ruc) &&
      (filtroEstado === "" || (filtroEstado === "activo") === Boolean(p.activo))
  );
  const pag = usePaginacion(proveedoresVisibles, 10);
  const [productosDisponibles, setProductosDisponibles] = useState([]);
  const [form, setForm] = useState(VACIO);
  const [editandoId, setEditandoId] = useState(null);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [busquedaProducto, setBusquedaProducto] = useState("");

  // Productos elegidos: mapa producto_id -> { precio_compra, relacion_id? }
  // relacion_id solo existe si el vínculo ya estaba guardado (modo edición).
  const [seleccion, setSeleccion] = useState({});

  const cargar = () => api.adminProveedores().then(setProveedores);

  useEffect(() => {
    cargar().finally(() => setCargandoLista(false));
    api.adminProductos({ por_pagina: 200 }).then((data) => setProductosDisponibles(data.productos || []));
  }, []);

  const actualizarCampo = (campo) => (e) => setForm({ ...form, [campo]: e.target.value });
  const actualizarTexto = (campo) => (e) => setForm({ ...form, [campo]: soloTexto(e.target.value) });
  const actualizarTelefono = (e) => setForm({ ...form, telefono: soloNumeros(e.target.value) });
  const actualizarRuc = (e) => setForm({ ...form, ruc: soloRuc(e.target.value) });

  const nuevo = () => {
    setEditandoId(null);
    setForm(VACIO);
    setSeleccion({});
    setBusquedaProducto("");
    setError("");
    setMostrarForm(true);
  };

  const editar = async (p) => {
    setEditandoId(p.id);
    setForm({
      nombre: p.nombre,
      contacto_nombre: p.contacto_nombre || "",
      telefono: p.telefono || "",
      email: p.email || "",
      direccion: p.direccion || "",
      ruc: p.ruc || "",
      notas: p.notas || "",
    });
    setBusquedaProducto("");
    setError("");
    setMostrarForm(true);

    // Cargamos el detalle para saber qué productos ya tiene vinculados
    const detalle = await api.adminProveedor(p.id);
    const nuevaSeleccion = {};
    for (const pp of detalle.productos) {
      nuevaSeleccion[pp.producto_id] = {
        precio_compra: pp.precio_compra != null ? String(pp.precio_compra) : "",
        relacion_id: pp.id,
      };
    }
    setSeleccion(nuevaSeleccion);
  };

  const alternarProducto = (productoId) => {
    setSeleccion((prev) => {
      const copia = { ...prev };
      if (copia[productoId]) {
        delete copia[productoId];
      } else {
        copia[productoId] = { precio_compra: "" };
      }
      return copia;
    });
  };

  const cambiarPrecioProducto = (productoId, valor) => {
    setSeleccion((prev) => ({
      ...prev,
      [productoId]: { ...prev[productoId], precio_compra: valor },
    }));
  };

  const guardar = async (e) => {
    e.preventDefault();
    setError("");
    setGuardando(true);
    try {
      let proveedorId = editandoId;
      if (editandoId) {
        await api.adminActualizarProveedor(editandoId, form);
      } else {
        const creado = await api.adminCrearProveedor(form);
        proveedorId = creado.id;
      }

      // Sincronizamos los productos vinculados (agregar nuevos, actualizar
      // precio de los que ya estaban, quitar los que se desmarcaron).
      const entradasSeleccion = Object.entries(seleccion);
      for (const [productoId, datos] of entradasSeleccion) {
        const precio_compra = datos.precio_compra === "" ? null : datos.precio_compra;
        if (datos.relacion_id) {
          await api.adminActualizarProductoProveedor(proveedorId, datos.relacion_id, { precio_compra });
        } else {
          await api.adminAgregarProductoProveedor(proveedorId, { producto_id: productoId, precio_compra });
        }
      }
      if (editandoId) {
        const detalleActual = await api.adminProveedor(proveedorId);
        for (const pp of detalleActual.productos) {
          if (!seleccion[pp.producto_id]) {
            await api.adminQuitarProductoProveedor(proveedorId, pp.id);
          }
        }
      }

      toast.success(editandoId ? "Proveedor actualizado" : "Proveedor creado");
      setMostrarForm(false);
      cargar();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const eliminar = async (p) => {
    const ok = await confirmar({
      title: `¿Desactivar al proveedor "${p.nombre}"?`,
      tone: "danger",
      confirmText: "Desactivar",
    });
    if (!ok) return;
    try {
      await api.adminEliminarProveedor(p.id);
      toast.success("Proveedor desactivado");
      cargar();
    } catch (err) {
      toast.error(err.message || "No se pudo desactivar el proveedor");
    }
  };

  const productosFiltrados = productosDisponibles.filter((prod) =>
    prod.nombre.toLowerCase().includes(busquedaProducto.toLowerCase())
  );

  const cambios = useSinGuardar();
  useEffect(() => { if (mostrarForm) cambios.limpiar(); }, [mostrarForm, cambios.limpiar]);
  const cerrarForm = async () => { if (await cambios.puedeSalir()) setMostrarForm(false); };
  const refDialogo = useFocusTrap(mostrarForm, cerrarForm);

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-plum">Proveedores</h1>
          <p className="mt-0.5 text-sm text-plum-soft">Quién te surte y qué productos te vende cada uno.</p>
        </div>
        {puedeGestionar && (
          <button
            onClick={nuevo}
            className="rounded-[10px] bg-berry px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-berry-dark"
          >
            + Nuevo proveedor
          </button>
        )}
      </div>

      <BarraFiltros
        busqueda={busqueda}
        onBusqueda={(v) => { setBusqueda(v); pag.setPagina(1); }}
        placeholder="Buscar proveedor o contacto"
        hayFiltros={Boolean(busqueda || filtroEstado)}
        onLimpiar={() => { setBusqueda(""); setFiltroEstado(""); pag.setPagina(1); }}
      >
        <SelectFiltro etiqueta="Estado" value={filtroEstado} onChange={(v) => { setFiltroEstado(v); pag.setPagina(1); }}>
          <option value="">Estado: Todos</option>
          <option value="activo">Activo</option>
          <option value="inactivo">Inactivo</option>
        </SelectFiltro>
      </BarraFiltros>

      <Paginador pagina={pag.pagina} porPagina={pag.porPagina} total={pag.total} onCambiar={pag.setPagina} className="mb-2" />
      <div className="glass hidden overflow-x-auto rounded-2xl md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-white text-xs uppercase tracking-wide text-plum-soft">
            <tr>
              <th className="px-4 py-3">Nombre</th>
              <th className="px-4 py-3">Contacto</th>
              <th className="px-4 py-3">Teléfono</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Productos</th>
              <th className="px-4 py-3">Estado</th>
              {puedeGestionar && <th className="px-4 py-3"></th>}
            </tr>
          </thead>
          <tbody>
            {pag.items.map((p) => (
              <tr key={p.id} className="border-t border-white/40">
                <td className="px-4 py-3 font-medium text-plum">{p.nombre}</td>
                <td className="px-4 py-3 text-plum-soft">{p.contacto_nombre || "—"}</td>
                <td className="px-4 py-3 text-plum-soft">{p.telefono || "—"}</td>
                <td className="px-4 py-3 text-plum-soft">{p.email || "—"}</td>
                <td className="px-4 py-3">
                  <Link to={rutaAdmin(`/proveedores/${p.id}`)} className="text-berry hover:underline">
                    {p.cantidad_productos} producto{p.cantidad_productos === 1 ? "" : "s"}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                      p.activo ? "bg-berry/10 text-berry-dark" : "bg-plum/10 text-plum-soft"
                    }`}
                  >
                    {p.activo ? "Activo" : "Inactivo"}
                  </span>
                </td>
                {puedeGestionar && (
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => editar(p)} className="mr-2 text-berry hover:underline">
                      Editar
                    </button>
                    <button onClick={() => eliminar(p)} className="text-plum-soft hover:text-berry">
                      Desactivar
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {cargandoLista && <SkeletonFilasAdmin etiqueta="Cargando lista" />}
        {!cargandoLista && pag.total === 0 && (
          <p className="p-6 text-center text-plum-soft">{proveedores.length === 0 ? "No hay proveedores todavía." : "No hay proveedores con esa búsqueda."}</p>
        )}
      </div>

      {/* Tarjetas — solo móvil/tablet */}
      <div className="space-y-3 md:hidden">
        {pag.items.map((p) => (
          <div key={p.id} className="glass rounded-2xl p-4">
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium text-plum">{p.nombre}</p>
              <span
                className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold ${
                  p.activo ? "bg-berry/10 text-berry-dark" : "bg-plum/10 text-plum-soft"
                }`}
              >
                {p.activo ? "Activo" : "Inactivo"}
              </span>
            </div>
            {p.contacto_nombre && <p className="text-sm text-plum-soft">{p.contacto_nombre}</p>}
            <p className="text-xs text-plum-soft">
              {[p.telefono, p.email].filter(Boolean).join(" · ") || "Sin contacto"}
            </p>
            {puedeGestionar && (
              <div className="mt-2 flex gap-3 text-sm">
                <button onClick={() => editar(p)} className="text-berry hover:underline">
                  Editar
                </button>
                <button onClick={() => eliminar(p)} className="text-plum-soft hover:text-berry">
                  Desactivar
                </button>
              </div>
            )}
          </div>
        ))}
        {cargandoLista && <SkeletonFilasAdmin etiqueta="Cargando lista" />}
        {!cargandoLista && pag.total === 0 && (
          <p className="glass rounded-2xl p-6 text-center text-plum-soft">
            No hay proveedores todavía.
          </p>
        )}
      </div>

      {mostrarForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            className="absolute inset-0 animate-fade-in bg-plum/30 backdrop-blur-xs"
            onClick={cerrarForm}
            aria-label="Cerrar"
          />
          <form
            ref={refDialogo}
            role="dialog"
            aria-modal="true"
            aria-labelledby="proveedor-form-titulo"
            tabIndex={-1}
            onSubmit={guardar}
            onInput={cambios.tocar}
            className="animate-scale-in glass-strong relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl p-6 shadow-glass-lg sm:p-8"
          >
            <h2 id="proveedor-form-titulo" className="mb-4 text-lg font-bold text-plum">
              {editandoId ? "Editar proveedor" : "Nuevo proveedor"}
            </h2>

            <div className="space-y-3">
              <div>
                <label htmlFor="prov-nombre" className="mb-1 block text-xs font-medium text-plum-soft">
                  Nombre / razón social
                </label>
                <input
                  id="prov-nombre"
                  required
                  maxLength={150}
                  value={form.nombre}
                  onChange={actualizarCampo("nombre")}
                  className="w-full rounded-2xl bg-white px-4 py-2.5 text-plum focus:outline-hidden"
                />
              </div>
              <div>
                <label htmlFor="prov-contacto" className="mb-1 block text-xs font-medium text-plum-soft">
                  Persona de contacto
                </label>
                <input
                  id="prov-contacto"
                  maxLength={120}
                  value={form.contacto_nombre}
                  onChange={actualizarTexto("contacto_nombre")}
                  className="w-full rounded-2xl bg-white px-4 py-2.5 text-plum focus:outline-hidden"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prov-telefono" className="mb-1 block text-xs font-medium text-plum-soft">
                    Teléfono
                  </label>
                  <input
                    id="prov-telefono"
                    inputMode="numeric"
                    maxLength={9}
                    value={form.telefono}
                    onChange={actualizarTelefono}
                    className="w-full rounded-2xl bg-white px-4 py-2.5 text-plum focus:outline-hidden"
                  />
                </div>
                <div>
                  <label htmlFor="prov-ruc" className="mb-1 block text-xs font-medium text-plum-soft">
                    RUC (opcional)
                  </label>
                  <input
                    id="prov-ruc"
                    inputMode="numeric"
                    maxLength={11}
                    value={form.ruc}
                    onChange={actualizarRuc}
                    className="w-full rounded-2xl bg-white px-4 py-2.5 text-plum focus:outline-hidden"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="prov-email" className="mb-1 block text-xs font-medium text-plum-soft">
                  Email
                </label>
                <input
                  id="prov-email"
                  type="email"
                  maxLength={120}
                  value={form.email}
                  onChange={actualizarCampo("email")}
                  className="w-full rounded-2xl bg-white px-4 py-2.5 text-plum focus:outline-hidden"
                />
              </div>
              <div>
                <label htmlFor="prov-direccion" className="mb-1 block text-xs font-medium text-plum-soft">
                  Dirección
                </label>
                <input
                  id="prov-direccion"
                  maxLength={200}
                  value={form.direccion}
                  onChange={actualizarCampo("direccion")}
                  className="w-full rounded-2xl bg-white px-4 py-2.5 text-plum focus:outline-hidden"
                />
              </div>
              <div>
                <label htmlFor="prov-notas" className="mb-1 block text-xs font-medium text-plum-soft">
                  Notas (qué le compras, condiciones, etc.)
                </label>
                <textarea
                  id="prov-notas"
                  rows={2}
                  maxLength={500}
                  value={form.notas}
                  onChange={actualizarCampo("notas")}
                  className="w-full rounded-2xl bg-white px-4 py-2.5 text-plum focus:outline-hidden"
                />
              </div>
            </div>

            <div className="mt-4">
              <h3 className="mb-2 text-sm font-semibold text-plum-soft">
                Productos que vende ({Object.keys(seleccion).length} seleccionado
                {Object.keys(seleccion).length === 1 ? "" : "s"})
              </h3>
              <input
                placeholder="Buscar producto..."
                value={busquedaProducto}
                onChange={(e) => setBusquedaProducto(e.target.value)}
                className="mb-2 w-full rounded-2xl bg-white px-4 py-2 text-sm text-plum focus:outline-hidden"
              />
              <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-2xl bg-white p-2">
                {productosFiltrados.length === 0 && (
                  <p className="p-2 text-sm text-plum-soft">No se encontraron productos.</p>
                )}
                {productosFiltrados.map((prod) => {
                  const marcado = Boolean(seleccion[prod.id]);
                  return (
                    <div
                      key={prod.id}
                      className="flex items-center gap-2 rounded-xl bg-white px-3 py-2"
                    >
                      <label className="flex flex-1 items-center gap-2 text-sm text-plum">
                        <input
                          type="checkbox"
                          checked={marcado}
                          onChange={() => alternarProducto(prod.id)}
                          className="h-4 w-4 accent-berry"
                        />
                        {prod.nombre} {prod.sku ? `(${prod.sku})` : ""}
                      </label>
                      {marcado && (
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="Costo S/"
                          value={seleccion[prod.id].precio_compra}
                          onChange={(e) => cambiarPrecioProducto(prod.id, e.target.value)}
                          className="w-24 rounded-lg bg-white px-2 py-1 text-xs text-plum focus:outline-hidden"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {error && <p className="mt-3 text-sm text-berry-dark" role="alert">{error}</p>}

            <div className="mt-5 flex gap-2">
              <button
                type="submit"
                disabled={guardando}
                className="flex-1 rounded-[10px] bg-berry py-2.5 text-sm font-semibold text-white transition hover:bg-berry-dark disabled:opacity-60"
              >
                {guardando ? <><Spinner />Guardando...</> : editandoId ? "Guardar cambios" : "Crear proveedor"}
              </button>
              <button
                type="button"
                onClick={cerrarForm}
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
