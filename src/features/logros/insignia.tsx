import { BookOpenCheckIcon, CalendarCheckIcon, GraduationCapIcon, LockIcon, TargetIcon, TrophyIcon, type LucideIcon } from "lucide-react";
import { IconoTono } from "@/components/comunes";
import { formatearFecha } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { INSIGNIAS, type CodigoInsignia } from "./insignias";

const ICONOS: Record<CodigoInsignia, LucideIcon> = {
  PRIMERA_LECCION: BookOpenCheckIcon,
  EVALUACION_PERFECTA: TargetIcon,
  PRIMER_CURSO: GraduationCapIcon,
  ASISTENCIA_PERFECTA: CalendarCheckIcon,
  CINCO_CURSOS: TrophyIcon,
};

/** HU-35 · Insignias ganadas (a color, con fecha) y por ganar (en gris, con su requisito). */
export function GrillaInsignias({ obtenidas, soloGanadas = false }: { obtenidas: Map<CodigoInsignia, string>; soloGanadas?: boolean }) {
  const lista = soloGanadas ? INSIGNIAS.filter((i) => obtenidas.has(i.codigo)) : INSIGNIAS;
  return (
    <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3">
      {lista.map((i) => {
        const fecha = obtenidas.get(i.codigo);
        return (
          <li key={i.codigo} className={cn("flex items-start gap-3 rounded-xl border bg-card p-4", !fecha && "opacity-60")}>
            {fecha ? (
              <IconoTono icono={ICONOS[i.codigo]} tono={i.color} />
            ) : (
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                <LockIcon className="size-4.5" />
              </span>
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold">{i.nombre}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{fecha ? `Ganada el ${formatearFecha(fecha)}` : i.requisito}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
