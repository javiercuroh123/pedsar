import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { AwardIcon, DownloadIcon, FileArchiveIcon, FileSpreadsheetIcon } from "lucide-react";
import { EncabezadoPagina, PanelTabla, Pildora, tabla } from "@/components/comunes";
import { claseControl } from "@/components/dialogo-formulario";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ASISTENCIA_MINIMA, esCertificadoDeAprobacion, evaluarAptitud, formatearNota, NOTA_MINIMA } from "@/config/academico";
import { uno } from "@/features/academico/consultas";
import { EmisionCertificados, type Candidato } from "@/features/administracion/emision-certificados";
import { obtenerResultados } from "@/features/certificacion/consultas";
import { filtrosAParams, leerFiltros, listarCertificados, MAX_CERTIFICADOS_ZIP } from "@/features/certificacion/exportacion";
import { aDataUrl, leerFirma } from "@/features/certificacion/firmas";
import { SeccionFirma } from "@/features/certificacion/seccion-firma";
import { requireRol } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatearFecha, nombreCompleto } from "@/lib/formato";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Certificados" };

type Persona = { nombres: string; apellidos: string; correo: string };

// HU-11 · HU-60 · Emisión de certificados digitales y firmas que llevan · HU-58 exportación masiva
export default async function AdminCertificadosPage({ searchParams }: PageProps<"/admin/certificados">) {
  const usuario = await requireRol("administrador");
  const sp = await searchParams;
  const filtros = leerFiltros((k) => (typeof sp[k] === "string" ? (sp[k] as string) : null));
  const hayFiltros = Object.keys(filtros).length > 0;
  const supabase = await createClient();

  const [{ data: confirmadas }, { filas: emitidos, total }, firmaGerencia, firmaPropia, { data: cursos }, { data: instructores }] = await Promise.all([
    supabase
      .from("inscripciones")
      .select("id, estudiante:perfiles(nombres, apellidos, correo), curso:cursos(titulo), certificados(id)")
      .eq("estado", "CONFIRMADA"),
    listarCertificados(filtros, 50),
    leerFirma("gerencia"),
    leerFirma({ usuarioId: usuario.id }),
    supabase.from("cursos").select("id, titulo").order("titulo"),
    supabase.from("perfiles").select("id, nombres, apellidos").eq("rol", "instructor").order("nombres"),
  ]);
  const params = filtrosAParams(filtros).toString();
  const enlace = (formato: "zip" | "xlsx") => `/admin/certificados/exportar?formato=${formato}${params ? `&${params}` : ""}`;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sinCertificado = ((confirmadas ?? []) as any[]).filter((i) => !uno(i.certificados));
  const resultados = await obtenerResultados(sinCertificado.map((i) => i.id));
  const candidatos: Candidato[] = sinCertificado
    .map((i) => {
      const e = uno<Persona>(i.estudiante);
      const r = resultados.get(i.id);
      return {
        inscripcionId: i.id,
        estudiante: nombreCompleto(e) || e?.correo || "—",
        curso: uno<{ titulo: string }>(i.curso)?.titulo ?? "",
        resultado: r ?? null,
        ...evaluarAptitud(r),
      };
    })
    // Primero los aptos; luego por avance.
    .sort((a, b) => Number(b.apto) - Number(a.apto) || (b.resultado?.progreso ?? 0) - (a.resultado?.progreso ?? 0));

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        eyebrow="Académico"
        titulo="Certificados digitales"
        descripcion={`Se emiten a quienes rinden todas las evaluaciones con nota final ≥ ${NOTA_MINIMA} y asisten al ${ASISTENCIA_MINIMA} % de las sesiones.`}
      />
      <EmisionCertificados candidatos={candidatos} />
      {/* HU-58 · Filtros y exportación masiva (ZIP con los PDF y reporte en Excel). */}
      <section className="rounded-2xl border bg-card p-5 shadow-xs">
        <h2 className="font-semibold">Exportar certificados emitidos</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Filtra por fecha de emisión, curso o instructor y descarga los PDF en un ZIP (hasta {MAX_CERTIFICADOS_ZIP}) o el reporte en Excel.
        </p>
        <Form action="/admin/certificados" className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto] lg:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="f-desde">Desde</Label>
            <Input id="f-desde" name="desde" type="date" defaultValue={filtros.desde} className="h-10" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="f-hasta">Hasta</Label>
            <Input id="f-hasta" name="hasta" type="date" defaultValue={filtros.hasta} className="h-10" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="f-curso">Curso</Label>
            <select id="f-curso" name="curso" defaultValue={filtros.curso ?? ""} className={claseControl}>
              <option value="">Todos los cursos</option>
              {(cursos ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.titulo}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="f-instructor">Instructor</Label>
            <select id="f-instructor" name="instructor" defaultValue={filtros.instructor ?? ""} className={claseControl}>
              <option value="">Todos los instructores</option>
              {(instructores ?? []).map((i) => (
                <option key={i.id} value={i.id}>
                  {nombreCompleto(i)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <Button type="submit" variant="outline" className="h-10">
              Filtrar
            </Button>
            {hayFiltros && (
              <Link href="/admin/certificados" className={buttonVariants({ variant: "ghost", className: "h-10" })}>
                Limpiar
              </Link>
            )}
          </div>
        </Form>
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
          <p className="mr-auto text-sm">
            <span className="font-semibold">{total}</span> certificado(s) {hayFiltros ? "con estos filtros" : "emitidos"}
          </p>
          {total > 0 ? (
            <>
              <a href={enlace("xlsx")} className={buttonVariants({ variant: "outline" })}>
                <FileSpreadsheetIcon /> Reporte Excel
              </a>
              {total <= MAX_CERTIFICADOS_ZIP ? (
                <a href={enlace("zip")} className={buttonVariants()}>
                  <FileArchiveIcon /> Descargar ZIP con los PDF
                </a>
              ) : (
                <span className="text-xs text-muted-foreground">Para el ZIP, acota los filtros a {MAX_CERTIFICADOS_ZIP} certificados o menos.</span>
              )}
            </>
          ) : (
            <span className="text-sm text-muted-foreground">No hay certificados para exportar.</span>
          )}
        </div>
      </section>

      <PanelTabla titulo={hayFiltros ? `Certificados filtrados${total > emitidos.length ? ` (primeros ${emitidos.length} de ${total})` : ""}` : "Emitidos recientemente"}>
        {emitidos.length ? (
          <table className={tabla.table}>
            <thead className={tabla.thead}>
              <tr>
                <th className={tabla.th}>Código</th>
                <th className={tabla.th}>Estudiante</th>
                <th className={tabla.th}>Curso</th>
                <th className={tabla.th}>Nota</th>
                <th className={tabla.th}>Emisión</th>
                <th className={tabla.th} />
              </tr>
            </thead>
            <tbody>
              {emitidos.map((c) => (
                <tr key={c.codigo} className={tabla.tr}>
                  <td className={cn(tabla.td, "font-mono text-xs")}>{c.codigo}</td>
                  <td className={cn(tabla.td, "font-medium")}>
                    {c.estudiante}
                    {c.excepcion && (
                      <span className="mt-1 block" title={c.excepcion}>
                        <Pildora color="ambar">Excepción</Pildora>
                      </span>
                    )}
                  </td>
                  <td className={cn(tabla.td, "text-muted-foreground")}>{c.curso}</td>
                  <td className={cn(tabla.td, "font-mono text-xs")}>
                    {c.notaFinal !== null ? `${formatearNota(c.notaFinal)}/20` : "—"}
                    {!esCertificadoDeAprobacion(c.notaFinal) && <span className="block font-sans text-muted-foreground">Participación</span>}
                  </td>
                  <td className={cn(tabla.td, "whitespace-nowrap text-muted-foreground")}>{formatearFecha(c.fechaEmision)}</td>
                  <td className={cn(tabla.td, "text-right whitespace-nowrap")}>
                    <a href={`/certificados/${c.codigo}/pdf`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                      <DownloadIcon /> PDF
                    </a>
                    <Link href={`/verificar?codigo=${c.codigo}`} target="_blank" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                      Verificar
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="flex flex-col items-center px-5 py-10 text-center text-sm text-muted-foreground">
            <AwardIcon className="size-6" />
            <p className="mt-2">{hayFiltros ? "No hay certificados con estos filtros." : "Aún no se emitieron certificados."}</p>
          </div>
        )}
      </PanelTabla>
      <div className="grid gap-6 xl:grid-cols-2">
        <SeccionFirma
          destino="gerencia"
          titulo="Firma de la Gerencia General"
          descripcion="Aparece a la izquierda de todos los certificados, sobre «Gerencia General»."
          actual={aDataUrl(firmaGerencia)}
        />
        <SeccionFirma
          destino="propia"
          titulo="Mi firma como instructor"
          descripcion="Aparece a la derecha en los certificados de los cursos que dictas."
          actual={aDataUrl(firmaPropia)}
        />
      </div>
    </div>
  );
}
