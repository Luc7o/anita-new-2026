import { configTienda, linkWhatsApp } from "@/lib/configTienda";
import { BotonWhatsAppFlotante } from "./BotonWhatsAppFlotante";

// Botón redondo de WhatsApp fijo en la esquina inferior derecha, con el número de
// Configuración. Si no hay número (o no sirve), no sale.
export async function BotonWhatsApp() {
  const href = linkWhatsApp((await configTienda()).whatsapp);
  return href ? <BotonWhatsAppFlotante href={href} /> : null;
}
