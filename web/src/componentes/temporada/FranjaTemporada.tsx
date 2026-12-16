import type { TemaActivo } from "@/lib/temaTemporada";
import { BotonNieve } from "./BotonNieve";

// Franja de arriba con el mensaje de temporada que escribe el admin en Configuración: roja en
// Navidad; negra con letras doradas en Año Nuevo («Medianoche dorada»).
export function FranjaTemporada({ tema }: { tema: TemaActivo }) {
  const anoNuevo = tema.tema === "ano_nuevo";
  return (
    <div
      className={`franja-temporada relative z-[41] ${
        anoNuevo ? "border-b border-[#e2b84f]/25 bg-[#0b0a0f] text-[#e2b84f]" : "bg-[#b3232f] text-white"
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-3 px-4 py-2 text-center text-xs font-semibold tracking-wide sm:text-[13px]">
        <span className="min-w-0 flex-1 sm:flex-none">{tema.franja}</span>
        {tema.nieve && <BotonNieve tipo={anoNuevo ? "confeti" : "nieve"} />}
      </div>
    </div>
  );
}
