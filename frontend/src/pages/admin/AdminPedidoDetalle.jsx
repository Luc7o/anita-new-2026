import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../api/client.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useConfirm } from "../../components/ConfirmDialog.jsx";
import ErrorCarga from "../../components/ErrorCarga.jsx";
import ImagenOptimizada from "../../components/ImagenOptimizada.jsx";
import Spinner from "../../components/Spinner.jsx";
import { SkeletonDetalleAdmin } from "../../components/admin/EsqueletosAdmin.jsx";
import { InsigniaEstadoPedido, InsigniaEntregaPedido, InsigniaEstadoPago } from "../../components/admin/InsigniasPedido.jsx";
import LineaAvancePedido from "../../components/admin/LineaAvancePedido.jsx";
import { CAJA, ENLACE, Tarjeta } from "../../components/admin/Tarjetas.jsx";
import { IconArrowLeft, IconCopy, IconMapPin, IconPackage, IconReceipt, IconWhatsApp } from "../../components/Icons.jsx";
import { linkWhatsApp } from "../../hooks/useConfigTienda.js";
import { rutaAdmin } from "../../lib/appMode.js";
import { fechaHora, soles } from "../../formato.js";
import { textoVariante } from "../../utils/tallas.js";
import { ALMACEN, VENTAS, PUEDE_GESTIONAR_PEDIDOS, PUEDE_GESTIONAR_REEMBOLSOS, PUEDE_GESTIONAR_STOCK } from "../../roles.js";

const PRINCIPAL = "inline-flex min-h-11 items-center justify-center rounded-full bg-plum px-6 text-sm font-semibold text-ivory transition-colors hover:bg-plum/85 disabled:opacity-50";
const SECUNDARIO = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-plum/25 px-5 text-sm font-semibold text-plum transition-colors hover:border-plum disabled:opacity-50";
const CHICO = "inline-flex min-h-10 items-center gap-2 rounded-full border border-plum/20 px-4 text-sm font-semibold text-plum transition-colors hover:border-plum";

const MOTIVOS_CANCELACION = {
  vencimiento_pago: "Se canceló solo porque no se pagó a tiempo.",
  cliente: "Lo canceló el cliente.",
  admin: "Se canceló desde el panel.",
  pago_rechazado: "Se canceló porque el pago fue rechazado.",
  sin_stock: "Se canceló por falta de stock.",
};

// Qué toca hacer con el pedido según en qué va. `estado` o `pago` es a lo que lo mueve el botón;
// `quien` dice qué permiso hace falta para que el botón aparezca.
function siguientePaso(p) {
  if (p.estado_pago === "reembolso_pendiente") {
    return {
      titulo: `Devuelve ${soles(p.total)}`,
      texto: p.culqi_cargo_id
        ? "El pedido se canceló después de pagado. Al reembolsar, Culqi devuelve el dinero automáticamente."
        : "El pedido se canceló después de pagado. Devuelve el dinero por Yape o transferencia y luego márcalo aquí.",
      quien: "pagos", pago: "reembolsado", boton: p.culqi_cargo_id ? "Reembolsar" : "Ya devolví el dinero",
    };
  }
  if (p.estado_pago === "reembolsando") {
    return {
      titulo: "Confirma el reembolso",
      texto: "Se pidió el reembolso a Culqi, pero no confirmó el resultado. Búscalo en el panel de Culqi: si aparece, confírmalo aquí. No se vuelve a reembolsar.",
      quien: "pagos", pago: "reembolsado", boton: "Ya aparece en Culqi",
    };
  }
  if (p.estado === "cancelado") {
    return { titulo: "Pedido cancelado", texto: `${MOTIVOS_CANCELACION[p.motivo_cancelacion] || ""} Ya no se puede modificar.`.trim() };
  }
  // Las ventas en tienda se guardan como «confirmado», pero el cliente ya se llevó todo.
  if (p.origen === "presencial") return { titulo: "Venta en tienda", texto: "Se pagó y se entregó en el momento. No queda nada por hacer." };
  if (p.estado === "entregado") return { titulo: "Pedido entregado", texto: "No queda nada por hacer." };
  if (p.estado_pago === "en_revision") {
    return {
      titulo: "Revisa si el pago se cobró",
      texto: `Culqi no confirmó a tiempo. Busca el cargo de ${soles(p.total)} en el panel de Culqi: si aparece, confírmalo; si no, recházalo y el pedido se cancela.`,
      quien: "pagos", pago: "verificado", boton: "Sí, se cobró", rechazar: true,
    };
  }
  if (["tarjeta", "yape"].includes(p.metodo_pago) && p.estado_pago !== "verificado") {
    return {
      titulo: "Esperando el pago",
      texto: `No lo prepares todavía. Cuando el cliente pague, el pedido se confirma solo.${p.fecha_limite_pago ? ` Tiene plazo hasta el ${fechaHora(p.fecha_limite_pago)}.` : ""}`,
    };
  }
  switch (p.estado) {
    case "pendiente":
      return { titulo: "Confirma el pedido", texto: "Revisa los productos y confírmalo para poder prepararlo.", quien: "ventas", estado: "confirmado", boton: "Confirmar pedido" };
    case "confirmado":
      return { titulo: "Prepara el pedido", texto: `${p.estado_pago === "verificado" ? "Ya está pagado. " : ""}Márcalo cuando empieces a separar los productos.`, quien: "todos", estado: "preparando", boton: "Empezar a preparar" };
    case "preparando":
      return p.requiere_codigo_recojo
        ? { titulo: "Deja listo el paquete", texto: "Al marcarlo, el cliente recibe un correo con el código para recogerlo en la tienda.", quien: "todos", estado: "listo_recojo", boton: "Listo para recoger" }
        : { titulo: "Envía el pedido", texto: "Al marcarlo, el cliente recibe un correo que dice que va en camino.", quien: "todos", estado: "enviado", boton: "Marcar como enviado" };
    case "enviado":
      return { titulo: "Confirma la entrega", texto: "Márcalo cuando el cliente ya tenga el paquete.", quien: "ventas", estado: "entregado", boton: "Marcar como entregado" };
    case "listo_recojo":
      return {
        titulo: "Entrega el pedido en la tienda",
        texto: `Pide el código de 6 dígitos que llegó al correo del cliente y revisa su ${p.envio_tipo_documento?.toUpperCase() || "documento"}${p.envio_numero_documento ? ` ${p.envio_numero_documento}` : ""}.`,
        quien: "ventas", estado: "entregado", boton: "Confirmar entrega", codigo: p.requiere_codigo_recojo,
      };
    default:
      return { titulo: p.estado_label, texto: "" };
  }
}

// Al pasar de un pedido a otro (Ctrl+K) se empieza de cero: nada del anterior queda en pantalla.
export default function AdminPedidoDetalle() {
  const { id } = useParams();
  return <Detalle key={id} id={id} />;
}

function Detalle({ id }) {
  const { usuario } = useAuth();
  const toast = useToast();
  const confirmar = useConfirm();
  const [pedido, setPedido] = useState(null);
  const [errorCarga, setErrorCarga] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [bajando, setBajando] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [errorCodigo, setErrorCodigo] = useState("");

  const cargar = () => {
    setErrorCarga("");
    return api.adminPedido(id).then(setPedido).catch((err) => setErrorCarga(err.message || "Revisa tu conexión e inténtalo de nuevo."));
  };
  useEffect(() => {
    cargar();
  }, []);

  const volver = (
    <Link to={rutaAdmin("/pedidos")} className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-plum-soft hover:text-plum">
      <IconArrowLeft size={16} /> Pedidos
    </Link>
  );

  if (!pedido) {
    if (!errorCarga) return <SkeletonDetalleAdmin etiqueta="Cargando pedido" />;
    return <div>{volver}<ErrorCarga className="mt-4" titulo="No se pudo cargar el pedido" mensaje={errorCarga} onReintentar={cargar} /></div>;
  }

  const p = pedido;
  const rol = usuario?.rol;
  // Ventas ve todos los pedidos pero solo gestiona los de delivery hechos en la web; Almacén
  // prepara y despacha, sin confirmar ni entregar. El servidor exige lo mismo.
  const ventasSoloLee = rol === VENTAS && !(p.tipo_entrega === "delivery" && p.origen === "online");
  const puede = {
    todos: PUEDE_GESTIONAR_PEDIDOS.includes(rol) && !ventasSoloLee,
    pagos: PUEDE_GESTIONAR_REEMBOLSOS.includes(rol) && !ventasSoloLee,
  };
  puede.ventas = puede.todos && rol !== ALMACEN;

  const enTienda = p.origen === "presencial";
  const paso = siguientePaso(p);
  const tieneBoton = Boolean(paso.quien && puede[paso.quien]);
  const ajeno = Boolean(paso.quien) && !tieneBoton; // el paso existe, pero no es de esta cuenta
  const cancelable = puede.pagos && ["pendiente", "confirmado", "preparando", "listo_recojo"].includes(p.estado) && p.estado_pago !== "en_revision";
  const nombre = p.envio_nombre || p.cliente || "el cliente";
  const monto = soles(p.total).replace(" ", " "); // que «S/» no quede solo al final de una línea

  const hacer = async (accion, exito) => {
    setOcupado(true);
    try {
      const r = await accion();
      if (r?.error) toast.error(r.error); // reembolso sin confirmar: Culqi no respondió a tiempo
      else toast.success(exito);
    } catch (err) {
      toast.error(err.message || "No se pudo guardar el cambio.");
    }
    await cargar();
    setOcupado(false);
  };

  const avanzar = async (e) => {
    e.preventDefault();
    if (paso.pago) return revisarPago(paso.pago);
    if (paso.codigo) {
      if (codigo.length !== 6) return setErrorCodigo("Escribe los 6 dígitos del código.");
      setErrorCodigo("");
      setOcupado(true);
      try {
        await api.adminCambiarEstadoPedido(id, "entregado", codigo);
        toast.success("Pedido entregado");
        await cargar();
      } catch (err) {
        setErrorCodigo(err.message);
      }
      return setOcupado(false);
    }
    if (paso.estado === "entregado" && !(await confirmar({
      title: "¿Marcar como entregado?",
      message: `Confirma que ${nombre} ya recibió el pedido ${p.numero_pedido}. Después no se puede deshacer.`,
      confirmText: "Sí, entregado",
      cancelText: "No, volver",
    }))) return;
    hacer(() => api.adminCambiarEstadoPedido(id, paso.estado), "Pedido actualizado");
  };

  const cancelar = async () => {
    if (!(await confirmar({
      title: enTienda ? "¿Anular esta venta?" : "¿Cancelar este pedido?",
      message: `Los productos vuelven al stock y no se puede deshacer.${p.estado_pago === "verificado" ? ` Como ya está pagado, después tendrás que devolver ${monto}.` : ""}`,
      tone: "danger",
      confirmText: enTienda ? "Sí, anular venta" : "Sí, cancelar pedido",
      cancelText: "No, volver",
    }))) return;
    hacer(() => api.adminCambiarEstadoPedido(id, "cancelado"), enTienda ? "Venta anulada" : "Pedido cancelado");
  };

  // Rechazar y reembolsar mueven dinero: siempre se confirman con el monto a la vista.
  const revisarPago = async (estadoPago) => {
    const pregunta = {
      rechazado: {
        title: `¿Rechazar el pago de ${monto}?`,
        message: "El pedido se cancela y los productos vuelven al stock. Hazlo solo si comprobaste que el cargo no existe en Culqi.",
        tone: "danger", confirmText: "Sí, rechazar pago",
      },
      reembolsado: p.estado_pago === "reembolsando"
        ? { title: "¿Confirmar el reembolso?", message: `Marca los ${monto} como devueltos solo si ya aparecen en el panel de Culqi.`, confirmText: "Sí, ya aparece" }
        : p.culqi_cargo_id
          ? { title: `¿Reembolsar ${monto} a ${nombre}?`, message: "Culqi devolverá el dinero ahora mismo. No se puede deshacer.", tone: "danger", confirmText: "Sí, reembolsar" }
          : { title: `¿Ya devolviste ${monto} a ${nombre}?`, message: "Esto solo lo deja anotado: el dinero lo devuelves tú.", confirmText: "Sí, ya lo devolví" },
      verificado: { title: `¿Confirmar el pago de ${monto}?`, message: "Hazlo solo si viste el cargo en el panel de Culqi.", confirmText: "Sí, se cobró" },
    }[estadoPago];
    if (!(await confirmar({ cancelText: "No, volver", ...pregunta }))) return;
    const exito = { rechazado: "Pago rechazado y pedido cancelado", reembolsado: "Reembolso registrado", verificado: "Pago confirmado" }[estadoPago];
    hacer(() => api.adminRevisarPago(id, estadoPago), exito);
  };

  const copiar = async (texto, aviso) => {
    try {
      await navigator.clipboard.writeText(texto);
      toast.success(aviso);
    } catch {
      toast.error("No se pudo copiar. Selecciona el texto y cópialo a mano.");
    }
  };

  const bajarBoleta = async () => {
    setBajando(true);
    try {
      await api.adminBoletaPedido(p.id, p.numero_pedido);
    } catch (err) {
      toast.error(err.message || "No se pudo generar la boleta.");
    }
    setBajando(false);
  };

  const zona = [p.envio_distrito, p.envio_provincia, p.envio_dpto].filter((z, i, todas) => z && todas.indexOf(z) === i).join(", ");
  const direccion = [p.envio_direccion, zona].filter(Boolean).join(", ");
  const telefono = p.envio_telefono || p.cliente_telefono;
  const whatsapp = linkWhatsApp(telefono);
  const correo = p.envio_email || p.cliente_email;
  const saludo = `Hola${p.envio_nombre ? ` ${p.envio_nombre.trim().split(/\s+/)[0]}` : ""}, te escribimos de Anita New Style por tu pedido ${p.numero_pedido}.`;
  const unidades = p.detalles.reduce((n, d) => n + d.cantidad, 0);
  const descuento = p.subtotal + p.costo_envio - p.total;

  return (
    <div>
      {volver}
      <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-plum">{p.numero_pedido}</h1>
          <p className="mt-0.5 text-sm text-plum-soft">{fechaHora(p.fecha_creacion)}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(!enTienda || p.estado === "cancelado") && <InsigniaEstadoPedido estado={p.estado} label={p.estado_label} />}
            <InsigniaEntregaPedido pedido={p} />
          </div>
        </div>
        {p.estado_pago === "verificado" && (
          <button type="button" onClick={bajarBoleta} disabled={bajando} className={SECUNDARIO}>
            {bajando ? <><Spinner />Generando...</> : <><IconReceipt size={16} /> Descargar boleta</>}
          </button>
        )}
      </div>

      <section className={`${CAJA} mt-6 p-5 sm:p-6`}>
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
          <div className="max-w-xl">
            <h2 className="text-xl font-extrabold text-plum">{ajeno ? (paso.pago ? p.estado_pago_label : p.estado_label) : paso.titulo}</h2>
            <p className="mt-1 text-sm text-plum-soft">{ajeno ? "El siguiente paso le toca a otra persona del equipo." : paso.texto}</p>
          </div>
          {tieneBoton && (
            <form onSubmit={avanzar} noValidate className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              {paso.codigo && (
                <input
                  aria-label="Código de recojo"
                  aria-invalid={Boolean(errorCodigo)}
                  aria-describedby={errorCodigo ? "error-codigo" : undefined}
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={6}
                  placeholder="000000"
                  value={codigo}
                  onChange={(e) => { setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6)); setErrorCodigo(""); }}
                  className="h-11 w-full rounded-[10px] border border-plum/20 bg-[var(--admin-surface)] text-center text-lg font-bold tracking-[0.25em] text-plum tabular-nums placeholder:text-plum/25 focus:border-plum focus:outline-hidden sm:w-40"
                />
              )}
              <button type="submit" disabled={ocupado} className={`${PRINCIPAL} w-full sm:w-auto`}>
                {ocupado ? <><Spinner />Guardando...</> : paso.boton}
              </button>
              {paso.rechazar && <button type="button" disabled={ocupado} onClick={() => revisarPago("rechazado")} className={`${SECUNDARIO} w-full sm:w-auto`}>No se cobró</button>}
              {errorCodigo && <p id="error-codigo" role="alert" className="w-full text-sm font-semibold text-peligro">{errorCodigo}</p>}
            </form>
          )}
        </div>
        {p.estado !== "cancelado" && !enTienda && (
          <div className="mt-6 border-t border-plum/10 pt-5"><LineaAvancePedido pedido={p} /></div>
        )}
      </section>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Tarjeta titulo="Productos" nota={`${unidades} ${unidades === 1 ? "unidad" : "unidades"}`}>
          {p.nota && (
            <p className="mb-4 rounded-[12px] bg-aviso/10 px-4 py-3 text-sm text-plum wrap-anywhere"><b>Nota del cliente:</b> {p.nota}</p>
          )}
          <ul className="divide-y divide-plum/10">
            {p.detalles.map((d) => (
              <li key={d.id} className="flex items-center gap-4 py-3 first:pt-0">
                {d.producto_imagen
                  ? <ImagenOptimizada src={d.producto_imagen} className="h-20 w-16 shrink-0 rounded-[10px] object-cover" />
                  : <span aria-hidden="true" className="grid h-20 w-16 shrink-0 place-items-center rounded-[10px] bg-plum/[0.06] text-plum-soft"><IconPackage size={20} /></span>}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-plum wrap-anywhere">
                    {PUEDE_GESTIONAR_STOCK.includes(rol) ? <Link to={rutaAdmin(`/productos/${d.producto_id}`)} className="hover:underline">{d.producto_nombre}</Link> : d.producto_nombre}
                  </p>
                  {textoVariante(d) && <p className="text-sm text-plum">{textoVariante(d)}</p>}
                  <p className={`mt-0.5 text-sm ${d.cantidad > 1 ? "font-bold text-plum" : "text-plum-soft"}`}>
                    {d.cantidad} × {soles(d.precio_unit)}
                  </p>
                </div>
                <p className="shrink-0 font-semibold tabular-nums text-plum">{soles(d.subtotal)}</p>
              </li>
            ))}
          </ul>
          <dl className="grid gap-1.5 border-t border-plum/10 pt-4 text-sm text-plum-soft">
            <Monto titulo="Subtotal" valor={soles(p.subtotal)} />
            {descuento > 0.004 && <Monto titulo="Descuento" valor={`− ${soles(descuento)}`} />}
            {p.tipo_entrega === "delivery" && <Monto titulo="Envío" valor={p.costo_envio ? soles(p.costo_envio) : "Gratis"} />}
            <Monto titulo="Total" valor={soles(p.total)} className="mt-1 text-lg font-extrabold text-plum" />
          </dl>
        </Tarjeta>

        <div className="grid gap-4">
          <Tarjeta titulo="Cliente">
            <p className="font-semibold text-plum wrap-anywhere">{p.envio_nombre || p.cliente || "Sin nombre"}</p>
            <div className="mt-1 grid gap-0.5 text-sm text-plum-soft">
              {p.envio_numero_documento && <p>{p.envio_tipo_documento?.toUpperCase() || "Documento"} {p.envio_numero_documento}</p>}
              {telefono && <p><a href={`tel:${telefono}`} className="hover:underline">{telefono}</a></p>}
              {correo && <p className="wrap-anywhere"><a href={`mailto:${correo}`} className="hover:underline">{correo}</a></p>}
              {p.cliente && p.envio_nombre && p.cliente.trim().toLowerCase() !== p.envio_nombre.trim().toLowerCase() && <p>Compró con la cuenta de {p.cliente}</p>}
            </div>
            {whatsapp && (
              <a href={`${whatsapp}?text=${encodeURIComponent(saludo)}`} target="_blank" rel="noreferrer" className={`${CHICO} mt-4`}>
                <IconWhatsApp size={17} /> Escribir por WhatsApp
              </a>
            )}
          </Tarjeta>

          {p.tipo_entrega === "recojo" && p.recojo_lugar && (
            <Tarjeta titulo="Lugar de recojo">
              <p className="font-semibold text-plum wrap-anywhere">{p.recojo_lugar}</p>
            </Tarjeta>
          )}

          {p.tipo_entrega === "delivery" && direccion && (
            <Tarjeta titulo="Dirección de entrega">
              <p className="font-semibold text-plum wrap-anywhere">{p.envio_direccion}</p>
              {zona && <p className="text-sm text-plum-soft">{zona}</p>}
              {p.envio_referencia && <p className="mt-1 text-sm text-plum wrap-anywhere">Referencia: {p.envio_referencia}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={CHICO}
                  onClick={() => copiar([p.envio_nombre, telefono, direccion, p.envio_referencia && `Referencia: ${p.envio_referencia}`].filter(Boolean).join("\n"), "Datos de entrega copiados")}
                >
                  <IconCopy size={15} /> Copiar datos
                </button>
                <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccion)}`} target="_blank" rel="noreferrer" className={CHICO}>
                  <IconMapPin size={16} /> Ver en el mapa
                </a>
              </div>
            </Tarjeta>
          )}

          <Tarjeta titulo="Pago" accion={p.estado_pago !== "no_aplica" && <InsigniaEstadoPago estado={p.estado_pago} label={p.estado_pago_label} />}>
            <p className="text-sm text-plum">{p.metodo_pago === "efectivo" && enTienda ? "Efectivo" : p.metodo_pago_label} · <b>{soles(p.total)}</b></p>
            {p.fecha_pago && <p className="mt-0.5 text-sm text-plum-soft">Pagado el {fechaHora(p.fecha_pago)}</p>}
            {p.culqi_cargo_id && puede.pagos && (
              <p className="mt-2 text-sm text-plum-soft wrap-anywhere">
                Cargo en Culqi: {p.culqi_cargo_id}{" "}
                <button type="button" onClick={() => copiar(p.culqi_cargo_id, "Código del cargo copiado")} className={ENLACE}>Copiar</button>
              </p>
            )}
          </Tarjeta>

          {cancelable && (
            <button type="button" onClick={cancelar} disabled={ocupado} className="min-h-11 justify-self-start px-1 text-sm font-semibold text-peligro hover:underline disabled:opacity-50">
              {enTienda ? "Anular venta" : "Cancelar pedido"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const Monto = ({ titulo, valor, className = "" }) => (
  <div className={`flex justify-between gap-4 ${className}`}><dt>{titulo}</dt><dd className="tabular-nums">{valor}</dd></div>
);
