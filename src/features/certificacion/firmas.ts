import "server-only";
import { nombreCompleto } from "@/lib/formato";
import { createAdminClient } from "@/lib/supabase/admin";
import { uno } from "@/features/academico/consultas";
import { tipoImagen } from "./imagen";

/**
 * HU-11 · Imágenes de firma de los certificados.
 *
 * Se guardan en el bucket privado «certificados» (sin políticas: solo el servidor
 * lee y escribe con la clave secreta). La de la Gerencia General la sube el
 * administrador; la de cada instructor o administrador, esa misma persona.
 */
export const BUCKET_FIRMAS = "certificados";
export const FIRMA_MAX_BYTES = 500 * 1024;

export type DestinoFirma = "gerencia" | { usuarioId: string };

export const rutaFirma = (destino: DestinoFirma) =>
  destino === "gerencia" ? "firmas/gerencia" : `firmas/personal/${destino.usuarioId}`;

/** La imagen como data URL, para mostrarla en una página sin exponer el bucket privado. */
export function aDataUrl(bytes: Uint8Array | null): string | null {
  const tipo = bytes && tipoImagen(bytes);
  if (!bytes || !tipo) return null;
  return `data:image/${tipo === "png" ? "png" : "jpeg"};base64,${Buffer.from(bytes).toString("base64")}`;
}

/** Descarga una firma; null si no existe o no se pudo leer. */
export async function leerFirma(destino: DestinoFirma): Promise<Uint8Array | null> {
  try {
    const { data, error } = await createAdminClient().storage.from(BUCKET_FIRMAS).download(rutaFirma(destino));
    if (error || !data) return null;
    const bytes = new Uint8Array(await data.arrayBuffer());
    return tipoImagen(bytes) ? bytes : null;
  } catch {
    return null;
  }
}

export interface FirmasCertificado {
  gerencia: Uint8Array | null;
  instructor: Uint8Array | null;
}

/**
 * Firmas de un certificado ya autorizado (quien llama ya lo leyó con su sesión o
 * por la verificación pública). La del instructor se usa solo si el instructor
 * actual del curso es la persona cuyo nombre quedó congelado al emitirlo.
 */
export async function firmasDelCertificado(codigo: string): Promise<FirmasCertificado> {
  const db = createAdminClient();
  const { data } = await db
    .from("certificados")
    .select("instructor_nombre, inscripcion:inscripciones(curso:cursos(instructor:perfiles(id, nombres, apellidos)))")
    .eq("codigo_unico", codigo)
    .maybeSingle();
  const instructor = uno<{ id: string; nombres: string; apellidos: string }>(
    uno<{ instructor: unknown }>(uno<{ curso: unknown }>(data?.inscripcion)?.curso)?.instructor,
  );
  const mismoInstructor = Boolean(instructor && data?.instructor_nombre && nombreCompleto(instructor) === data.instructor_nombre);
  const [gerencia, firmaInstructor] = await Promise.all([
    leerFirma("gerencia"),
    mismoInstructor ? leerFirma({ usuarioId: instructor!.id }) : Promise.resolve(null),
  ]);
  return { gerencia, instructor: firmaInstructor };
}
