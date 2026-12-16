import type { Metadata } from "next";
import { ProveedorCompra } from "@/componentes/compra/Compra";
import { VistaCheckout } from "@/componentes/compra/VistaCheckout";
import { lugaresRecojo } from "@/lib/sedes";

export const metadata: Metadata = { title: "Finalizar compra", robots: { index: false, follow: false } };

export default async function PaginaCheckout() {
  const lugares = await lugaresRecojo();
  return (
    <ProveedorCompra>
      <VistaCheckout lugaresRecojo={lugares} />
    </ProveedorCompra>
  );
}
