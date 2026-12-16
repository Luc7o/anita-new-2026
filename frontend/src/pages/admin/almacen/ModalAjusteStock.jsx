import React, { useState } from "react";
import { api } from "../../../api/client.js";
import { useToast } from "../../../context/ToastContext.jsx";
import { useFocusTrap } from "../../../hooks/useFocusTrap.js";
import { useSinGuardar } from "../../../hooks/useSinGuardar.js";
import { textoVariante } from "../../../utils/tallas.js";
import Spinner from "../../../components/Spinner.jsx";
import Desplegable from "../../../components/Desplegable.jsx";

const OPCIONES = [
  { id: "merma", etiqueta: "Se dañó o se perdió", signo: -1, tipo: "merma", motivos: ["Se dañó", "Se perdió", "Falla de fábrica"] },
  { id: "salida", etiqueta: "Sacar unidades", signo: -1, tipo: "ajuste_manual", motivos: ["Corrección del conteo", "Muestra o regalo", "Uso de la tienda"] },
  { id: "entrada", etiqueta: "Agregar unidades", signo: 1, tipo: "ajuste_manual", motivos: ["Corrección del conteo", "Apareció en el almacén", "Cambio de un cliente"] },
];
const CAMPO = "mt-1.5 block w-full rounded-[10px] border border-plum/20 bg-[var(--admin-surface)] px-3.5 text-sm text-plum placeholder:text-plum-soft focus:border-plum focus:outline-hidden";
const ETIQUETA = "block text-sm font-semibold text-plum";

/** Registra una merma o un ajuste puntual. Si el producto tiene tallas o colores y no se eligió
 *  uno en la lista, se elige aquí. */
export default function ModalAjusteStock({ producto, variante, onCerrar, onHecho }) {
  const toast = useToast();
  const cambios = useSinGuardar();
  const tieneVariantes = producto.variantes.length > 0;
  const [varianteId, setVarianteId] = useState(variante ? String(variante.variante_id) : "");
  const [opcion, setOpcion] = useState("merma");
  const [cantidad, setCantidad] = useState("");
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  const cerrar = async () => {
    if (!enviando && (await cambios.puedeSalir())) onCerrar();
  };
  const refDialogo = useFocusTrap(true, cerrar);

  const elegidaVariante = producto.variantes.find((v) => String(v.variante_id) === varianteId);
  const actual = tieneVariantes ? elegidaVariante?.stock : producto.stock_total;
  const elegida = OPCIONES.find((o) => o.id === opcion);
  const n = Number(cantidad);
  const valida = Number.isInteger(n) && n >= 1;
  const resultado = valida && actual != null ? actual + elegida.signo * n : null;

  const guardar = async (e) => {
    e.preventDefault();
    setError("");
    if (tieneVariantes && !elegidaVariante) return setError("Elige la talla y el color.");
    if (!valida) return setError("Escribe cuántas unidades (un número entero mayor que 0).");
    if (resultado < 0) return setError(`No puedes sacar ${n}: solo hay ${actual}.`);
    if (motivo.trim().length < 3) return setError("Escribe o elige el motivo.");
    setEnviando(true);
    try {
      await api.adminAjusteStock({
        tipo: elegida.tipo,
        producto_id: producto.producto_id,
        variante_id: elegidaVariante ? elegidaVariante.variante_id : null,
        cambio: elegida.signo * n,
        motivo: motivo.trim(),
      });
      toast.success(`Stock actualizado: ahora hay ${resultado}`);
      onHecho();
    } catch (err) {
      setError(err.message || "No se pudo registrar el cambio.");
      setEnviando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" tabIndex={-1} className="absolute inset-0 animate-fade-in bg-plum/30" onClick={cerrar} aria-label="Cerrar" />
      <form
        ref={refDialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ajuste-titulo"
        tabIndex={-1}
        noValidate
        onSubmit={guardar}
        onInput={cambios.tocar}
        className="animate-scale-in glass-strong relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl p-6"
      >
        <h2 id="ajuste-titulo" className="text-lg font-bold text-plum">Ajustar stock</h2>
        <p className="mt-0.5 text-sm text-plum-soft">{producto.nombre}</p>

        {tieneVariantes && (
          <div className="mt-5">
            <label htmlFor="ajuste-variante" className={ETIQUETA}>Talla y color</label>
            <Desplegable id="ajuste-variante" value={varianteId} onChange={(e) => setVarianteId(e.target.value)} className={`${CAMPO} h-11`}>
              <option value="">Elige…</option>
              {producto.variantes.map((v) => <option key={v.variante_id} value={v.variante_id}>{textoVariante(v) || "Única"} (hay {v.stock})</option>)}
            </Desplegable>
          </div>
        )}

        <fieldset className="mt-5">
          <legend className={ETIQUETA}>Qué pasó</legend>
          <div className="mt-1.5 grid grid-cols-3 gap-2">
            {OPCIONES.map((o) => (
              <label key={o.id} className={`grid min-h-16 cursor-pointer place-items-center rounded-[10px] border p-2 text-center text-sm font-semibold transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-berry ${opcion === o.id ? "border-plum bg-plum text-ivory" : "border-plum/20 text-plum hover:border-plum"}`}>
                <input type="radio" name="tipo-ajuste" checked={opcion === o.id} onChange={() => { setOpcion(o.id); setMotivo(""); }} className="sr-only" />
                {o.etiqueta}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-5 flex items-end gap-4">
          <div className="w-32">
            <label htmlFor="ajuste-cantidad" className={ETIQUETA}>Cuántas</label>
            <input id="ajuste-cantidad" type="number" inputMode="numeric" min="1" step="1" value={cantidad} onChange={(e) => setCantidad(e.target.value)} className={`${CAMPO} h-11 text-center !text-base font-bold tabular-nums`} />
          </div>
          <p aria-live="polite" className="pb-2.5 text-sm text-plum-soft">
            {actual == null ? "" : resultado == null ? <>Ahora hay <b className="text-plum">{actual}</b></> : <>De {actual} pasa a <b className={`text-base ${resultado < 0 ? "text-peligro" : "text-plum"}`}>{resultado}</b></>}
          </p>
        </div>

        <div className="mt-5">
          <label htmlFor="ajuste-motivo" className={ETIQUETA}>Motivo</label>
          <input id="ajuste-motivo" maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Queda en el historial con tu nombre" className={`${CAMPO} h-11`} />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {elegida.motivos.map((m) => (
              <button key={m} type="button" aria-pressed={motivo === m} onClick={() => { cambios.tocar(); setMotivo(m); }} className="min-h-8 rounded-full border border-plum/15 px-3 text-xs font-semibold text-plum transition-colors hover:border-plum aria-pressed:border-plum aria-pressed:bg-plum/[0.06]">{m}</button>
            ))}
          </div>
        </div>

        {error && <p role="alert" className="mt-4 text-sm font-semibold text-peligro">{error}</p>}

        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={cerrar} className="min-h-11 rounded-full border border-plum/25 px-5 text-sm font-semibold text-plum transition-colors hover:border-plum">Cancelar</button>
          <button type="submit" disabled={enviando} className="min-h-11 rounded-full bg-plum px-6 text-sm font-semibold text-ivory transition-colors hover:bg-plum/85 disabled:opacity-50">
            {enviando ? <><Spinner />Guardando...</> : "Guardar ajuste"}
          </button>
        </div>
      </form>
    </div>
  );
}
