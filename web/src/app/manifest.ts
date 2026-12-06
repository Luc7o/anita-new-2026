import type { MetadataRoute } from "next";
import { DESCRIPCION, MARCA } from "@/lib/sitio";

// La tienda como app instalable: «Agregar a pantalla de inicio» en el celular o «Instalar» en
// la computadora. Abre a pantalla completa, con el ícono de la marca.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: MARCA,
    short_name: "Anita",
    description: DESCRIPCION,
    lang: "es-PE",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#262523",
    categories: ["shopping", "lifestyle"],
    icons: [
      { src: "/icono-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icono-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Mis pedidos", url: "/pedidos", icons: [{ src: "/icono-192.png", sizes: "192x192" }] },
      { name: "Carrito", url: "/carrito", icons: [{ src: "/icono-192.png", sizes: "192x192" }] },
    ],
  };
}
