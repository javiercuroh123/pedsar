"use server";

import { z } from "zod";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { VERSION_POLITICA_PRIVACIDAD } from "@/config/empresa";
import { INICIO_POR_ROL } from "@/config/navegacion";
import { publicEnv } from "@/lib/env";
import { registrarActividad } from "@/lib/auditoria";
import { getUsuarioActual } from "@/lib/auth";
import { COOKIE_RECORDAR } from "@/lib/supabase/recordar";
import { createClient } from "@/lib/supabase/server";
import type { Rol } from "@/types/dominio";
import {
  loginSchema,
  nuevaContrasenaSchema,
  recuperarSchema,
  registroSchema,
  terminosSchema,
  verificarCodigoSchema,
  COOKIE_VERIFICAR,
  type EstadoFormulario,
} from "./esquemas";

/** HU-44 · Guarda (o borra, con null) el correo pendiente de verificar. */
async function recordarCorreoPorVerificar(correo: string | null) {
  (await cookies()).set(COOKIE_VERIFICAR, correo ?? "", {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: correo ? 60 * 60 * 24 : 0,
  });
}

const errores = (e: z.ZodError) => z.flattenError(e).fieldErrors as EstadoFormulario["errores"];

/** Solo se permiten redirecciones internas después del login. */
const destinoSeguro = (next: FormDataEntryValue | null) =>
  typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : null;

/**
 * HU-02 · Guarda la marca de «no recordar sesión» como cookie de navegador, o la
 * borra. Los clientes de Supabase la leen para quitar la caducidad a la sesión.
 */
async function marcarRecordar(recordar: boolean) {
  (await cookies()).set(COOKIE_RECORDAR, recordar ? "" : "0", {
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    ...(recordar && { maxAge: 0 }),
  });
}

// HU-02 · Inicio de sesión
export async function iniciarSesion(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const datos = loginSchema.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { errores: errores(datos.error) };

  // Sin «Recordar sesión», la sesión dura hasta que se cierre el navegador.
  const recordar = formData.get("recordar") === "on";
  await marcarRecordar(recordar);
  const supabase = await createClient({ recordar });
  const { data, error } = await supabase.auth.signInWithPassword({
    email: datos.data.correo,
    password: datos.data.contrasena,
  });
  // Supabase solo responde email_not_confirmed si la contraseña es correcta: no revela qué correos existen.
  // HU-44 · Lo lleva a escribir el código (o pedir otro) con el correo ya escrito.
  if (error?.code === "email_not_confirmed") {
    await recordarCorreoPorVerificar(datos.data.correo);
    redirect("/verificar-correo?pendiente=1");
  }
  if (error) return { mensaje: "Correo o contraseña incorrectos" };

  const { data: perfil } = await supabase.from("perfiles").select("rol").eq("id", data.user.id).single();
  await registrarActividad(data.user.id, "INICIO_SESION");

  redirect(destinoSeguro(formData.get("next")) ?? INICIO_POR_ROL[(perfil?.rol as Rol) ?? "estudiante"]);
}

// HU-45 · Login y registro con Google. Con `acepta=on` (registro con la casilla
// marcada) se envía la versión vigente de la política para guardarla al volver.
export async function iniciarConGoogle(formData: FormData) {
  const retorno = new URL("/auth/google", publicEnv.NEXT_PUBLIC_SITE_URL);
  const next = destinoSeguro(formData.get("next"));
  if (next) retorno.searchParams.set("next", next);
  if (formData.get("acepta") === "on") retorno.searchParams.set("acepta", VERSION_POLITICA_PRIVACIDAD);

  await marcarRecordar(true); // el botón de Google no tiene la casilla: se recuerda
  const supabase = await createClient({ recordar: true });
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: retorno.toString(), queryParams: { prompt: "select_account" } },
  });
  if (error || !data.url) redirect("/login?error=google");
  redirect(data.url);
}

// HU-45 + HU-47 · Quien entra con Google sin haber aceptado la política la acepta aquí.
export async function aceptarTerminos(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const usuario = await getUsuarioActual();
  if (!usuario) redirect("/login");
  const datos = terminosSchema.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { errores: errores(datos.error) };

  const supabase = await createClient();
  const { error } = await supabase
    .from("perfiles")
    .update({ privacidad_version: VERSION_POLITICA_PRIVACIDAD, privacidad_aceptada_en: new Date().toISOString() })
    .eq("id", usuario.id);
  if (error) return { mensaje: "No se pudo guardar tu aceptación. Inténtalo de nuevo." };

  await registrarActividad(usuario.id, "INICIO_SESION", { proveedor: "google" });
  redirect(destinoSeguro(formData.get("next")) ?? INICIO_POR_ROL[usuario.rol]);
}

// HU-01 · Registro de usuarios (+ HU-44 verificación por correo con código de 6 dígitos)
export async function registrarse(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const datos = registroSchema.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { errores: errores(datos.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: datos.data.correo,
    password: datos.data.contrasena,
    options: {
      data: {
        nombres: datos.data.nombres,
        apellidos: datos.data.apellidos,
        privacidad_version: VERSION_POLITICA_PRIVACIDAD,
        privacidad_aceptada_en: new Date().toISOString(),
      },
      emailRedirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/confirm`,
    },
  });
  if (error) return { mensaje: error.message };

  await recordarCorreoPorVerificar(datos.data.correo);
  redirect("/verificar-correo");
}

/** Errores de Supabase Auth por límite de envíos o de intentos. */
const esLimite = (error: { code?: string; status?: number }) =>
  error.status === 429 || /rate_limit/.test(error.code ?? "");

// HU-44 · Activa la cuenta con el código de 6 dígitos del correo y abre la sesión.
export async function verificarCodigo(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const datos = verificarCodigoSchema.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { errores: errores(datos.error) };

  await marcarRecordar(true);
  const supabase = await createClient({ recordar: true });
  const { data, error } = await supabase.auth.verifyOtp({ email: datos.data.correo, token: datos.data.codigo, type: "email" });
  if (error && esLimite(error)) return { mensaje: "Demasiados intentos. Espera un momento antes de volver a probar." };
  if (error || !data.user) return { mensaje: "El código no es válido o ya venció. Revísalo o pide uno nuevo." };

  await recordarCorreoPorVerificar(null);
  const { data: perfil } = await supabase.from("perfiles").select("rol").eq("id", data.user.id).single();
  // Abre la sesión: se audita como inicio (el trigger aplica el límite de sesiones).
  await registrarActividad(data.user.id, "INICIO_SESION", { verificacion: "codigo" });
  redirect(INICIO_POR_ROL[(perfil?.rol as Rol) ?? "estudiante"]);
}

// HU-44 · Reenvía el correo de verificación (con un código nuevo).
export async function reenviarCodigo(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const datos = recuperarSchema.safeParse({ correo: formData.get("correo") });
  if (!datos.success) return { errores: errores(datos.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: datos.data.correo,
    options: { emailRedirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/confirm` },
  });
  if (error && esLimite(error)) return { mensaje: "Ya te enviamos un código hace poco. Espera un minuto antes de pedir otro." };

  await recordarCorreoPorVerificar(datos.data.correo);
  // Mismo mensaje exista o no la cuenta (no revelar correos registrados).
  return { ok: true, mensaje: "Si la cuenta está pendiente de verificación, te enviamos un código nuevo." };
}

// HU-13 · Restablecimiento de contraseña
export async function solicitarRecuperacion(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const datos = recuperarSchema.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { errores: errores(datos.error) };

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(datos.data.correo, {
    redirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/cuenta/nueva-contrasena`,
  });
  // Mismo mensaje exista o no la cuenta (no revelar correos registrados).
  return { ok: true, mensaje: "Si el correo está registrado, recibirás un enlace para restablecer tu contraseña." };
}

export async function actualizarContrasena(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const datos = nuevaContrasenaSchema.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { errores: errores(datos.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: datos.data.contrasena });
  if (error) return { mensaje: error.message };
  return { ok: true, mensaje: "Contraseña actualizada." };
}

// HU-14 · Cierre de sesión
export async function cerrarSesion() {
  const usuario = await getUsuarioActual();
  if (usuario) await registrarActividad(usuario.id, "CIERRE_SESION");
  const supabase = await createClient();
  await supabase.auth.signOut();
  await marcarRecordar(true);
  redirect("/login");
}
