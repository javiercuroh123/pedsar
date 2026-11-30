import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  CirclePlayIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FileTextIcon,
  FolderOpenIcon,
  LinkIcon,
  MessagesSquareIcon,
} from "lucide-react";
import { BarraProgreso, EstadoVacio } from "@/components/comunes";
import { BotonEnviar } from "@/components/boton-enviar";
import { buttonVariants } from "@/components/ui/button";
import { marcarCompletado } from "@/features/academico/acciones-estudiante";
import { listarModulosConContenidos, type ContenidoAula } from "@/features/academico/consultas";
import { ProveedorControlVideo } from "@/features/academico/control-video";
import { GuardarSinConexion } from "@/features/academico/guardar-sin-conexion";
import { NotasVideo } from "@/features/academico/notas-video";
import { srcConApi, srcConInicio } from "@/features/academico/reproductor";
import { ReproductorLeccion } from "@/features/academico/reproductor-leccion";
import { listarTemasCurso } from "@/features/comunidad/consultas-foro";
import { datosResenaPropia } from "@/features/comunidad/consultas-resenas";
import { FormularioResena } from "@/features/comunidad/formulario-resena";
import { SeccionForo } from "@/features/comunidad/seccion-foro";
import { requireRol } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import type { TipoContenido } from "@/types/dominio";

export const metadata: Metadata = { title: "Aula virtual" };

const ICONO: Record<TipoContenido, typeof FileTextIcon> = { VIDEO: CirclePlayIcon, PDF: FileTextIcon, ENLACE: LinkIcon };

/** Convierte enlaces de YouTube, Vimeo o Google Drive a su versión embebible (/embed o /preview). */
function urlEmbebida(url: string) {
  const yt = url.match(
    /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/,
  );
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
  const vimeo = url.match(/(?:player\.)?vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;
  const drive = url.match(/drive\.google\.com\/(?:file\/d\/|open\?(?:.*&)?id=|uc\?(?:.*&)?id=)([\w-]{10,})/);
  if (drive) return `https://drive.google.com/file/d/${drive[1]}/preview`;
  return null;
}

/** Los archivos del bucket privado "contenidos" se sirven con URL firmada (1 h). */
async function resolverUrl(c: ContenidoAula) {
  if (/^https?:\/\//.test(c.url_archivo)) return c.url_archivo;
  const { data } = await createAdminClient().storage.from("contenidos").createSignedUrl(c.url_archivo, 3600);
  return data?.signedUrl ?? null;
}

// HU-08 · Aula virtual · HU-26 · HU-27 · HU-28 · HU-61 notas en el video · HU-38 PDF sin conexión
export default async function AulaPage({ params, searchParams }: PageProps<"/estudiante/cursos/[id]">) {
  const usuario = await requireRol("estudiante");
  const { id } = await params;
  const { c, t } = await searchParams;
  // HU-61 · Al abrir una nota, el video empieza en su minuto (?t=segundos).
  const inicio = typeof t === "string" && /^\d{1,5}$/.test(t) ? Number(t) : 0;
  const supabase = await createClient();

  const { data: inscripcion } = await supabase
    .from("inscripciones")
    .select("id, estado, curso:cursos(id, titulo, descripcion)")
    .eq("curso_id", id)
    .eq("estudiante_id", usuario.id)
    .eq("estado", "CONFIRMADA")
    .maybeSingle();
  if (!inscripcion) notFound();
  const curso = (Array.isArray(inscripcion.curso) ? inscripcion.curso[0] : inscripcion.curso) as { id: string; titulo: string; descripcion: string | null };

  const [modulos, { data: completados }, { resena, certificado }, temasForo] = await Promise.all([
    listarModulosConContenidos(id),
    supabase.from("contenidos_completados").select("contenido_id").eq("inscripcion_id", inscripcion.id),
    datosResenaPropia(inscripcion.id),
    listarTemasCurso(id, usuario.id),
  ]);
  const hechos = new Set((completados ?? []).map((x: { contenido_id: number }) => x.contenido_id));
  const todos = modulos.flatMap((m, mi) => m.contenidos.map((ct, ci) => ({ ...ct, modulo: m.titulo, mi, ci })));
  const total = todos.length;
  const porcentaje = total ? Math.round((hechos.size / total) * 100) : 0;
  // HU-24 · Se califica al completar el curso (la BD lo vuelve a verificar al guardar).
  const puedeResenar = porcentaje >= 100 || certificado || !!resena;

  const indice = Math.max(
    0,
    todos.findIndex((t) => (c ? String(t.id) === c : !hechos.has(t.id))),
  );
  const actual = todos[indice];
  const anterior = todos[indice - 1];
  const siguiente = todos[indice + 1];
  const url = actual ? await resolverUrl(actual) : null;
  const embebida = url ? urlEmbebida(url) : null;
  const esVideo = actual?.tipo === "VIDEO" || Boolean(embebida);
  const conReproductor = Boolean(embebida || (actual?.tipo === "VIDEO" && url));
  // HU-61 · Notas propias de este video (RLS) · HU-27 · Tiempo ya visto de la lección.
  const [{ data: notas }, { data: visto }] = actual && conReproductor
    ? await Promise.all([
        supabase.from("notas_video").select("id, segundo, texto").eq("contenido_id", actual.id).order("segundo").order("id"),
        supabase.from("visualizaciones").select("segundos").eq("inscripcion_id", inscripcion.id).eq("contenido_id", actual.id).maybeSingle(),
      ])
    : [{ data: null }, { data: null }];
  const minutosVistos = Math.floor((visto?.segundos ?? 0) / 60);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex items-center gap-1.5 text-sm text-muted-foreground" aria-label="Ruta">
          <Link href="/estudiante/cursos" className="hover:text-foreground">
            Mis cursos
          </Link>
          <ChevronRightIcon className="size-3.5" />
          <span className="text-foreground">{curso.titulo}</span>
        </nav>
        {/* HU-19 · Consulta privada al instructor del curso */}
        <Link href={`/estudiante/mensajes/${id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
          <MessagesSquareIcon /> Escribir al instructor
        </Link>
      </div>

      {!actual ? (
        <EstadoVacio icono={FolderOpenIcon} titulo="Aún no hay contenidos publicados" descripcion="Tu instructor irá subiendo los materiales de cada módulo." />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <ProveedorControlVideo>
          <div className="min-w-0">
            <div className="relative aspect-video overflow-hidden rounded-2xl bg-zinc-950 text-white shadow-xl">
              {/* HU-28 · Al terminar el video la lección se completa sola (subidos, YouTube y Vimeo). */}
              {embebida ? (
                <ReproductorLeccion
                  key={actual.id}
                  tipo="incrustado"
                  src={srcConInicio(srcConApi(embebida), inicio)}
                  titulo={actual.titulo}
                  completada={hechos.has(actual.id)}
                  inscripcionId={inscripcion.id}
                  contenidoId={actual.id}
                />
              ) : actual.tipo === "VIDEO" && url ? (
                <ReproductorLeccion
                  key={actual.id}
                  tipo="video"
                  src={url}
                  titulo={actual.titulo}
                  completada={hechos.has(actual.id)}
                  inscripcionId={inscripcion.id}
                  contenidoId={actual.id}
                  inicio={inicio}
                />
              ) : actual.tipo === "PDF" && url ? (
                <iframe src={url} title={actual.titulo} className="absolute inset-0 size-full bg-white" />
              ) : (
                <div className="absolute inset-0 grid place-items-center fondo-marca p-6 text-center">
                  <div className="fondo-puntos absolute inset-0 text-white/10" />
                  <div className="relative">
                    <LinkIcon className="flotar mx-auto size-10 text-brand-300" />
                    <p className="mt-3 text-lg font-semibold">{actual.titulo}</p>
                    {url && (
                      <a href={url} target="_blank" rel="noreferrer" className={buttonVariants({ className: "mt-4 bg-white text-brand-800 hover:bg-brand-50" })}>
                        Abrir recurso <ExternalLinkIcon />
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-sm text-muted-foreground">
                  Módulo {actual.mi + 1} · {actual.modulo}
                </p>
                <h1 className="mt-1 text-xl font-bold tracking-tight">
                  {actual.mi + 1}.{actual.ci + 1} {actual.titulo}
                </h1>
                {conReproductor && minutosVistos > 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">Has visto {minutosVistos} min de este video.</p>
                )}
              </div>
              <div className="flex gap-2">
                {anterior ? (
                  <Link href={`?c=${anterior.id}`} className={buttonVariants({ variant: "outline", size: "icon", className: "size-9" })} aria-label="Lección anterior">
                    <ChevronLeftIcon />
                  </Link>
                ) : null}
                {hechos.has(actual.id) ? (
                  <span className={buttonVariants({ variant: "secondary", className: "h-9 px-4" })}>
                    <CircleCheckIcon className="text-green-600" /> Completada
                  </span>
                ) : (
                  <form action={marcarCompletado}>
                    <input type="hidden" name="inscripcionId" value={inscripcion.id} />
                    <input type="hidden" name="contenidoId" value={actual.id} />
                    <input type="hidden" name="cursoId" value={id} />
                    <BotonEnviar className="h-9 px-4">
                      <CheckIcon /> Marcar como completada
                    </BotonEnviar>
                  </form>
                )}
                {siguiente ? (
                  <Link href={`?c=${siguiente.id}`} className={buttonVariants({ variant: "outline", size: "icon", className: "size-9" })} aria-label="Lección siguiente">
                    <ChevronRightIcon />
                  </Link>
                ) : null}
              </div>
            </div>

            {url && (actual.tipo !== "ENLACE" || esVideo) && (
              <div className="mt-6 flex items-center gap-3 rounded-2xl border bg-card p-4">
                <span className="grid size-10 place-items-center rounded-xl bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-300">
                  {actual.tipo === "PDF" ? <FileTextIcon className="size-5" /> : <CirclePlayIcon className="size-5" />}
                </span>
                <div className="flex-1">
                  <p className="text-sm font-medium">{actual.titulo}</p>
                  <p className="text-xs text-muted-foreground">{actual.tipo === "PDF" ? "Material descargable" : "Video"}</p>
                </div>
                <a
                  href={`/estudiante/contenidos/${actual.id}/descargar`}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonVariants({ variant: "ghost", size: "sm" })}
                >
                  <DownloadIcon /> Descargar
                </a>
                <a href={url} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                  <ExternalLinkIcon /> Abrir
                </a>
              </div>
            )}
            {/* HU-38 · Los PDF se pueden guardar en el dispositivo para leerlos sin conexión. */}
            {url && actual.tipo === "PDF" && (
              <div className="mt-2 flex justify-end">
                <GuardarSinConexion id={actual.id} titulo={actual.titulo} curso={curso.titulo} cursoId={id} inscripcionId={inscripcion.id} />
              </div>
            )}
            {conReproductor && <NotasVideo key={actual.id} contenidoId={actual.id} notasIniciales={notas ?? []} />}
            {curso.descripcion && <p className="mt-6 max-w-3xl text-sm leading-relaxed text-muted-foreground">{curso.descripcion}</p>}
          </div>
          </ProveedorControlVideo>

          <aside className="h-fit overflow-hidden rounded-2xl border bg-card shadow-xs xl:sticky xl:top-24">
            <div className="border-b p-5">
              <p className="text-sm font-semibold">Contenido del curso</p>
              <div className="mt-3 flex items-center gap-3">
                <BarraProgreso valor={porcentaje} tono="turquesa" className="h-1.5" />
                <span className="font-mono text-xs">{porcentaje} %</span>
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {hechos.size} de {total} lecciones completadas
              </p>
            </div>
            <div className="max-h-[60vh] overflow-y-auto">
              {modulos.map((m, mi) => (
                <details key={m.id} className="group border-b last:border-0" open={mi === actual.mi}>
                  <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 hover:bg-muted/50">
                    <span className="flex-1 text-sm font-medium">
                      {mi + 1}. {m.titulo}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {m.contenidos.filter((x) => hechos.has(x.id)).length}/{m.contenidos.length}
                    </span>
                    <ChevronRightIcon className="size-4 text-muted-foreground transition group-open:rotate-90" />
                  </summary>
                  <ul className="pb-2">
                    {m.contenidos.map((ct, ci) => {
                      const Icono = ct.tipo === "ENLACE" && urlEmbebida(ct.url_archivo) ? CirclePlayIcon : ICONO[ct.tipo];
                      const hecho = hechos.has(ct.id);
                      const esActual = ct.id === actual.id;
                      return (
                        <li key={ct.id}>
                          <Link
                            href={`?c=${ct.id}`}
                            aria-current={esActual ? "true" : undefined}
                            className={cn(
                              "flex items-start gap-3 px-5 py-2.5 text-sm",
                              esActual ? "bg-brand-50 dark:bg-brand-500/10" : "hover:bg-muted/50",
                            )}
                          >
                            <span
                              className={cn(
                                "mt-0.5 grid size-4 shrink-0 place-items-center rounded-full",
                                hecho ? "bg-green-600 text-white" : "border border-input",
                              )}
                            >
                              {hecho && <CheckIcon className="size-2.5" />}
                            </span>
                            <span className={cn("flex-1", esActual && "font-semibold text-primary")}>
                              {mi + 1}.{ci + 1} {ct.titulo}
                            </span>
                            <Icono className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </details>
              ))}
            </div>
          </aside>
        </div>
      )}

      {/* HU-22 · Foro del curso y HU-23 · Comentarios y preguntas por lección */}
      <div className="max-w-3xl pt-2">
        <SeccionForo
          cursoId={id}
          contenidoActual={actual ? { id: actual.id, titulo: actual.titulo } : null}
          temas={temasForo}
        />
      </div>

      {/* HU-24 · Fuera del aula de contenidos: un curso sin módulos también se califica con el certificado. */}
      {puedeResenar && (
        <div className="max-w-3xl pt-2">
          <FormularioResena inscripcionId={inscripcion.id} resena={resena} />
        </div>
      )}
    </div>
  );
}
