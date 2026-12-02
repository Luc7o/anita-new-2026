import { rutaAdmin } from "../../lib/appMode.js";
import { useConfirm } from "../../components/ConfirmDialog.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import Spinner from "../../components/Spinner.jsx";
import { SkeletonDetalleAdmin } from "../../components/admin/EsqueletosAdmin.jsx";
import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { api } from "../../api/client.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { PUEDE_GESTIONAR_PROVEEDORES } from "../../roles.js";
import ImagenOptimizada from "../../components/ImagenOptimizada.jsx";

export default function AdminProveedorDetalle() {
  const toast = useToast();
  const confirmar = useConfirm();
  const { id } = useParams();
  const { usuario } = useAuth();
  const puedeGestionar = PUEDE_GESTIONAR_PROVEEDORES.includes(usuario?.rol);

  const [proveedor, setProveedor] = useState(null);
  const [productosDisponibles, setProductosDisponibles] = useState([]);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [seleccion, setSeleccion] = useState({ producto_id: "", precio_compra: "" });
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  const cargar = () => api.adminProveedor(id).then(setProveedor);

  useEffect(() => {
    cargar();
    api.adminProductos({ por_pagina: 200 }).then((data) => setProductosDisponibles(data.productos || []));
  }, [id]);

  const abrirForm = () => {
    setSeleccion({ producto_id: "", precio_compra: "" });
    setError("");
    setMostrarForm(true);
  };

  const agregarProducto = async (e) => {
    e.preventDefault();
    if (!seleccion.producto_id) {
      setError("Selecciona un producto");
      return;
    }
    setError("");
    setGuardando(true);
    try {
      await api.adminAgregarProductoProveedor(id, seleccion);
      toast.success("Producto vinculado al proveedor");
      setMostrarForm(false);
      cargar();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const quitarProducto = async (relacion) => {
    const ok = await confirmar({
      title: `¿Quitar "${relacion.producto?.nombre}" de este proveedor?`,
      tone: "danger",
      confirmText: "Quitar",
    });
    if (!ok) return;
    try {
      await api.adminQuitarProductoProveedor(id, relacion.id);
      toast.success("Producto quitado del proveedor");
      cargar();
    } catch (err) {
      toast.error(err.message || "No se pudo quitar el producto");
    }
  };

  if (!proveedor) {
    return <SkeletonDetalleAdmin etiqueta="Cargando proveedor" />;
  }

  const productosYaAsociados = new Set(proveedor.productos.map((pp) => pp.producto_id));
  const opcionesSelect = productosDisponibles.filter((p) => !productosYaAsociados.has(p.id));

  return (
    <div>
      <Link to={rutaAdmin("/proveedores")} className="text-sm text-berry hover:underline">
        ← Volver a proveedores
      </Link>

      <div className="glass mt-4 rounded-2xl p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="ceja">Inventario · Proveedor</p>
            <h1 className="titulo-revista mt-2 text-3xl sm:text-4xl text-plum">{proveedor.nombre}</h1>
            <p className="mt-2 text-sm text-plum-soft">
              {proveedor.contacto_nombre && `${proveedor.contacto_nombre} · `}
              {proveedor.telefono || "sin teléfono"} {proveedor.email && `· ${proveedor.email}`}
            </p>
          </div>
          <span
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              proveedor.activo ? "bg-berry/10 text-berry-dark" : "bg-plum/10 text-plum-soft"
            }`}
          >
            {proveedor.activo ? "Activo" : "Inactivo"}
          </span>
        </div>

        {proveedor.notas && (
          <p className="mt-3 rounded-2xl bg-white p-3 text-sm text-plum-soft">{proveedor.notas}</p>
        )}

        <div className="mt-6 border-t border-white/50 pt-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="ceja">
              Productos que suministra
            </h2>
            {puedeGestionar && (
              <button
                onClick={abrirForm}
                className="rounded-[10px] bg-berry px-4 py-2 text-xs font-semibold text-white transition hover:bg-berry-dark"
              >
                + Vincular producto
              </button>
            )}
          </div>

          {proveedor.productos.length === 0 ? (
            <p className="text-sm text-plum-soft">Este proveedor todavía no tiene productos vinculados.</p>
          ) : (
            <div className="space-y-2">
              {proveedor.productos.map((pp) => (
                <div
                  key={pp.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    {pp.producto?.imagen_url && (
                      <ImagenOptimizada
                        src={pp.producto.imagen_url}
                        variante="thumb"
                        alt={pp.producto?.nombre}
                        className="h-10 w-10 rounded-xl object-cover"
                      />
                    )}
                    <div>
                      <p className="text-sm font-medium text-plum">{pp.producto?.nombre}</p>
                      <p className="text-xs text-plum-soft">
                        SKU: {pp.producto?.sku || "—"} · Stock actual: {pp.producto?.stock ?? "—"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-plum-soft">
                      {pp.precio_compra != null ? `Costo: S/ ${pp.precio_compra.toFixed(2)}` : "Sin costo registrado"}
                    </span>
                    {puedeGestionar && (
                      <button
                        onClick={() => quitarProducto(pp)}
                        className="text-xs text-plum-soft hover:text-berry"
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {mostrarForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            className="absolute inset-0 bg-plum/30 backdrop-blur-xs"
            onClick={() => setMostrarForm(false)}
            aria-label="Cerrar"
          />
          <form
            onSubmit={agregarProducto}
            className="glass-strong relative w-full max-w-md rounded-2xl p-6 shadow-glass-lg sm:p-8"
          >
            <h2 className="titulo-revista mb-4 text-2xl text-plum">Vincular producto</h2>

            <div className="space-y-3">
              <select
                value={seleccion.producto_id}
                onChange={(e) => setSeleccion({ ...seleccion, producto_id: e.target.value })}
                className="w-full rounded-2xl bg-white px-4 py-2.5 text-plum focus:outline-hidden"
              >
                <option value="">Selecciona un producto...</option>
                {opcionesSelect.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre} {p.sku ? `(${p.sku})` : ""}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="Precio de compra (opcional)"
                value={seleccion.precio_compra}
                onChange={(e) => setSeleccion({ ...seleccion, precio_compra: e.target.value })}
                className="w-full rounded-2xl bg-white px-4 py-2.5 text-plum focus:outline-hidden"
              />
            </div>

            {error && <p className="mt-3 text-sm text-berry-dark">{error}</p>}

            <div className="mt-5 flex gap-2">
              <button
                type="submit"
                disabled={guardando}
                className="flex-1 rounded-[10px] bg-berry py-2.5 text-sm font-semibold text-white transition hover:bg-berry-dark disabled:opacity-60"
              >
                {guardando ? <><Spinner />Guardando...</> : "Vincular"}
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
