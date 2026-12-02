import React, { useEffect, useRef } from "react";

const SELECTOR_FOCUSEABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export default function Dialog({ children, className = "", containerClassName = "", labelledBy, onClose }) {
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previouslyFocused = document.activeElement;
    const dialog = dialogRef.current;
    // Se bloquea <html>, que es quien se desplaza: con el <body> bloqueado, el menú lateral
    // (sticky) perdía su sitio si la página estaba bajada.
    const raiz = document.documentElement;
    const previousOverflow = raiz.style.overflowY;
    raiz.style.overflowY = "hidden";

    const focusInitial = () => {
      const focusable = dialog?.querySelectorAll(SELECTOR_FOCUSEABLE);
      (focusable?.[0] || dialog)?.focus();
    };
    const frame = window.requestAnimationFrame(focusInitial);

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = Array.from(dialog?.querySelectorAll(SELECTOR_FOCUSEABLE) || []);
      if (focusable.length === 0) {
        event.preventDefault();
        dialog?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown);
      raiz.style.overflowY = previousOverflow;
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, []);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${containerClassName}`}
      onMouseDown={() => onCloseRef.current()}
    >
      <div className="absolute inset-0 animate-fade-in bg-plum/30 backdrop-blur-xs" aria-hidden="true" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={`relative animate-scale-in ${className}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
