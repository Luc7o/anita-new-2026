import React, { useState } from "react";
import { api } from "../../../api/client.js";
import { useFocusTrap } from "../../../hooks/useFocusTrap.js";
import { useSinGuardar } from "../../../hooks/useSinGuardar.js";
import { soloNumeros, soloRuc, soloTexto } from "../../../validacion.js";
import Spinner from "../../../components/Spinner.jsx";

const CAMPO = "mt-1.5 block h-11 w-full rounded-[10px] border border-plum/20 bg-[var(--admin-surface)] px-3.5 text-sm text-plum placeholder:text-plum-soft focus:border-plum focus:outline-hidden";
const CAMPOS = ["nombre", "contacto_nombre", "telefono", "email", "direccion", "ruc", "notas"];

const Campo = ({ id, titulo, children }) => (
  <div>
    <label htmlFor={id} className="block text-sm font-semibold text-plum">{titulo}</label>
    {children}
  </div>
);

/** Crea un proveedor o edita sus datos. Los productos que vende se manejan en su ficha. */
export default function FormProveedor({ proveedor, onCerrar, onGuardado }) {
  const cambios = useSinGuardar();
  const [form, setForm] = useState(() => Object.fromEntries(CAMPOS.map((c) => [c, proveedor?.[c] || ""])));
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [consultando, setConsultando] = useState(false);
  const [avisoRuc, setAvisoRuc] = useState("");

  const cerrar = async () => {
    if (!guardando && (await cambios.puedeSalir())) onCerrar();
  };
  const refDialogo = useFocusTrap(true, cerrar);

  const poner = (campo, limpiar = (v) => v) => (e) => {
    const v = limpiar(e.target.value);
    setForm((f) => ({ ...f, [campo]: v }));
  };

  // Trae la razón social de SUNAT; no pisa un nombre ya escrito.
  const consultarRuc = async () => {
    setConsultando(true);
    setAvisoRuc("");
    try {
      const d = await api.consultarDocumento("ruc", form.ruc);
      const razon = d.nombre_o_razon_social || "";
      setForm((f) => (f.nombre.trim() ? f : { ...f, nombre: razon.slice(0, 150) }));
      setAvisoRuc([razon, d.estado, d.condicion].filter(Boolean).join(" · ") || "RUC encontrado.");
    } catch (err) {
      setAvisoRuc(err.status === 404 ? "No se encontró ese RUC." : "No se pudo consultar ahora; escribe el nombre a mano.");
    } finally {
      setConsultando(false);
    }
  };

  const guardar = async (e) => {
    e.preventDefault();
    const datos = Object.fromEntries(CAMPOS.map((c) => [c, form[c].trim()]));
    if (!datos.nombre) {
      document.getElementById("prov-nombre")?.focus();
      return setError("Escribe el nombre del proveedor.");
    }
    if (datos.ruc && datos.ruc.length !== 11) {
      document.getElementById("prov-ruc")?.focus();
      return setError("El RUC tiene 11 dígitos.");
    }
    if (datos.email && !/^\S+@\S+\.\S+$/.test(datos.email)) {
      document.getElementById("prov-email")?.focus();
      return setError("Revisa el correo: parece incompleto.");
    }
    setError("");
    setGuardando(true);
    try {
      onGuardado(proveedor ? await api.adminActualizarProveedor(proveedor.id, datos) : await api.adminCrearProveedor(datos));
    } catch (err) {
      setError(err.message || "No se pudo guardar el proveedor.");
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" tabIndex={-1} className="absolute inset-0 animate-fade-in bg-plum/30" onClick={cerrar} aria-label="Cerrar" />
      <form
        ref={refDialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby="proveedor-form-titulo"
        tabIndex={-1}
        noValidate
        onSubmit={guardar}
        onInput={() => { cambios.tocar(); setError(""); }}
        className="animate-scale-in glass-strong relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl p-6"
      >
        <h2 id="proveedor-form-titulo" className="text-lg font-bold text-plum">{proveedor ? "Editar proveedor" : "Nuevo proveedor"}</h2>
        <p className="mt-0.5 text-sm text-plum-soft">Solo el nombre es obligatorio.{!proveedor && " Después anotas qué te vende."}</p>

        <div className="mt-5 grid gap-4">
          <Campo id="prov-nombre" titulo="Nombre o razón social">
            <input id="prov-nombre" maxLength={150} autoComplete="off" value={form.nombre} onChange={poner("nombre")} className={CAMPO} />
          </Campo>
          <Campo id="prov-ruc" titulo="RUC">
            <div className="flex items-end gap-2">
              <input id="prov-ruc" inputMode="numeric" autoComplete="off" maxLength={11} value={form.ruc} onChange={(e) => { setAvisoRuc(""); poner("ruc", soloRuc)(e); }} className={`${CAMPO} tabular-nums`} />
              <button type="button" onClick={consultarRuc} disabled={form.ruc.length !== 11 || consultando} className="h-11 shrink-0 rounded-full border border-plum/25 px-4 text-sm font-semibold text-plum transition-colors hover:border-plum disabled:opacity-45">
                {consultando ? <><Spinner />Buscando...</> : "Consultar RUC"}
              </button>
            </div>
            <p aria-live="polite" className={avisoRuc ? "mt-1.5 text-xs text-plum-soft" : ""}>{avisoRuc}</p>
          </Campo>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo id="prov-contacto" titulo="Con quién hablas">
              <input id="prov-contacto" maxLength={120} autoComplete="off" value={form.contacto_nombre} onChange={poner("contacto_nombre", soloTexto)} className={CAMPO} />
            </Campo>
            <Campo id="prov-telefono" titulo="Celular o teléfono">
              <input id="prov-telefono" inputMode="tel" autoComplete="off" maxLength={9} value={form.telefono} onChange={poner("telefono", soloNumeros)} className={CAMPO} />
            </Campo>
          </div>
          <Campo id="prov-email" titulo="Correo">
            <input id="prov-email" type="email" autoComplete="off" maxLength={120} value={form.email} onChange={poner("email")} className={CAMPO} />
          </Campo>
          <Campo id="prov-direccion" titulo="Dirección">
            <input id="prov-direccion" autoComplete="off" maxLength={200} value={form.direccion} onChange={poner("direccion")} className={CAMPO} />
          </Campo>
          <Campo id="prov-notas" titulo="Notas">
            <textarea id="prov-notas" rows={2} maxLength={500} value={form.notas} onChange={poner("notas")} placeholder="Pedido mínimo, días de entrega, forma de pago…" className={`${CAMPO} !h-auto py-2.5`} />
          </Campo>
        </div>

        {error && <p role="alert" className="mt-4 text-sm font-semibold text-peligro">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={cerrar} className="min-h-11 rounded-full border border-plum/25 px-5 text-sm font-semibold text-plum transition-colors hover:border-plum">Cancelar</button>
          <button type="submit" disabled={guardando} className="min-h-11 rounded-full bg-plum px-6 text-sm font-semibold text-ivory transition-colors hover:bg-plum/85 disabled:opacity-50">
            {guardando ? <><Spinner />Guardando...</> : proveedor ? "Guardar cambios" : "Crear proveedor"}
          </button>
        </div>
      </form>
    </div>
  );
}
