import type { TemaActivo } from "@/lib/temaTemporada";
import { BotonNieve } from "./BotonNieve";

// Franja roja de arriba con el mensaje de temporada que escribe el admin en Configuración.
export function FranjaTemporada({ tema }: { tema: TemaActivo }) {
  return (
    <div className="franja-navidad relative z-[41] bg-[#b3232f] text-white">
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-3 px-4 py-2 text-center text-xs font-semibold tracking-wide sm:text-[13px]">
        <span className="min-w-0 flex-1 sm:flex-none">{tema.franja}</span>
        {tema.nieve && <BotonNieve />}
      </div>
    </div>
  );
}
