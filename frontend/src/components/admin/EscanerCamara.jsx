import React, { useEffect, useRef, useState } from "react";
import Dialog from "../Dialog.jsx";
import { IconClose } from "../Icons.jsx";

// Escanear con la cámara (celular o tablet) cuando no hay lector de códigos. Usa el detector
// de códigos del navegador: está en Chrome de Android y en Safari reciente, no en todos.
export const hayCamaraEscaner = () => typeof window !== "undefined" && "BarcodeDetector" in window && !!navigator.mediaDevices?.getUserMedia;

export default function EscanerCamara({ alLeer, onClose }) {
  const video = useRef(null);
  const [error, setError] = useState("");
  const alLeerRef = useRef(alLeer);
  alLeerRef.current = alLeer;

  useEffect(() => {
    let flujo = null;
    let vivo = true;
    let ultimo = { codigo: "", hora: 0 };
    const detector = new window.BarcodeDetector({ formats: ["ean_13"] });

    const mirar = async () => {
      if (!vivo) return;
      try {
        const [hallado] = await detector.detect(video.current);
        const ahora = Date.now();
        // El mismo código frente a la cámara no se cuenta dos veces seguidas.
        if (hallado && (hallado.rawValue !== ultimo.codigo || ahora - ultimo.hora > 2000)) {
          ultimo = { codigo: hallado.rawValue, hora: ahora };
          alLeerRef.current(hallado.rawValue);
        }
      } catch { /* cuadro sin imagen todavía */ }
      setTimeout(mirar, 250);
    };

    navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
      .then((s) => {
        if (!vivo) { s.getTracks().forEach((t) => t.stop()); return; }
        flujo = s;
        video.current.srcObject = s;
        video.current.play().then(mirar).catch(() => {});
      })
      .catch(() => setError("No se pudo abrir la cámara. Revisa que el navegador tenga permiso para usarla."));

    return () => {
      vivo = false;
      flujo?.getTracks().forEach((t) => t.stop());
    };
  }, []);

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
          <video ref={video} muted playsInline className="mt-4 aspect-[4/3] w-full rounded-[12px] bg-black object-cover" />
          <p className="mt-3 text-sm text-plum-soft">Apunta al código de la etiqueta. Cada producto que lea se agrega a la venta; puedes seguir escaneando.</p>
        </>
      )}
    </Dialog>
  );
}
