"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { registrarActividad } from "@/lib/auditoria";
import { requireUsuario } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { celularOpcional, type EstadoFormulario } from "./esquemas";

const perfilSchema = z.object({
  nombres: z.string().trim().min(2, "Ingresa tus nombres").max(80),
  apellidos: z.string().trim().min(2, "Ingresa tus apellidos").max(80),
  telefono: celularOpcional,
  fechaNacimiento: z.union([z.iso.date("Fecha de nacimiento no válida"), z.literal("")]).optional(),
  documento: z
    .string()
    .trim()
    .regex(/^(\d{8}|[A-Z0-9]{9,12})?$/i, "DNI de 8 dígitos o CE válido")
    .optional(),
  especialidad: z.string().trim().max(120).optional(),
  // HU-34 · Presentación pública del instructor en el detalle del curso.
  biografia: z.string().trim().max(600, "La biografía admite hasta 600 caracteres").optional(),
  // HU-34 · Certificaciones públicas del instructor, una por línea.
  certificaciones: z.string().trim().max(600, "Las certificaciones admiten hasta 600 caracteres").optional(),
  avatarUrl: z.union([z.url(), z.literal("")]).optional(),
});

// HU-15 · Edición de perfil
export async function actualizarPerfil(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const usuario = await requireUsuario();
  const d = perfilSchema.safeParse(Object.fromEntries(formData));
  if (!d.success) return { ok: false, mensaje: d.error.issues[0]?.message };
  const supabase = await createClient();
  const { error } = await supabase
    .from("perfiles")
    .update({
      nombres: d.data.nombres,
      apellidos: d.data.apellidos,
      telefono: d.data.telefono || null,
      documento: d.data.documento || null,
      ...(d.data.fechaNacimiento !== undefined && { fecha_nacimiento: d.data.fechaNacimiento || null }),
      ...(usuario.rol !== "estudiante" && { especialidad: d.data.especialidad || null }),
      ...(usuario.rol !== "estudiante" && d.data.biografia !== undefined && { biografia: d.data.biografia || null }),
      ...(usuario.rol !== "estudiante" && d.data.certificaciones !== undefined && { certificaciones: d.data.certificaciones || null }),
      ...(d.data.avatarUrl !== undefined && { avatar_url: d.data.avatarUrl || null }),
    })
    .eq("id", usuario.id);
  if (error) return { ok: false, mensaje: "No se pudo guardar el perfil" };
  await registrarActividad(usuario.id, "ACTUALIZAR_PERFIL");
  revalidatePath("/", "layout");
  return { ok: true, mensaje: "Perfil actualizado" };
}
