import { NextResponse } from "next/server";
import { COLUMNAS_IMPORTACION, MAX_FILAS_IMPORTACION } from "@/features/academico/banco";
import { getUsuarioActual } from "@/lib/auth";
import { hojaExcel, libroExcel, TIPO_XLSX } from "@/lib/excel";

/** HU-57 · Plantilla de Excel para importar preguntas al banco. */
export async function GET() {
  const usuario = await getUsuarioActual();
  if (!usuario || !usuario.estado || (usuario.rol !== "instructor" && usuario.rol !== "administrador")) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const anchos = [18, 48, 22, 22, 22, 22, 22, 22, 10, 9];
  const libro = await libroExcel([
    hojaExcel({
      nombre: "Preguntas",
      titulo: "Plantilla de preguntas · Banco de preguntas PEDSAR",
      subtitulo: `Una pregunta por fila, desde la fila 5 (reemplaza los 2 ejemplos). Entre 2 y 6 opciones. En «Correcta» escribe la letra (A–F). Puntaje vacío = 4. Hasta ${MAX_FILAS_IMPORTACION} por archivo.`,
      columnas: COLUMNAS_IMPORTACION.map((titulo, i) => ({ titulo, ancho: anchos[i] })),
      filas: [
        ["Excel", "¿Qué función suma un rango de celdas?", "SUMA", "CONTAR", "PROMEDIO", "MAX", "", "", "A", "4"],
        ["Redes", "¿Qué protocolo asigna direcciones IP automáticamente?", "DNS", "DHCP", "FTP", "", "", "", "B", "5"],
      ],
    }),
  ]);
  return new Response(new Uint8Array(libro), {
    headers: {
      "Content-Type": TIPO_XLSX,
      "Content-Disposition": 'attachment; filename="plantilla-banco-preguntas.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
