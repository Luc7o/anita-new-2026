import React from "react";
import { Select } from "@base-ui/react/select";

// Desplegable con el diseño del panel (el mismo del selector de periodo de Negocio), en lugar
// de la lista gris del navegador. Se usa igual que un <select>: mismos <option> dentro, mismo
// value, y onChange recibe { target: { value } }, así que los formularios no cambian.

const VACIO = "__vacio__"; // Base UI no admite "" como valor de una opción

function opcionesDe(children) {
  const lista = [];
  const recorrer = (nodos) =>
    React.Children.forEach(nodos, (n) => {
      if (!React.isValidElement(n)) return;
      if (n.type === React.Fragment) return recorrer(n.props.children);
      if (n.type !== "option") return;
      const texto = React.Children.toArray(n.props.children).join("");
      lista.push({ valor: String(n.props.value ?? texto), texto, disabled: Boolean(n.props.disabled) });
    });
  recorrer(children);
  return lista;
}

export default function Desplegable({ value, onChange, children, className = "", id, name, disabled, "aria-label": ariaLabel }) {
  const opciones = opcionesDe(children);
  const actual = value === "" || value == null ? VACIO : String(value);
  const elegida = opciones.find((o) => (o.valor === "" ? VACIO : o.valor) === actual);
  // La clase del <select> original da el tamaño, borde y color; aquí solo se cambia a flex.
  const clase = className.replace(/(^|\s)block(?=\s|$)/g, " ");

  return (
    <Select.Root
      value={actual}
      disabled={disabled}
      name={name}
      onValueChange={(v) => onChange?.({ target: { value: v === VACIO ? "" : v, name, id } })}
    >
      <Select.Trigger
        id={id}
        data-desplegable=""
        aria-label={ariaLabel}
        className={`${clase} flex min-w-0 cursor-default items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60`}
      >
        <span className={`truncate ${elegida && elegida.valor !== "" ? "" : "text-plum-soft"}`}>{elegida?.texto ?? ""}</span>
        <Select.Icon className="flex shrink-0 text-plum-soft transition-transform duration-200 data-[popup-open]:rotate-180">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner alignItemWithTrigger={false} side="bottom" align="start" sideOffset={6} collisionPadding={12} className="z-[80]">
          <Select.Popup className="menu-cuenta admin-ui max-h-[min(20rem,var(--available-height))] min-w-[var(--anchor-width)] origin-[var(--transform-origin)] overflow-y-auto rounded-2xl border border-plum/15 bg-[var(--admin-surface)] p-1.5 text-plum shadow-[0_20px_40px_-18px_rgb(0_0_0/0.35)] outline-none">
            {opciones.map((o) => (
              <Select.Item
                key={o.valor || VACIO}
                value={o.valor === "" ? VACIO : o.valor}
                disabled={o.disabled}
                className={`flex cursor-default items-center justify-between gap-6 rounded-xl px-3.5 py-2.5 text-sm font-semibold outline-none select-none data-[highlighted]:bg-plum/[0.06] data-[disabled]:opacity-40 ${o.valor === "" ? "text-plum-soft" : ""}`}
              >
                <Select.ItemText>{o.texto}</Select.ItemText>
                <Select.ItemIndicator className="text-berry">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5 10 17.5 19 7" /></svg>
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
