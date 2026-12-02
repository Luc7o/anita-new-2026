import React, { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client.js";
import ErrorCarga from "../../components/ErrorCarga.jsx";
import { SkeletonPanelAdmin } from "../../components/admin/EsqueletosAdmin.jsx";
import { Tarjeta } from "../../components/admin/Tarjetas.jsx";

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
    <div>
      <h1 className="text-2xl font-extrabold text-plum">Estado del sistema</h1>
      <p className="mt-0.5 max-w-2xl text-sm text-plum-soft">Lo técnico de la tienda. No hace falta mirarlo a diario: los números en rojo indican que algo necesita atención.</p>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
        <Tarjeta titulo="Servidor" nota="Últimas 24 horas">
          <Lista
            filas={[
              ["Respuestas", (datos.total_requests_24h ?? 0).toLocaleString("es-PE")],
              ["Tiempo promedio", datos.latencia_promedio_ms == null ? "—" : `${datos.latencia_promedio_ms} ms`],
              ["Con error", datos.tasa_error_24h == null ? "—" : `${datos.tasa_error_24h}%`, errorAlto],
            ]}
          />
        </Tarjeta>

        <Tarjeta titulo="Stock" nota="Últimos 30 días">
          <Lista
            filas={[
              ["Unidades vendidas", (datos.unidades_vendidas_30d ?? 0).toLocaleString("es-PE")],
              ["Devueltas al stock", (datos.unidades_restauradas_30d ?? 0).toLocaleString("es-PE")],
              ["Productos agotados ahora", datos.productos_sin_stock ?? 0, (datos.productos_sin_stock ?? 0) > 0],
            ]}
          />
        </Tarjeta>

        <Tarjeta titulo="Pagos con Culqi">
          <Lista
            filas={[
              ["Intentos de pago", (datos.total_intentos_pago ?? 0).toLocaleString("es-PE")],
              ["Rechazados", datos.tasa_rechazo_pago == null ? "—" : `${datos.tasa_rechazo_pago}%`, rechazoAlto],
            ]}
          />
          {datos.motivos_rechazo_pago?.length > 0 && (
            <>
              <h3 className="mb-4 mt-6 text-sm font-bold text-plum">Por qué se rechazan</h3>
              <Lista filas={datos.motivos_rechazo_pago.map((m) => [m.motivo, m.cantidad])} />
            </>
          )}
        </Tarjeta>

        <Tarjeta titulo="Tiempo entre cada estado del pedido">
          {datos.tiempos_entre_estados?.length ? (
            <Lista filas={datos.tiempos_entre_estados.map((t) => [t.transicion.replace(/_/g, " "), horas(t.horas_promedio)])} />
          ) : <p className="text-sm text-plum-soft">Todavía no hay historial suficiente.</p>}
        </Tarjeta>

        <Tarjeta titulo="Promociones">
          <p className="text-sm text-plum">
            {datos.promociones_usadas ? (
              <>Se usaron <b>{datos.promociones_usadas}</b> veces, con <b>{soles(datos.monto_descuento_total)}</b> de descuento en total.</>
            ) : "Todavía nadie usó un cupón o descuento en el checkout."}
          </p>
        </Tarjeta>
      </div>
    </div>
  );
}

// Filas [nombre, valor, alerta]: con alerta el valor va en rojo.
function Lista({ filas }) {
  return (
    <ul className="-my-2.5 divide-y divide-plum/10">
      {filas.map(([nombre, valor, alerta]) => (
        <li key={nombre} className="flex items-center justify-between gap-4 py-2.5 text-sm text-plum">
          <span className="first-letter:uppercase">{nombre}</span>
          <b className={`shrink-0 text-base tabular-nums ${alerta ? "text-peligro" : ""}`}>{valor}</b>
        </li>
      ))}
    </ul>
  );
}
