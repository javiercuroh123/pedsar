import { NextResponse, type NextRequest } from "next/server";
import { INICIO_POR_ROL } from "@/config/navegacion";
import { getUsuarioActual } from "@/lib/auth";

/**
 * HU-39 · Punto de entrada de la app instalada (start_url del manifiesto): lleva al
 * panel de cada rol si hay sesión, o al inicio de sesión si no.
 */
export async function GET(request: NextRequest) {
  const usuario = await getUsuarioActual();
  const destino = usuario?.estado ? INICIO_POR_ROL[usuario.rol] : "/login";
  return NextResponse.redirect(new URL(destino, request.nextUrl.origin));
}
