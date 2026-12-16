import { Cabecera } from "@/componentes/Cabecera";
import { Pie } from "@/componentes/Pie";
import { Atajos } from "@/componentes/movil/Atajos";
import { FranjaTemporada } from "@/componentes/temporada/FranjaTemporada";
import { temaActivo } from "@/lib/temaTemporada";

// Con el tema de Navidad puesto (Configuración del panel) va la franja roja arriba. Los
// colores, la nieve y el duende los pone el layout raíz (app/layout.tsx).
export default async function LayoutTienda({ children }: { children: React.ReactNode }) {
  const tema = await temaActivo();
  return (
    <>
      {tema && <FranjaTemporada tema={tema} />}
      <Cabecera />
      <main id="contenido">{children}</main>
      <Pie />
      <Atajos />
    </>
  );
}
