import "server-only";
import { z } from "zod";

/** Variables secretas: solo se pueden importar desde código de servidor. */
const serverEnvSchema = z.object({
  // Opcional al arrancar para que la app no se caiga; createAdminClient() exige que exista.
  SUPABASE_SECRET_KEY: z.string().optional(),
  PAYMENT_PROVIDER: z.enum(["culqi", "izipay", "niubiz"]).default("culqi"),
  CULQI_SECRET_KEY: z.string().optional(),
  CULQI_WEBHOOK_SECRET: z.string().optional(),
  // Pago directo por Yape / Plin validado por el administrador (contingencia si la pasarela falla).
  PAGO_MANUAL_HABILITADO: z.stringbool().default(false),
  IZIPAY_MERCHANT_CODE: z.string().optional(),
  IZIPAY_API_KEY: z.string().optional(),
  NIUBIZ_MERCHANT_ID: z.string().optional(),
  NIUBIZ_USER: z.string().optional(),
  NIUBIZ_PASSWORD: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  // HU-21 · HU-40 · Clave que pg_cron envía a /api/cron/recordatorios (Bearer). Sin ella la ruta no envía nada.
  CRON_SECRET: z.string().optional(),
  EMAIL_FROM: z.string().default("PEDSAR <no-reply@pedsar.pe>"),
  // HU-62 · Clave privada VAPID (par de NEXT_PUBLIC_VAPID_PUBLIC_KEY) y contacto del remitente.
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().default("mailto:informes@pedsar.pe"),
});

export const serverEnv = serverEnvSchema.parse(process.env);
