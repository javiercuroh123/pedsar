/** Tipos de dominio compartidos (reflejan los enums de la base de datos). */

export const ROLES = ["administrador", "instructor", "estudiante"] as const;
export type Rol = (typeof ROLES)[number];

export type EstadoCurso = "BORRADOR" | "PUBLICADO" | "DESPUBLICADO";
export type Modalidad = "PRESENCIAL" | "VIRTUAL" | "SEMIPRESENCIAL";
/** HU-16 · Tipo de una sesión: en vivo o grabada (todos los cursos son virtuales). */
export type TipoSesion = "VIRTUAL" | "ASINCRONA";
export type Nivel = "BASICO" | "INTERMEDIO" | "AVANZADO";
export type TipoContenido = "PDF" | "VIDEO" | "ENLACE";
export type EstadoInscripcion = "PENDIENTE" | "CONFIRMADA" | "CANCELADA";
export type MetodoPago = "YAPE" | "PLIN";
export type EstadoPago = "PENDIENTE" | "APROBADO" | "RECHAZADO" | "REEMBOLSADO" | "VENCIDO";
export type EstadoAsistencia = "PRESENTE" | "AUSENTE" | "TARDANZA" | "JUSTIFICADA";

export interface Perfil {
  id: string;
  nombres: string;
  apellidos: string;
  correo: string;
  rol: Rol;
  especialidad: string | null;
  avatar_url: string | null;
  estado: boolean;
  /** HU-44: entró con Google y aún no acepta la política de privacidad. */
  pendienteTerminos?: boolean;
}
