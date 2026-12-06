import { listarCategorias } from "@/lib/catalogo";
import { BarraInferior } from "./BarraInferior";

// Barra inferior del celular con las categorías de la tienda para el buscador. Si la base no
// responde, la barra sale igual (el buscador queda sin la lista de categorías).
export async function Atajos() {
  const categorias = await listarCategorias().catch(() => []);
  return <BarraInferior categorias={categorias} />;
}
