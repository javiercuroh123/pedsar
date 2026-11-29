"use server";

import { revalidatePath } from "next/cache";
import { registrarActividad } from "@/lib/auditoria";
import { requireUsuario } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { EstadoFormulario } from "@/features/usuarios/esquemas";
import { BUCKET_FIRMAS, FIRMA_MAX_BYTES, rutaFirma, type DestinoFirma } from "./firmas";
import { tipoImagen } from "./imagen";

/**
 * HU-11 · Quién puede cambiar cada firma: la de la Gerencia General, solo el
 * administrador; la propia, el instructor o el administrador. Los estudiantes no firman.
 */
async function destinoAutorizado(formData: FormData): Promise<{ destino: DestinoFirma; usuarioId: string } | null> {
  const usuario = await requireUsuario();
  const pedido = formData.get("destino");
  if (pedido === "gerencia") return usuario.rol === "administrador" ? { destino: "gerencia", usuarioId: usuario.id } : null;
  if (pedido === "propia") return usuario.rol === "estudiante" ? null : { destino: { usuarioId: usuario.id }, usuarioId: usuario.id };
  return null;
}

const revalidar = () => {
  revalidatePath("/cuenta/perfil");
  revalidatePath("/admin/certificados");
};

export async function guardarFirma(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const permiso = await destinoAutorizado(formData);
  if (!permiso) return { ok: false, mensaje: "No tienes permiso para cambiar esta firma" };

  const archivo = formData.get("firma");
  if (!(archivo instanceof File) || archivo.size === 0) return { ok: false, mensaje: "Elige la imagen de la firma" };
  if (archivo.size > FIRMA_MAX_BYTES) return { ok: false, mensaje: "La imagen supera 500 KB" };
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  const tipo = tipoImagen(bytes);
  if (!tipo) return { ok: false, mensaje: "La firma debe ser una imagen PNG o JPG válida" };

  const { error } = await createAdminClient()
    .storage.from(BUCKET_FIRMAS)
    .upload(rutaFirma(permiso.destino), bytes, { upsert: true, contentType: tipo === "png" ? "image/png" : "image/jpeg" });
  if (error) return { ok: false, mensaje: "No se pudo guardar la firma" };

  await registrarActividad(permiso.usuarioId, "GUARDAR_FIRMA", { destino: permiso.destino === "gerencia" ? "gerencia" : "propia" });
  revalidar();
  return { ok: true, mensaje: "Firma guardada. Se usará en los certificados." };
}

export async function quitarFirma(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const permiso = await destinoAutorizado(formData);
  if (!permiso) return { ok: false, mensaje: "No tienes permiso para cambiar esta firma" };
  const { error } = await createAdminClient().storage.from(BUCKET_FIRMAS).remove([rutaFirma(permiso.destino)]);
  if (error) return { ok: false, mensaje: "No se pudo quitar la firma" };
  await registrarActividad(permiso.usuarioId, "QUITAR_FIRMA", { destino: permiso.destino === "gerencia" ? "gerencia" : "propia" });
  revalidar();
  return { ok: true, mensaje: "Firma quitada. Los certificados mostrarán solo la línea." };
}
