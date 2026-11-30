import { type NextRequest, NextResponse } from "next/server";
import { excelCertificados, leerFiltros, listarCertificados, MAX_CERTIFICADOS_ZIP, zipCertificados } from "@/features/certificacion/exportacion";
import { registrarActividad } from "@/lib/auditoria";
import { getUsuarioActual } from "@/lib/auth";
import { TIPO_XLSX } from "@/lib/excel";
import { hoyISO, nombreCompleto } from "@/lib/formato";
import { createClient } from "@/lib/supabase/server";

// Generar muchos PDF toma tiempo: se pide el máximo que permite el plan.
export const maxDuration = 60;

/**
 * HU-58 · Exportación masiva de certificados (solo administrador):
 * GET /admin/certificados/exportar?formato=zip|xlsx&desde=&hasta=&curso=&instructor=
 */
export async function GET(request: NextRequest) {
  const usuario = await getUsuarioActual();
  if (!usuario || usuario.rol !== "administrador" || !usuario.estado) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const sp = request.nextUrl.searchParams;
  const formato = sp.get("formato") === "zip" ? "zip" : "xlsx";
  const filtros = leerFiltros((k) => sp.get(k));

  const supabase = await createClient();
  const [{ filas, total }, curso, instructor] = await Promise.all([
    listarCertificados(filtros, formato === "zip" ? MAX_CERTIFICADOS_ZIP : 5000),
    filtros.curso ? supabase.from("cursos").select("titulo").eq("id", filtros.curso).maybeSingle() : null,
    filtros.instructor ? supabase.from("perfiles").select("nombres, apellidos").eq("id", filtros.instructor).maybeSingle() : null,
  ]);
  const nombres = { curso: curso?.data?.titulo, instructor: instructor?.data ? nombreCompleto(instructor.data) : undefined };

  if (!filas.length) return NextResponse.json({ error: "No hay certificados con esos filtros" }, { status: 404 });
  if (formato === "zip" && total > MAX_CERTIFICADOS_ZIP) {
    return NextResponse.json(
      { error: `Hay ${total} certificados con esos filtros. El ZIP admite hasta ${MAX_CERTIFICADOS_ZIP}: acota las fechas, el curso o el instructor.` },
      { status: 413 },
    );
  }

  await registrarActividad(usuario.id, "EXPORTAR_CERTIFICADOS", { formato, ...filtros, certificados: filas.length });
  const base = `certificados-pedsar-${hoyISO()}`;
  if (formato === "zip") {
    const zip = await zipCertificados(filas, filtros, nombres);
    return new Response(Buffer.from(zip), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${base}.zip"`,
        "Cache-Control": "private, no-store",
      },
    });
  }
  return new Response(new Uint8Array(await excelCertificados(filas, filtros, nombres)), {
    headers: {
      "Content-Type": TIPO_XLSX,
      "Content-Disposition": `attachment; filename="${base}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
