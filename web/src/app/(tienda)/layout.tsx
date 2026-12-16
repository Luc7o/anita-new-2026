import { Cabecera } from "@/componentes/Cabecera";
import { Pie } from "@/componentes/Pie";
import { Atajos } from "@/componentes/movil/Atajos";
import { ScriptEnLinea } from "@/componentes/ScriptEnLinea";
import { FranjaTemporada } from "@/componentes/temporada/FranjaTemporada";
import { Nieve } from "@/componentes/temporada/Nieve";
import { temaActivo } from "@/lib/temaTemporada";

// Con el tema de Navidad puesto (Configuración del panel), la tienda se pone en «Noche roja»:
// fondo oscuro, rojo en lugar del magenta y copos de nieve. Si la persona ya eligió claro u
// oscuro con su botón, se respeta su elección; si no, en Navidad entra en oscuro.
const temaNavidadAntesDePintar = `(function(){try{var r=document.documentElement;r.classList.add("tema-navidad");if(!localStorage.getItem("anita-tema"))r.classList.add("dark")}catch(e){}})()`;

export default async function LayoutTienda({ children }: { children: React.ReactNode }) {
  const tema = await temaActivo();
  return (
    <>
      {tema && <ScriptEnLinea codigo={temaNavidadAntesDePintar} />}
      {tema && <FranjaTemporada tema={tema} />}
      <Cabecera />
      <main id="contenido">{children}</main>
      <Pie />
      <Atajos />
      {tema?.nieve && <Nieve />}
    </>
  );
}
