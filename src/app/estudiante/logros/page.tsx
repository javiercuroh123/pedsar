import type { Metadata } from "next";
import { AwardIcon, EyeIcon, EyeOffIcon, MedalIcon, SparklesIcon, TrophyIcon } from "lucide-react";
import { BotonAccion } from "@/components/boton-accion";
import { EncabezadoPagina, EstadoVacio, PanelTabla, PestanasEnlace, TarjetaKpi, tabla } from "@/components/comunes";
import { cambiarVisibilidadRanking } from "@/features/logros/acciones";
import { insigniasDe, misPuntos, rankingSemanal, rankingVisible } from "@/features/logros/consultas";
import { GrillaInsignias } from "@/features/logros/insignia";
import { INSIGNIAS, nombreSemana, PUNTOS } from "@/features/logros/insignias";
import { requireRol } from "@/lib/auth";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Mis logros" };

// HU-35 · Puntos e insignias · HU-36 · Ranking semanal (global y por curso)
export default async function LogrosPage({ searchParams }: PageProps<"/estudiante/logros">) {
  const usuario = await requireRol("estudiante");
  const { curso } = await searchParams;
  const [cursos, insignias, visible] = await Promise.all([misPuntos(), insigniasDe(usuario.id), rankingVisible(usuario.id)]);
  // Solo se consulta el ranking de un curso en el que está inscrito.
  const cursoActivo = cursos.find((c) => c.cursoId === curso)?.cursoId;
  const [global, ranking] = await Promise.all([
    rankingSemanal(undefined, 20),
    cursoActivo ? rankingSemanal(cursoActivo, 20) : null,
  ]);
  const vista = ranking ?? global;
  const total = cursos.reduce((n, c) => n + c.puntos, 0);
  const propioGlobal = global.filas.find((f) => f.propio);

  return (
    <div className="space-y-6">
      <EncabezadoPagina eyebrow="Aprendizaje" titulo="Mis logros" descripcion="Gana puntos e insignias al avanzar en tus cursos y compárate con tus compañeros en el ranking semanal." />

      <div className="grid gap-4 sm:grid-cols-3">
        <TarjetaKpi etiqueta="Puntos" valor={total} icono={SparklesIcon} tono="indigo" detalle={`En ${cursos.length} curso(s)`} />
        <TarjetaKpi etiqueta="Insignias" valor={`${insignias.size} de ${INSIGNIAS.length}`} icono={AwardIcon} tono="ambar" detalle="Mira abajo cómo ganar las que faltan" />
        <TarjetaKpi
          etiqueta="Puesto en el ranking"
          valor={propioGlobal ? `#${propioGlobal.posicion}` : "—"}
          icono={TrophyIcon}
          tono="turquesa"
          detalle={!visible ? "Te ocultaste del ranking" : propioGlobal ? `Con ${propioGlobal.puntos} puntos al ${nombreSemana(global.semana!)}` : "Aparecerás cuando sumes puntos (se actualiza cada lunes)"}
        />
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">Insignias</h2>
        <GrillaInsignias obtenidas={insignias} />
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Ranking de estudiantes</h2>
            <p className="text-sm text-muted-foreground">
              {vista.semana ? `Actualizado el lunes ${nombreSemana(vista.semana)}.` : "Se actualiza cada lunes."} Solo se muestra el nombre y la inicial del apellido.
            </p>
          </div>
          <BotonAccion accion={cambiarVisibilidadRanking} campos={{ visible: String(!visible) }} variant="outline" size="sm">
            {visible ? <EyeOffIcon /> : <EyeIcon />} {visible ? "Ocultarme del ranking" : "Volver a aparecer"}
          </BotonAccion>
        </div>
        {cursos.length > 0 && (
          <PestanasEnlace
            activa={cursoActivo ?? "global"}
            items={[
              { valor: "global", etiqueta: "Todos los estudiantes", href: "/estudiante/logros" },
              ...cursos.map((c) => ({ valor: c.cursoId, etiqueta: c.curso, href: `/estudiante/logros?curso=${c.cursoId}` })),
            ]}
          />
        )}
        {vista.filas.length ? (
          <PanelTabla>
            <table className={tabla.table}>
              <thead className={tabla.thead}>
                <tr>
                  <th className={cn(tabla.th, "w-16")}>Puesto</th>
                  <th className={tabla.th}>Estudiante</th>
                  <th className={cn(tabla.th, "text-right")}>Insignias</th>
                  <th className={cn(tabla.th, "text-right")}>Puntos</th>
                </tr>
              </thead>
              <tbody>
                {vista.filas.map((f, i) => (
                  <tr key={`${f.posicion}-${f.nombre}-${i}`} className={cn(tabla.tr, f.propio && "bg-brand-50/70 font-semibold dark:bg-brand-500/10")}>
                    <td className={cn(tabla.td, "font-mono")}>
                      {f.posicion <= 3 ? <MedalIcon className={cn("inline size-4", ["text-amber-500", "text-zinc-400", "text-orange-700"][f.posicion - 1])} aria-hidden /> : null} {f.posicion}
                    </td>
                    <td className={tabla.td}>
                      {f.nombre}
                      {f.propio && <span className="ml-2 text-xs font-normal text-muted-foreground">(tú)</span>}
                    </td>
                    <td className={cn(tabla.td, "text-right font-mono")}>{f.insignias}</td>
                    <td className={cn(tabla.td, "text-right font-mono")}>{f.puntos}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </PanelTabla>
        ) : (
          <EstadoVacio icono={TrophyIcon} titulo="Aún no hay ranking" descripcion="El ranking se arma cada lunes con los estudiantes que ya sumaron puntos." />
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <PanelTabla titulo="Mis puntos por curso">
          {cursos.length ? (
            <table className={tabla.table}>
              <thead className={tabla.thead}>
                <tr>
                  <th className={tabla.th}>Curso</th>
                  <th className={cn(tabla.th, "text-right")}>Lecciones</th>
                  <th className={cn(tabla.th, "text-right")}>Evaluaciones</th>
                  <th className={cn(tabla.th, "text-right")}>Asistencias</th>
                  <th className={cn(tabla.th, "text-right")}>Puntos</th>
                </tr>
              </thead>
              <tbody>
                {cursos.map((c) => (
                  <tr key={c.cursoId} className={tabla.tr}>
                    <td className={tabla.td}>
                      {c.curso}
                      {c.certificado && <AwardIcon className="ml-1.5 inline size-4 text-amber-500" aria-label="Curso culminado" />}
                    </td>
                    <td className={cn(tabla.td, "text-right font-mono")}>{c.lecciones}</td>
                    <td className={cn(tabla.td, "text-right font-mono")}>
                      {c.aprobadas}/{c.rendidas}
                    </td>
                    <td className={cn(tabla.td, "text-right font-mono")}>{c.asistencias}</td>
                    <td className={cn(tabla.td, "text-right font-mono font-semibold")}>{c.puntos}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">Inscríbete en un curso para empezar a sumar puntos.</p>
          )}
        </PanelTabla>
        <section className="h-fit rounded-2xl border bg-card p-5 shadow-xs">
          <h2 className="text-sm font-semibold">Cómo se ganan los puntos</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {PUNTOS.map((p) => (
              <li key={p.logro} className="flex items-baseline justify-between gap-3">
                <span className="text-muted-foreground">{p.logro}</span>
                <span className="font-mono font-semibold">+{p.puntos}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">«Evaluaciones» muestra las aprobadas sobre las rendidas; cuenta la mejor nota de cada una.</p>
        </section>
      </div>
    </div>
  );
}
