import { db } from "@/db";
import { configuracionTienda } from "@/db/schema";
import { IconoFacebook, IconoInstagram, IconoTikTok, IconoWhatsApp } from "@/componentes/Iconos";

function linkWhatsApp(numero: string | null) {
  const digitos = (numero || "").replace(/\D/g, "");
  if (digitos.length === 9) return `https://wa.me/51${digitos}`;
  if (digitos.length >= 11) return `https://wa.me/${digitos}`;
  return null;
}

// Redes de la tienda, desde Configuración (si un dato está vacío, ese ícono no sale).
// conWhatsApp={false}: sin WhatsApp (en la tienda va en el botón flotante de la esquina).
export async function Redes({ className = "mt-6", conWhatsApp = true }: { className?: string; conWhatsApp?: boolean } = {}) {
  const [c] = await db
    .select({
      whatsapp: configuracionTienda.whatsapp,
      facebook: configuracionTienda.facebookUrl,
      instagram: configuracionTienda.instagramUrl,
      tiktok: configuracionTienda.tiktokUrl,
    })
    .from(configuracionTienda)
    .limit(1);
  if (!c) return null;
  const clase = "text-plum-soft transition hover:text-berry";
  const enlaces = [
    [c.facebook, "Facebook", IconoFacebook],
    [c.instagram, "Instagram", IconoInstagram],
    [c.tiktok, "TikTok", IconoTikTok],
    [conWhatsApp ? linkWhatsApp(c.whatsapp) : null, "WhatsApp", IconoWhatsApp],
  ] as const;
  const conEnlace = enlaces.filter(([href]) => href?.trim());
  if (conEnlace.length === 0) return null;
  return (
    <div className={`${className} flex items-center gap-4`}>
      {conEnlace.map(([href, nombre, Icono]) => (
        <a key={nombre} href={href!.trim()} target="_blank" rel="noopener noreferrer" aria-label={nombre} className={clase}>
          <Icono />
        </a>
      ))}
    </div>
  );
}
