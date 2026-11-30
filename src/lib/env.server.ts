import "server-only";
import { z } from "zod";

/** Variables secretas: solo se pueden importar desde código de servidor. */
const serverEnvSchema = z.object({
  // Opcional al arrancar para que la app no se caiga; createAdminClient() exige que exista.
  SUPABASE_SECRET_KEY: z.string().optional(),
  // Pago por Yape / Plin validado por el administrador.
  PAGO_MANUAL_HABILITADO: z.stringbool().default(false),
  RESEND_API_KEY: z.string().optional(),
  // HU-21 · HU-39 · Clave que pg_cron envía a /api/cron/recordatorios (Bearer). Sin ella la ruta no envía nada.
  CRON_SECRET: z.string().optional(),
  EMAIL_FROM: z.string().default("PEDSAR <no-reply@pedsar.pe>"),
  // HU-60 · Clave privada VAPID (par de NEXT_PUBLIC_VAPID_PUBLIC_KEY) y contacto del remitente.
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().default("mailto:informes@pedsar.pe"),
});

export const serverEnv = serverEnvSchema.parse(process.env);
