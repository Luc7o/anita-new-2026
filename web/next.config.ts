import type { NextConfig } from "next";

// El panel de administración vive en su propio dominio (frontend/, proyecto
// anita-new-2026-vcom). Los enlaces viejos a /admin/... de la tienda van allá.
const PANEL = (process.env.ADMIN_URL ?? "https://admin.anita-new-style.xyz").replace(/\/$/, "");

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    remotePatterns: [{ protocol: "https", hostname: "*.public.blob.vercel-storage.com" }],
    formats: ["image/avif", "image/webp"],
  },
  // /tienda depende de la dirección (filtros, búsqueda, página), así que Next.js la arma en cada
  // visita. Esta cabecera la guarda en el CDN de Vercel 5 minutos por dirección (y sirve la copia
  // vieja mientras arma la nueva). Es solo para el CDN de Vercel: el navegador no la ve y Next.js
  // no la pisa. Las navegaciones internas piden con ?_rsc=..., que es otra dirección en la caché.
  async headers() {
    return [
      {
        source: "/tienda",
        headers: [{ key: "Vercel-CDN-Cache-Control", value: "max-age=300, stale-while-revalidate=3600" }],
      },
    ];
  },
  async redirects() {
    return [
      { source: "/admin", destination: PANEL, permanent: false },
      { source: "/admin/:ruta*", destination: `${PANEL}/:ruta*`, permanent: false },
    ];
  },
};

export default config;
