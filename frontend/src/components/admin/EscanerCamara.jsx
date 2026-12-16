import React, { useEffect, useRef, useState } from "react";
import Dialog from "../Dialog.jsx";
import Spinner from "../Spinner.jsx";
import { IconClose } from "../Icons.jsx";

// Escanear las etiquetas de la tienda (EAN-13) con la cámara del celular, la tablet o la
// computadora, cuando no hay lector de códigos. Usa el detector de códigos del navegador si lo
// trae (Chrome de Android, Safari reciente) y si no, uno de respaldo (barcode-detector, con
// ZXing en WebAssembly) que se descarga solo la primera vez que se abre la cámara.
export const hayCamaraEscaner = () =>
  typeof window !== "undefined" && window.isSecureContext !== false && !!navigator.mediaDevices?.getUserMedia;

async function crearDetector() {
  if ("BarcodeDetector" in window) {
    try {
      const formatos = await window.BarcodeDetector.getSupportedFormats();
      if (formatos.includes("ean_13")) return new window.BarcodeDetector({ formats: ["ean_13"] });
    } catch { /* el del navegador no sirve: se usa el de respaldo */ }
  }
  const [{ BarcodeDetector, prepareZXingModule }, { default: urlWasm }] = await Promise.all([
    import("barcode-detector/ponyfill"),
    import("zxing-wasm/reader/zxing_reader.wasm?url"),
  ]);
  // El motor sale de nuestro propio dominio, no de un CDN externo.
  prepareZXingModule({ overrides: { locateFile: (ruta, prefijo) => (ruta.endsWith(".wasm") ? urlWasm : prefijo + ruta) } });
  return new BarcodeDetector({ formats: ["ean_13"] });
}

/**
 * alLeer(codigo): cada código leído. Con `continuo` (por defecto) se sigue escaneando; una
 * etiqueta cuenta una vez mientras siga a la vista. Sin `continuo`, se detiene en el primero.
 * estado: { texto, bien } que se muestra bajo la imagen (lo que pasó con el último código).
 */
export default function EscanerCamara({ alLeer, onClose, continuo = true, estado = null, ayuda }) {
  const video = useRef(null);
  const [error, setError] = useState("");
  const [listo, setListo] = useState(false);
  const alLeerRef = useRef(alLeer);
  alLeerRef.current = alLeer;

  useEffect(() => {
    let flujo = null;
    let vivo = true;
    let ultimo = { codigo: "", hora: 0 };

    const mirar = async (detector) => {
      if (!vivo) return;
      try {
        const [hallado] = await detector.detect(video.current);
        const ahora = Date.now();
        if (hallado) {
          // Una etiqueta que se queda frente a la cámara cuenta una sola vez: vuelve a contar
          // solo si salió de la imagen al menos 1 s (así se venden dos iguales seguidas).
          const nuevo = hallado.rawValue !== ultimo.codigo || ahora - ultimo.hora > 1000;
          ultimo = { codigo: hallado.rawValue, hora: ahora };
          if (nuevo) {
            if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(60);
            alLeerRef.current(hallado.rawValue);
            if (!continuo) return;
          }
        }
      } catch { /* cuadro sin imagen todavía */ }
      if (vivo) setTimeout(() => mirar(detector), 200);
    };

    (async () => {
      try {
        const [s, detector] = await Promise.all([
          navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } }),
          crearDetector(),
        ]);
        if (!vivo) { s.getTracks().forEach((t) => t.stop()); return; }
        flujo = s;
        video.current.srcObject = s;
        await video.current.play();
        setListo(true);
        mirar(detector);
      } catch (err) {
        if (!vivo) return;
        setError(
          err?.name === "NotAllowedError"
            ? "No hay permiso para usar la cámara. Tócalo en el candado de la barra de dirección (o en los permisos de la app) y vuelve a intentarlo."
            : err?.name === "NotFoundError"
              ? "Este equipo no tiene cámara."
              : "No se pudo abrir la cámara. Cierra otras apps que la estén usando y vuelve a intentarlo.",
        );
      }
    })();

    return () => {
      vivo = false;
      flujo?.getTracks().forEach((t) => t.stop());
    };
  }, [continuo]);

  return (
    <Dialog labelledBy="titulo-camara" onClose={onClose} className="glass-strong w-full max-w-md rounded-2xl p-5">
      <div className="flex items-center justify-between gap-4">
        <h2 id="titulo-camara" className="text-lg font-bold text-plum">Escanear con la cámara</h2>
        <button type="button" onClick={onClose} aria-label="Cerrar" className="grid h-9 w-9 place-items-center rounded-full text-plum-soft hover:text-plum"><IconClose size={14} /></button>
      </div>
      {error ? (
        <p role="alert" className="mt-4 rounded-[10px] bg-peligro/10 px-4 py-3 text-sm font-semibold text-peligro">{error}</p>
      ) : (
        <>
          <div className="relative mt-4 overflow-hidden rounded-[12px] bg-black">
            <video ref={video} muted playsInline className="aspect-[4/3] w-full object-cover" />
            {listo ? (
              // Guía: dónde poner la etiqueta. La línea roja imita la de un lector.
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-[12%] top-1/2 h-[34%] -translate-y-1/2 rounded-[10px] border-2 border-white/80 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]">
                <span className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 bg-red-500/80" />
              </div>
            ) : (
              <span className="absolute inset-0 grid place-items-center text-white/80"><Spinner /></span>
            )}
          </div>
          {estado?.texto ? (
            <p role="status" className={`mt-3 rounded-[10px] px-4 py-2.5 text-sm font-semibold ${estado.bien ? "bg-exito/10 text-exito" : "bg-peligro/10 text-peligro"}`}>{estado.texto}</p>
          ) : (
            <p className="mt-3 text-sm text-plum-soft">{ayuda || "Pon el código de la etiqueta dentro del recuadro."}</p>
          )}
        </>
      )}
    </Dialog>
  );
}
