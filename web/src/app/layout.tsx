import type { Metadata, Viewport } from "next";
import "@fontsource/manrope/latin-400.css";
import "@fontsource/manrope/latin-500.css";
import "@fontsource/manrope/latin-600.css";
import "@fontsource/manrope/latin-700.css";
import "@fontsource/manrope/latin-800.css";
import "@fontsource/bodoni-moda/latin-500-italic.css";
import "@fontsource/bodoni-moda/latin-700.css";
import "@fontsource/spline-sans-mono/latin-500.css";
import "@fontsource/spline-sans-mono/latin-600.css";
import "./globals.css";
import { BannerPrivacidad } from "@/componentes/BannerPrivacidad";
import { AvisoAlCargar } from "@/componentes/AvisoAlCargar";
import { ScriptEnLinea } from "@/componentes/ScriptEnLinea";
import { RegistroApp } from "@/componentes/InstalarApp";
import { DESCRIPCION, MARCA, URL_TIENDA } from "@/lib/sitio";
import { Nieve } from "@/componentes/temporada/Nieve";
import { Duende } from "@/componentes/temporada/Duende";
import { clasesTema, temaActivo } from "@/lib/temaTemporada";

export const metadata: Metadata = {
  metadataBase: new URL(URL_TIENDA),
  title: { default: `${MARCA} · Moda en Huancayo`, template: `%s · ${MARCA}` },
  description: DESCRIPCION,
  openGraph: { siteName: MARCA, locale: "es_PE", type: "website", images: ["/logo-anita-new-style.png"] },
  twitter: { card: "summary_large_image" },
  icons: { icon: "/favicon.ico", apple: "/apple-touch-icon.png" },
  // Abierta desde el ícono del iPhone, a pantalla completa y con su nombre corto.
  appleWebApp: { capable: true, title: "Anita", statusBarStyle: "black-translucent" },
};

// viewport-fit=cover: en la app y a pantalla completa el diseño llega hasta los bordes; las
// barras de arriba y abajo se apartan de la muesca y de la raya de inicio con env(safe-area-*).
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#262523" };

// Modo oscuro elegido con el botón de la tienda (clave anita-tema): se aplica antes
// de pintar para que no parpadee. Con un tema de temporada (clase tema-temporada, que pone el
// servidor: «Noche roja» de Navidad o «Medianoche dorada» de Año Nuevo), quien no eligió nada
// entra en oscuro.
const temaAntesDePintar = `(function(){try{var r=document.documentElement;var t=localStorage.getItem("anita-tema");var o=t==="dark"||(!t&&r.classList.contains("tema-temporada"))||((!t||t==="system")&&matchMedia("(prefers-color-scheme: dark)").matches);if(o)r.classList.add("dark")}catch(e){}})()`;

// El tema de temporada va aquí, en la raíz, y no en cada grupo de páginas: así sigue puesto al
// pasar de la tienda a Mi cuenta o a Ingresar, y no se pierde al volver sin recargar.
export default async function Raiz({ children }: { children: React.ReactNode }) {
  const tema = await temaActivo();
  return (
    <html lang="es" className={clasesTema(tema)} suppressHydrationWarning>
      <head>
        <ScriptEnLinea codigo={temaAntesDePintar} />
      </head>
      <body className="min-h-dvh bg-ivory text-plum antialiased">
        <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-plum focus:px-4 focus:py-2 focus:text-ivory">
          Saltar al contenido
        </a>
        {/* Cabecera y pie los pone cada grupo: (tienda) los lleva, (acceso) no. */}
        {children}
        <BannerPrivacidad />
        <AvisoAlCargar />
        <RegistroApp />
        {tema?.nieve && <Nieve tipo={tema.tema === "ano_nuevo" ? "confeti" : "nieve"} />}
        {tema && <Duende personaje={tema.tema === "ano_nuevo" ? "reloj" : "duende"} />}
      </body>
    </html>
  );
}
