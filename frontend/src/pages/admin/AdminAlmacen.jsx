import React from "react";
import { useSearchParams } from "react-router-dom";
import TabStock from "./almacen/TabStock.jsx";
import TabMovimientos from "./almacen/TabMovimientos.jsx";
import TabInventarioFisico from "./almacen/TabInventarioFisico.jsx";

const VISTAS = [
  { id: "stock", etiqueta: "Stock" },
  { id: "movimientos", etiqueta: "Historial" },
  { id: "inventario", etiqueta: "Contar inventario" },
];

export default function AdminAlmacen() {
  const [params, setParams] = useSearchParams();
  const vista = VISTAS.some((v) => v.id === params.get("vista")) ? params.get("vista") : "stock";

  const irA = (id) => setParams(id === "stock" ? {} : { vista: id });

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-2xl font-extrabold text-plum">Almacén</h1>
        <p className="mt-0.5 text-sm text-plum-soft">Qué tienes, qué falta reponer y qué se movió.</p>
      </div>

      <div role="tablist" aria-label="Secciones del almacén" className="mb-5 inline-flex max-w-full flex-wrap rounded-[22px] border border-plum/15 bg-[var(--admin-surface)] p-1">
        {VISTAS.map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            id={`tab-${v.id}`}
            aria-selected={vista === v.id}
            aria-controls={`panel-${v.id}`}
            onClick={() => irA(v.id)}
            className={`min-h-9 rounded-full px-5 text-sm font-semibold transition-colors ${vista === v.id ? "bg-plum text-ivory" : "text-plum-soft hover:text-plum"}`}
          >
            {v.etiqueta}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${vista}`} aria-labelledby={`tab-${vista}`}>
        {vista === "stock" && <TabStock />}
        {vista === "movimientos" && <TabMovimientos />}
        {vista === "inventario" && <TabInventarioFisico />}
      </div>
    </div>
  );
}
