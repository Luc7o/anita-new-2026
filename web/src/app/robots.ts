import type { MetadataRoute } from "next";
import { URL_TIENDA } from "@/lib/sitio";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      disallow: [
        "/carrito", "/checkout", "/pedidos", "/perfil", "/admin", "/ingresar", "/registro",
        // La tienda con filtros finos, búsqueda u orden: cada combinación es una página distinta que
        // se arma desde cero (sin caché). Un robot que las recorre todas gasta muchísimo tráfico y
        // CPU en Vercel. Categoría, ofertas y página siguen abiertas para los buscadores.
        "/*q=", "/*colores=", "/*tallas=", "/*genero=", "/*precio_min=", "/*precio_max=", "/*orden=",
      ],
    },
    sitemap: `${URL_TIENDA}/sitemap.xml`,
  };
}
