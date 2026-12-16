import type { Metadata } from "next";
import { Cabecera } from "@/componentes/Cabecera";
import { Pie } from "@/componentes/Pie";
import { Atajos } from "@/componentes/movil/Atajos";
import { ProveedorSesion } from "@/componentes/cuenta/Sesion";
import { CargandoCuenta, MaquetaCuenta } from "@/componentes/cuenta/MaquetaCuenta";
import { FranjaTemporada } from "@/componentes/temporada/FranjaTemporada";
import { temaActivo } from "@/lib/temaTemporada";

// Mi cuenta: con la cabecera y el pie de la tienda, y solo con sesión.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function LayoutCuenta({ children }: { children: React.ReactNode }) {
  const tema = await temaActivo();
  return (
    <>
      {tema && <FranjaTemporada tema={tema} />}
      <Cabecera />
      <main id="contenido">
        <ProveedorSesion cargando={<CargandoCuenta />}>
          <MaquetaCuenta>{children}</MaquetaCuenta>
        </ProveedorSesion>
      </main>
      <Pie />
      <Atajos />
    </>
  );
}
