import { NextResponse } from "next/server";
import { datosPersonalesJson } from "@/features/usuarios/datos-personales";
import { registrarActividad } from "@/lib/auditoria";
import { getUsuarioActual } from "@/lib/auth";

/** HU-42 · Descarga de los datos personales (derecho de acceso, Ley N.º 29733). */
export async function GET() {
  const usuario = await getUsuarioActual();
  if (!usuario) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const cuerpo = await datosPersonalesJson(usuario.id);
  await registrarActividad(usuario.id, "EXPORTAR_DATOS", { formato: "JSON" });
  return new NextResponse(cuerpo, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="mis-datos-pedsar.json"`,
    },
  });
}
