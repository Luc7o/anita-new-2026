import React, { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client.js";
import ErrorCarga from "../../components/ErrorCarga.jsx";
import { SkeletonPanelAdmin } from "../../components/admin/EsqueletosAdmin.jsx";

// Estado del sistema (Ajustes, solo el dueño): lo técnico que antes ocupaba una pestaña del
// dashboard — pagos con Culqi, rendimiento del servidor, promociones — y el detalle operativo
// (tiempo entre cada estado del pedido, movimientos de stock). No es del día a día: se mira
// cuando algo falla.

const soles = (n) => `S/ ${Number(n || 0).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const horas = (h) => (h == null ? "—" : h < 48 ? `${h.toLocaleString("es-PE", { maximumFractionDigits: 1 })} h` : `${(h / 24).toLocaleString("es-PE", { maximumFractionDigits: 1 })} días`);

export default function AdminSistema() {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(false);

  const cargar = useCallback(async () => {
    setError(false);
    try {
      setDatos(await api.adminKpisAvanzados());
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  if (error) return <ErrorCarga onReintentar={cargar} />;
  if (!datos) return <SkeletonPanelAdmin etiqueta="Cargando el estado del sistema" />;

  const errorAlto = (datos.tasa_error_24h ?? 0) >= 2;
  const rechazoAlto = (datos.tasa_rechazo_pago ?? 0) >= 20;

  return (
    <div className="mx-auto max-w-5xl">
      <p className="ceja">Solo para el dueño</p>
      <h1 className="titulo-revista mt-2 text-4xl text-plum sm:text-5xl">Estado del sistema</h1>
      <p className="mt-2 max-w-2xl text-sm text-plum-soft">Lo técnico de la tienda. No hace falta mirarlo a diario: los números en rojo indican que algo necesita atención.</p>

      <Bloque titulo="Servidor · últimas 24 horas">
        <div className="grid grid-cols-3 border-y border-plum/12">
          <Cifra titulo="Respuestas" valor={(datos.total_requests_24h ?? 0).toLocaleString("es-PE")} />
          <Cifra titulo="Tiempo promedio" valor={datos.latencia_promedio_ms == null ? "—" : `${datos.latencia_promedio_ms} ms`} />
          <Cifra titulo="Con error" valor={datos.tasa_error_24h == null ? "—" : `${datos.tasa_error_24h}%`} alerta={errorAlto} />
        </div>
      </Bloque>

      <Bloque titulo="Pagos con Culqi">
        <div className="grid grid-cols-2 border-y border-plum/12">
          <Cifra titulo="Intentos de pago" valor={(datos.total_intentos_pago ?? 0).toLocaleString("es-PE")} />
          <Cifra titulo="Rechazados" valor={datos.tasa_rechazo_pago == null ? "—" : `${datos.tasa_rechazo_pago}%`} alerta={rechazoAlto} />
        </div>
        {datos.motivos_rechazo_pago?.length > 0 && (
          <>
            <p className="ceja mt-6 border-b border-plum pb-2.5">Por qué se rechazan</p>
            <Lista filas={datos.motivos_rechazo_pago.map((m) => [m.motivo, m.cantidad])} />
          </>
        )}
      </Bloque>

      <Bloque titulo="Pedidos: tiempo entre cada estado">
        {datos.tiempos_entre_estados?.length ? (
          <Lista filas={datos.tiempos_entre_estados.map((t) => [t.transicion.replace(/_/g, " "), horas(t.horas_promedio)])} />
        ) : <p className="text-sm text-plum-soft">Todavía no hay historial suficiente.</p>}
      </Bloque>

      <Bloque titulo="Stock · últimos 30 días">
        <div className="grid grid-cols-3 border-y border-plum/12">
          <Cifra titulo="Unidades vendidas" valor={(datos.unidades_vendidas_30d ?? 0).toLocaleString("es-PE")} />
          <Cifra titulo="Devueltas al stock" valor={(datos.unidades_restauradas_30d ?? 0).toLocaleString("es-PE")} />
          <Cifra titulo="Productos agotados" valor={datos.productos_sin_stock ?? 0} alerta={(datos.productos_sin_stock ?? 0) > 0} />
        </div>
      </Bloque>

      <Bloque titulo="Promociones">
        <p className="text-sm text-plum">
          {datos.promociones_usadas ? (
            <>Se usaron <b>{datos.promociones_usadas}</b> veces, con <b>{soles(datos.monto_descuento_total)}</b> de descuento en total.</>
          ) : "Todavía nadie usó un cupón o descuento en el checkout."}
        </p>
      </Bloque>
    </div>
  );
}

function Bloque({ titulo, children }) {
  return (
    <section className="mt-12">
      <h2 className="titulo-revista text-2xl text-plum">{titulo}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Cifra({ titulo, valor, alerta = false }) {
  return (
    <div className="border-plum/12 py-5 pr-4 [&:not(:last-child)]:border-r sm:px-5 sm:first:pl-0">
      <p className="ceja">{titulo}</p>
      <p className={`mt-2 text-2xl font-extrabold tracking-tight ${alerta ? "text-peligro" : "text-plum"}`}>{valor}</p>
    </div>
  );
}

function Lista({ filas }) {
  return (
    <ul className="m-0 list-none p-0 text-sm">
      {filas.map(([a, b]) => (
        <li key={a} className="flex justify-between gap-4 border-b border-plum/12 py-2.5 text-plum"><span className="first-letter:uppercase">{a}</span><b className="font-mono tabular-nums">{b}</b></li>
      ))}
    </ul>
  );
}
