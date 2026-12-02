import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../api/client.js";
import { rutaAdmin } from "../../lib/appMode.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { linkWhatsApp } from "../../hooks/useConfigTienda.js";
import { usePaginacion } from "../../hooks/usePaginacion.js";
import { PUEDE_GESTIONAR_PROVEEDORES, PUEDE_REGISTRAR_COMPRAS } from "../../roles.js";
import ErrorCarga from "../../components/ErrorCarga.jsx";
import Paginador from "../../components/Paginador.jsx";
import { SkeletonFilasAdmin } from "../../components/admin/EsqueletosAdmin.jsx";
import BarraFiltros, { SelectFiltro, coincide } from "../../components/admin/BarraFiltros.jsx";
import { CAJA } from "../../components/admin/Tarjetas.jsx";
import { IconWhatsApp } from "../../components/Icons.jsx";
import FormProveedor from "./proveedores/FormProveedor.jsx";

const ACCION = "inline-flex min-h-10 items-center gap-2 rounded-full border border-plum/25 px-4 text-sm font-semibold text-plum transition-colors hover:border-plum";

// Quién te surte. Los datos, los productos y las compras de cada uno están en su ficha.
export default function AdminProveedores() {
  const { usuario } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const puedeGestionar = PUEDE_GESTIONAR_PROVEEDORES.includes(usuario?.rol);
  const puedeComprar = PUEDE_REGISTRAR_COMPRAS.includes(usuario?.rol);

  const [proveedores, setProveedores] = useState(null);
  const [errorCarga, setErrorCarga] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [estado, setEstado] = useState("activo");
  const [creando, setCreando] = useState(false);

  const cargar = () => {
    setErrorCarga("");
    api.adminProveedores().then(setProveedores).catch((err) => setErrorCarga(err.message || "Revisa tu conexión e inténtalo de nuevo."));
  };
  useEffect(cargar, []);

  const lista = proveedores || [];
  const pag = usePaginacion(
    lista.filter((p) => (!estado || (estado === "activo") === Boolean(p.activo)) && coincide(busqueda, p.nombre, p.contacto_nombre, p.email, p.telefono, p.ruc)),
    10,
  );
  useEffect(() => { pag.setPagina(1); }, [busqueda, estado]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-plum">Proveedores</h1>
          <p className="mt-0.5 text-sm text-plum-soft">Quién te surte, qué te vende y a cuánto.</p>
        </div>
        {puedeGestionar && (
          <button type="button" onClick={() => setCreando(true)} className="min-h-11 rounded-full bg-plum px-6 text-sm font-semibold text-ivory transition-colors hover:bg-plum/85">Nuevo proveedor</button>
        )}
      </div>

      <BarraFiltros
        busqueda={busqueda}
        onBusqueda={setBusqueda}
        placeholder="Buscar por nombre, contacto o RUC"
        hayFiltros={Boolean(busqueda || estado !== "activo")}
        onLimpiar={() => { setBusqueda(""); setEstado("activo"); }}
      >
        <SelectFiltro etiqueta="Estado" value={estado} onChange={setEstado}>
          <option value="activo">Activos</option>
          <option value="inactivo">Desactivados</option>
          <option value="">Todos</option>
        </SelectFiltro>
      </BarraFiltros>

      {errorCarga ? (
        <ErrorCarga titulo="No se pudieron cargar los proveedores" mensaje={errorCarga} onReintentar={cargar} />
      ) : !proveedores ? (
        <div className={CAJA}><SkeletonFilasAdmin etiqueta="Cargando proveedores" /></div>
      ) : pag.total === 0 ? (
        <p className={`${CAJA} px-5 py-12 text-center text-sm text-plum-soft`}>
          {lista.length === 0 ? "Todavía no hay proveedores. Agrega el primero para registrar tus compras." : busqueda ? "Ningún proveedor coincide con esa búsqueda." : estado === "inactivo" ? "No hay proveedores desactivados." : "No hay proveedores activos."}
        </p>
      ) : (
        <>
          <Paginador pagina={pag.pagina} porPagina={pag.porPagina} total={pag.total} onCambiar={pag.setPagina} className="mb-2" />
          <ul className={`${CAJA} divide-y divide-plum/10`}>
            {pag.items.map((p) => {
              const whatsapp = p.telefono?.startsWith("9") && linkWhatsApp(p.telefono);
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3.5 sm:px-5">
                  <div className="min-w-0 flex-[1_1_16rem]">
                    <p className="flex items-center gap-2">
                      <Link to={rutaAdmin(`/proveedores/${p.id}`)} title={p.nombre} className={`truncate font-semibold hover:underline ${p.activo ? "text-plum" : "text-plum-soft"}`}>{p.nombre}</Link>
                      {!p.activo && <span className="shrink-0 rounded-full bg-plum/[0.07] px-2 py-0.5 text-xs font-semibold text-plum-soft">Desactivado</span>}
                    </p>
                    <p className="truncate text-sm text-plum-soft">{[p.contacto_nombre, p.telefono].filter(Boolean).join(" · ") || p.email || "Sin datos de contacto"}</p>
                  </div>
                  <span className="w-28 text-sm text-plum-soft">{p.cantidad_productos ? `${p.cantidad_productos} ${p.cantidad_productos === 1 ? "producto" : "productos"}` : "Sin productos"}</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {whatsapp && <a href={whatsapp} target="_blank" rel="noreferrer" aria-label={`Escribir a ${p.nombre} por WhatsApp`} className={ACCION}><IconWhatsApp size={16} /> WhatsApp</a>}
                    {puedeComprar && p.activo && <Link to={`${rutaAdmin("/compras/nueva")}?proveedor=${p.id}`} aria-label={`Registrar una compra a ${p.nombre}`} className={ACCION}>Registrar compra</Link>}
                    <Link to={rutaAdmin(`/proveedores/${p.id}`)} aria-label={`Ver la ficha de ${p.nombre}`} className="inline-flex min-h-10 items-center px-2 text-sm font-semibold text-berry hover:underline">Ver ficha</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {creando && (
        <FormProveedor
          onCerrar={() => setCreando(false)}
          onGuardado={(p) => {
            toast.success("Proveedor creado. Ahora anota qué te vende.");
            navigate(rutaAdmin(`/proveedores/${p.id}`));
          }}
        />
      )}
    </div>
  );
}
