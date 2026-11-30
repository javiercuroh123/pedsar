import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getUsuarioActual } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const cuerpoSchema = z.object({ contenidoId: z.number().int().positive(), segundos: z.number().int().min(1).max(120) });

/**
 * HU-27 · Recibe los segundos vistos que quedan pendientes al ocultar o cerrar la
 * página (navigator.sendBeacon, que no puede llamar a una Server Action). La BD
 * comprueba la inscripción y acepta como mucho 2 minutos por llamada.
 */
export async function POST(request: NextRequest) {
  const usuario = await getUsuarioActual();
  if (!usuario || !usuario.estado || usuario.rol !== "estudiante") return new NextResponse(null, { status: 401 });
  let datos: unknown;
  try {
    datos = JSON.parse(await request.text());
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const d = cuerpoSchema.safeParse(datos);
  if (!d.success) return new NextResponse(null, { status: 400 });
  const supabase = await createClient();
  await supabase.rpc("registrar_visualizacion", { p_contenido: d.data.contenidoId, p_segundos: d.data.segundos });
  return new NextResponse(null, { status: 204 });
}
