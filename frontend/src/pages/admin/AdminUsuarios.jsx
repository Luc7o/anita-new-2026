import { useToast } from "../../context/ToastContext.jsx";
import { useConfirm } from "../../components/ConfirmDialog.jsx";
import ErrorCarga from "../../components/ErrorCarga.jsx";
import Spinner from "../../components/Spinner.jsx";
import { SkeletonFilasAdmin } from "../../components/admin/EsqueletosAdmin.jsx";
import React, { useEffect, useState } from "react";
import { api } from "../../api/client.js";
import { soloTexto } from "../../validacion.js";
import { useFocusTrap } from "../../hooks/useFocusTrap.js";
import { useSinGuardar } from "../../hooks/useSinGuardar.js";
import Paginador from "../../components/Paginador.jsx";
import { usePaginacion } from "../../hooks/usePaginacion.js";
import BarraFiltros, { coincide } from "../../components/admin/BarraFiltros.jsx";
import { CAJA } from "../../components/admin/Tarjetas.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { CAJERO, SUPERADMIN, ADMINISTRATIVO, VENTAS, ALMACEN } from "../../roles.js";
import Desplegable from "../../components/Desplegable.jsx";

const CLIENTE = "cliente";
// Lo que puede hacer cada rol, en palabras de la tienda (los permisos reales: roles.js y roles.py).
const QUE_HACE = {
  [SUPERADMIN]: "Ve y cambia todo, también usuarios y ajustes.",
  [ADMINISTRATIVO]: "Catálogo, compras, reclamos y cifras del negocio.",
  [VENTAS]: "Atiende los pedidos en línea, sus pagos y reembolsos.",
  [ALMACEN]: "Prepara pedidos y lleva el stock, las compras y los proveedores.",
  [CAJERO]: "Vende en el mostrador y entrega los recojos en tienda.",
};

const VACIO = { nombre: "", apellido: "", email: "", password: "", rol: "administrativo" };

export default function AdminUsuarios() {
  const toast = useToast();
  const confirmar = useConfirm();

  const [usuarios, setUsuarios] = useState([]);
  const [cargandoLista, setCargandoLista] = useState(true);
  const [roles, setRoles] = useState({});
  const { usuario: yo } = useAuth();
  const [grupo, setGrupo] = useState("equipo"); // «equipo» entra al panel; «clientes» solo compra
  const [filtroRol, setFiltroRol] = useState("");
  // Paginación: debe ir DESPUÉS de declarar `usuarios` y los filtros, porque los usa.
  const [busqueda, setBusqueda] = useState("");
  const equipo = usuarios.filter((u) => u.rol !== CLIENTE);
  const clientes = usuarios.filter((u) => u.rol === CLIENTE);
  const esEquipo = grupo === "equipo";
  const pag = usePaginacion(
    (esEquipo ? equipo : clientes).filter((u) => (!esEquipo || !filtroRol || u.rol === filtroRol) && coincide(busqueda, u.nombre_completo, u.email, u.telefono)),
    10,
  );
  useEffect(() => { pag.setPagina(1); }, [filtroRol, grupo, busqueda]);
  const [form, setForm] = useState(VACIO);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  const [errorCarga, setErrorCarga] = useState("");

  const cargarUsuarios = () => {
    setErrorCarga("");
    return api
      .adminUsuarios()
      .then(setUsuarios)
      .catch((err) => setErrorCarga(err.message || "No se pudo cargar la lista de usuarios."));
  };

  useEffect(() => {
    api.adminRolesDisponibles().then(setRoles).catch(() => {});
    cargarUsuarios().finally(() => setCargandoLista(false));
  }, []);

  const actualizarCampo = (campo) => (e) => setForm({ ...form, [campo]: e.target.value });
  const actualizarTexto = (campo) => (e) => setForm({ ...form, [campo]: soloTexto(e.target.value) });

  const crear = async (e) => {
    e.preventDefault();
    setError("");
    setGuardando(true);
    try {
      await api.adminCrearUsuarioStaff(form);
      toast.success("Usuario creado");
      setGrupo("equipo");
      setMostrarForm(false);
      setForm(VACIO);
      cargarUsuarios();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const cambiarRol = async (usuario, nuevoRol) => {
    if (nuevoRol === usuario.rol) return;
    // El select es controlado por `usuario.rol`: si se cancela, vuelve solo al rol actual.
    const confirmado = await confirmar({
      title: `¿Cambiar el rol de ${usuario.nombre_completo}?`,
      message: nuevoRol === CLIENTE
        ? "Ya no podrá entrar al panel; su cuenta de la tienda sigue funcionando."
        : `Pasará de ${roles[usuario.rol] || usuario.rol} a ${roles[nuevoRol] || nuevoRol}. ${QUE_HACE[nuevoRol] || ""}`,
      confirmText: "Sí, cambiar rol",
      cancelText: "No, volver",
    });
    if (!confirmado) return;
    try {
      await api.adminCambiarRol(usuario.id, nuevoRol);
      toast.success("Rol actualizado");
      cargarUsuarios();
    } catch (err) {
      toast.error(err.message || "No se pudo cambiar el rol");
    }
  };

  const cambiarEstado = async (usuario) => {
    const activo = usuario.activo !== false;
    if (activo) {
      const confirmado = await confirmar({
        title: `¿Desactivar a ${usuario.nombre_completo}?`,
        message: "No podrá iniciar sesión hasta que lo reactives.",
        tone: "danger",
        confirmText: "Sí, desactivar",
        cancelText: "No, volver",
      });
      if (!confirmado) return;
    }
    try {
      await api.adminCambiarEstadoUsuario(usuario.id, !activo);
      toast.success(activo ? "Usuario desactivado" : "Usuario reactivado");
      cargarUsuarios();
    } catch (err) {
      toast.error(err.message || "No se pudo cambiar el estado del usuario.");
    }
  };

  const cambios = useSinGuardar();
  useEffect(() => { if (mostrarForm) cambios.limpiar(); }, [mostrarForm, cambios.limpiar]);
  const cerrarForm = async () => { if (await cambios.puedeSalir()) setMostrarForm(false); };
  const refDialogo = useFocusTrap(mostrarForm, cerrarForm);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-plum">Usuarios y roles</h1>
          <p className="mt-0.5 text-sm text-plum-soft">{esEquipo ? "Quién puede entrar al panel y qué puede hacer." : "Personas con cuenta en la tienda. No entran al panel."}</p>
        </div>
        <button type="button" onClick={() => setMostrarForm(true)} className="min-h-11 rounded-full bg-plum px-6 text-sm font-semibold text-ivory transition-colors hover:bg-plum/85">
          Agregar al equipo
        </button>
      </div>

      <div role="group" aria-label="Qué usuarios ver" className="mt-5 inline-flex rounded-full border border-plum/15 bg-[var(--admin-surface)] p-1">
        {[["equipo", "Equipo", equipo.length], ["clientes", "Clientes", clientes.length]].map(([id, nombre, n]) => (
          <button
            key={id}
            type="button"
            aria-pressed={grupo === id}
            onClick={() => { setGrupo(id); setFiltroRol(""); setBusqueda(""); }}
            className={`min-h-9 rounded-full px-5 text-sm font-semibold transition-colors ${grupo === id ? "bg-plum text-ivory" : "text-plum-soft hover:text-plum"}`}
          >
            {nombre} {!cargandoLista && <span className="ml-1 tabular-nums">{n}</span>}
          </button>
        ))}
      </div>

      {esEquipo && (
        <div role="group" aria-label="Filtrar por rol" className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {Object.keys(QUE_HACE).filter((valor) => roles[valor]).map((valor) => {
            const n = equipo.filter((u) => u.rol === valor).length;
            return (
              <button
                key={valor}
                type="button"
                aria-pressed={filtroRol === valor}
                onClick={() => setFiltroRol((r) => (r === valor ? "" : valor))}
                className={`flex flex-col rounded-[14px] border bg-[var(--admin-surface)] p-4 text-left transition-colors ${filtroRol === valor ? "border-plum ring-1 ring-plum" : "border-plum/10 hover:border-plum/40"}`}
              >
                <span className="flex items-baseline justify-between gap-2"><b className="text-sm text-plum">{roles[valor]}</b><b className={`text-xl tabular-nums ${n ? "text-plum" : "text-plum-soft"}`}>{n}</b></span>
                <span className="mt-1 block text-xs leading-relaxed text-plum-soft">{QUE_HACE[valor]}</span>
              </button>
            );
          })}
        </div>
      )}

      <BarraFiltros
        busqueda={busqueda}
        onBusqueda={setBusqueda}
        placeholder={esEquipo ? "Buscar por nombre o correo" : "Buscar por nombre, correo o teléfono"}
        hayFiltros={Boolean(busqueda || filtroRol)}
        onLimpiar={() => { setBusqueda(""); setFiltroRol(""); }}
      />

      {errorCarga ? (
        <ErrorCarga titulo="No se pudo cargar la lista de usuarios" mensaje={errorCarga} onReintentar={cargarUsuarios} />
      ) : cargandoLista ? (
        <div className={CAJA}><SkeletonFilasAdmin etiqueta="Cargando usuarios" /></div>
      ) : pag.total === 0 ? (
        <p className={`${CAJA} px-5 py-12 text-center text-sm text-plum-soft`}>
          {busqueda || filtroRol ? "Nadie coincide con ese filtro." : esEquipo ? "Todavía no hay nadie en el equipo." : "Todavía no hay clientes con cuenta."}
        </p>
      ) : (
        <>
          <Paginador pagina={pag.pagina} porPagina={pag.porPagina} total={pag.total} onCambiar={pag.setPagina} className="mb-2" />
          <ul className={`${CAJA} divide-y divide-plum/10`}>
            {pag.items.map((u) => (
              <Persona key={u.id} u={u} soyYo={u.id === yo?.id} roles={roles} alCambiarRol={cambiarRol} alCambiarEstado={cambiarEstado} />
            ))}
          </ul>
        </>
      )}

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
            aria-labelledby="nuevo-staff-titulo"
            tabIndex={-1}
            onSubmit={crear}
            onInput={cambios.tocar}
            className="animate-scale-in glass-strong relative w-full max-w-md rounded-2xl p-6 shadow-glass-lg sm:p-8"
          >
            <h2 id="nuevo-staff-titulo" className="mb-4 text-lg font-bold text-plum">
              Agregar al equipo
            </h2>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="staff-nombre" className="mb-1.5 block text-sm font-semibold text-plum">
                    Nombre
                  </label>
                  <input
                    id="staff-nombre"
                    required
                    maxLength={80}
                    value={form.nombre}
                    onChange={actualizarTexto("nombre")}
                    className="h-11 w-full rounded-[10px] border border-plum/20 bg-[var(--admin-surface)] px-3.5 text-sm text-plum focus:border-plum focus:outline-hidden"
                  />
                </div>
                <div>
                  <label htmlFor="staff-apellido" className="mb-1.5 block text-sm font-semibold text-plum">
                    Apellido
                  </label>
                  <input
                    id="staff-apellido"
                    required
                    maxLength={80}
                    value={form.apellido}
                    onChange={actualizarTexto("apellido")}
                    className="h-11 w-full rounded-[10px] border border-plum/20 bg-[var(--admin-surface)] px-3.5 text-sm text-plum focus:border-plum focus:outline-hidden"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="staff-email" className="mb-1.5 block text-sm font-semibold text-plum">
                  Email
                </label>
                <input
                  id="staff-email"
                  type="email"
                  required
                  maxLength={120}
                  value={form.email}
                  onChange={actualizarCampo("email")}
                  className="h-11 w-full rounded-[10px] border border-plum/20 bg-[var(--admin-surface)] px-3.5 text-sm text-plum focus:border-plum focus:outline-hidden"
                />
              </div>
              <div>
                <label htmlFor="staff-password" className="mb-1.5 block text-sm font-semibold text-plum">
                  Contraseña temporal
                </label>
                <input
                  id="staff-password"
                  type="password"
                  required
                  minLength={6}
                  maxLength={72}
                  value={form.password}
                  onChange={actualizarCampo("password")}
                  className="h-11 w-full rounded-[10px] border border-plum/20 bg-[var(--admin-surface)] px-3.5 text-sm text-plum focus:border-plum focus:outline-hidden"
                />
              </div>
              <div>
                <label htmlFor="staff-rol" className="mb-1.5 block text-sm font-semibold text-plum">
                  Rol
                </label>
                <Desplegable
                  id="staff-rol"
                  value={form.rol}
                  onChange={actualizarCampo("rol")}
                  className="h-11 w-full rounded-[10px] border border-plum/20 bg-[var(--admin-surface)] px-3.5 text-sm text-plum focus:border-plum focus:outline-hidden"
                >
                  {Object.entries(roles)
                    .filter(([valor]) => valor !== CLIENTE)
                    .map(([valor, label]) => (
                      <option key={valor} value={valor}>
                        {label}
                      </option>
                    ))}
                </Desplegable>
                <p className="mt-1.5 text-xs text-plum-soft">{QUE_HACE[form.rol]}</p>
              </div>
            </div>

            {error && (
              <p className="mt-3 text-sm text-berry-dark" role="alert">
                {error}
              </p>
            )}

            <div className="mt-5 flex gap-2">
              <button
                type="submit"
                disabled={guardando}
                className="flex-1 rounded-[10px] bg-berry py-2.5 text-sm font-semibold text-white transition hover:bg-berry-dark disabled:opacity-60"
              >
                {guardando ? <><Spinner />Creando...</> : "Crear usuario"}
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

// Una persona de la lista. Los nombres larguísimos se recortan (completos al pasar el mouse). Uno
// mismo no puede quitarse el rol ni desactivarse: se quedaría fuera del panel.
function Persona({ u, soyYo, roles, alCambiarRol, alCambiarEstado }) {
  const activo = u.activo !== false;
  const nombre = u.nombre_completo || "Sin nombre";
  const iniciales = `${(u.nombre || u.email || "?")[0]}${(u.apellido || "")[0] || ""}`.toUpperCase();
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5 sm:px-5">
      <div className="flex min-w-0 flex-[1_1_16rem] items-center gap-3.5">
        <span aria-hidden="true" className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-bold ${activo ? "bg-berry/10 text-berry" : "bg-plum/[0.07] text-plum-soft"}`}>{iniciales}</span>
        <div className="min-w-0">
          <p className="flex items-center gap-2">
            <span className={`truncate font-semibold ${activo ? "text-plum" : "text-plum-soft"}`} title={nombre}>{nombre}</span>
            {soyYo && <span className="shrink-0 rounded-full bg-plum/[0.07] px-2 py-0.5 text-xs font-semibold text-plum">Tú</span>}
            {!activo && <span className="shrink-0 rounded-full bg-peligro/10 px-2 py-0.5 text-xs font-semibold text-peligro">Desactivado</span>}
          </p>
          <p className="truncate text-sm text-plum-soft" title={u.email}>{u.email}{u.telefono && ` · ${u.telefono}`}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        {soyYo ? (
          <span className="px-4 text-sm font-semibold text-plum">{roles[u.rol] || u.rol}</span>
        ) : (
          <>
            <Desplegable
              value={u.rol}
              onChange={(e) => alCambiarRol(u, e.target.value)}
              aria-label={`Rol de ${nombre}`}
              className="h-10 w-44 rounded-full border border-plum/15 bg-[var(--admin-surface)] px-3.5 text-sm font-semibold text-plum transition-colors hover:border-plum focus:border-plum focus:outline-hidden"
            >
              {Object.entries(roles).map(([valor, label]) => <option key={valor} value={valor}>{label}</option>)}
            </Desplegable>
            <button type="button" onClick={() => alCambiarEstado(u)} className={`min-h-10 w-24 rounded-full text-sm font-semibold transition-colors ${activo ? "text-plum-soft hover:text-peligro" : "text-exito hover:underline"}`}>
              {activo ? "Desactivar" : "Reactivar"}
            </button>
          </>
        )}
      </div>
    </li>
  );
}
