import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { UNSAFE_NavigationContext } from "react-router-dom";
import { useConfirm } from "../components/ConfirmDialog.jsx";

/**
 * Evita perder un formulario a medias. Se marca como tocado con cualquier cambio de un campo:
 *
 *   const cambios = useSinGuardar();
 *   const cerrar = async () => { if (await cambios.puedeSalir()) setAbierto(false); };
 *   <form onInput={cambios.tocar}>…
 *
 * Los botones que cambian datos (quitar una foto, agregar una talla) llaman a tocar() aparte, y al
 * abrir o guardar se llama a limpiar().
 */
export function useSinGuardar() {
  const confirmar = useConfirm();
  const [tocado, setTocado] = useState(false);
  const ref = useRef(false); // el valor al instante, sin esperar a que React vuelva a dibujar

  const marcar = useCallback((valor) => {
    ref.current = valor;
    setTocado(valor);
  }, []);
  const tocar = useCallback(() => marcar(true), [marcar]);
  const limpiar = useCallback(() => marcar(false), [marcar]);

  const puedeSalir = useCallback(async () => {
    if (!ref.current) return true;
    const salir = await confirmar({
      title: "¿Salir sin guardar?",
      message: "Se perderá lo que cambiaste en este formulario.",
      tone: "danger",
      confirmText: "Salir sin guardar",
      cancelText: "Seguir editando",
    });
    if (salir) limpiar();
    return salir;
  }, [confirmar, limpiar]);

  return { tocado, ref, tocar, limpiar, puedeSalir };
}

/**
 * Para formularios que ocupan una página: pregunta también al usar el menú, el buscador, el botón
 * Atrás o al cerrar la pestaña. (React Router solo trae esto para sus «data routers», y el panel
 * usa BrowserRouter; por eso se interceptan push y replace mientras la página está abierta.)
 */
export function useBloquearSalida({ tocado, ref, limpiar, puedeSalir }) {
  const { navigator } = useContext(UNSAFE_NavigationContext);

  useEffect(() => {
    const { push, replace } = navigator;
    const conPermiso = (original) => async (...args) => {
      if (await puedeSalir()) original.apply(navigator, args);
    };
    // Sin cambios pendientes se navega como siempre, en el mismo instante.
    navigator.push = (...args) => (ref.current ? conPermiso(push)(...args) : push.apply(navigator, args));
    navigator.replace = (...args) => (ref.current ? conPermiso(replace)(...args) : replace.apply(navigator, args));
    return () => {
      navigator.push = push;
      navigator.replace = replace;
    };
  }, [navigator, puedeSalir, ref]);

  useEffect(() => {
    if (!tocado) return undefined;
    const alCerrarPestana = (e) => e.preventDefault();
    window.addEventListener("beforeunload", alCerrarPestana);

    // Botón Atrás: se deja una entrada igual delante, así el primer «atrás» no cambia de página y
    // da tiempo a preguntar.
    const apartar = () => window.history.pushState({ ...window.history.state, idx: (window.history.state?.idx ?? 0) + 1, guardia: true }, "");
    if (!window.history.state?.guardia) apartar();
    const alVolver = async () => {
      if (!ref.current) return;
      if (await puedeSalir()) window.history.back();
      else apartar();
    };
    window.addEventListener("popstate", alVolver);
    return () => {
      window.removeEventListener("beforeunload", alCerrarPestana);
      window.removeEventListener("popstate", alVolver);
    };
  }, [tocado, puedeSalir, ref, limpiar]);
}
