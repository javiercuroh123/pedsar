import { z } from "zod";
import { errorCelular, normalizarCelular } from "@/lib/telefono";

export const loginSchema = z.object({
  correo: z.email("Correo no válido"),
  contrasena: z.string().min(1, "Ingresa tu contraseña"),
});

export const registroSchema = z
  .object({
    nombres: z.string().trim().min(2, "Ingresa tus nombres"),
    apellidos: z.string().trim().min(2, "Ingresa tus apellidos"),
    correo: z.email("Correo no válido"),
    contrasena: z
      .string()
      .min(8, "Mínimo 8 caracteres")
      .regex(/[A-Z]/, "Incluye una mayúscula")
      .regex(/[0-9]/, "Incluye un número"),
    confirmar: z.string(),
    aceptaPrivacidad: z.literal("on", { error: "Debes aceptar la política de privacidad (Ley N° 29733)" }),
  })
  .refine((d) => d.contrasena === d.confirmar, { path: ["confirmar"], message: "Las contraseñas no coinciden" });

/** HU-45: aceptación pendiente de quien se registró con Google desde el login. */
export const terminosSchema = z.object({ aceptaPrivacidad: registroSchema.shape.aceptaPrivacidad });

export const recuperarSchema = z.object({ correo: z.email("Correo no válido") });

/**
 * HU-44 · Correo pendiente de verificar. Se guarda en una cookie solo-servidor
 * (no en la URL) para que /verificar-correo lo muestre ya escrito.
 */
export const COOKIE_VERIFICAR = "pedsar-verificar";

/** HU-44 · Código de 6 dígitos que llega al correo tras el registro. */
export const verificarCodigoSchema = z.object({
  correo: z.email("Correo no válido"),
  codigo: z
    .string()
    .transform((v) => v.replace(/\s/g, ""))
    .pipe(z.string().regex(/^\d{6}$/, "El código tiene 6 dígitos")),
});

export const nuevaContrasenaSchema = z
  .object({ contrasena: registroSchema.shape.contrasena, confirmar: z.string() })
  .refine((d) => d.contrasena === d.confirmar, { path: ["confirmar"], message: "Las contraseñas no coinciden" });

/** Celular peruano opcional: llega formateado ("987 654 321" o "+51 …") y se guarda solo con dígitos. */
export const celularOpcional = z
  .string()
  .optional()
  .refine((v) => errorCelular(v) === null, "El celular debe tener 9 dígitos y empezar con 9")
  .transform((v) => normalizarCelular(v ?? ""));

/** Estado que devuelven las Server Actions de formularios (para useActionState). */
export interface EstadoFormulario {
  ok?: boolean;
  mensaje?: string;
  errores?: Record<string, string[] | undefined>;
}
