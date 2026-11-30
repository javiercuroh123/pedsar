import { reservaVencida } from "@/config/matricula";
import type { EstadoCurso, EstadoInscripcion, EstadoPago, MedioPago, MetodoPago, Modalidad, Nivel, Rol, TipoSesion } from "@/types/dominio";

// Todas las fechas se muestran en hora de Perú, aunque el servidor corra en UTC.
const ZONA = "America/Lima";
const soles = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" });
const fecha = new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeZone: ZONA });
const fechaCorta = new Intl.DateTimeFormat("es-PE", { day: "2-digit", month: "short", timeZone: ZONA });
const fechaHora = new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeStyle: "short", timeZone: ZONA });
const diaSemana = new Intl.DateTimeFormat("es-PE", { weekday: "short", timeZone: ZONA });

/** Las columnas `date` (AAAA-MM-DD) se leen a mediodía para no cambiar de día por la zona horaria. */
const aFecha = (valor: string | Date) =>
  typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor) ? new Date(`${valor}T12:00:00-05:00`) : new Date(valor);

export const formatearSoles = (monto: number) => soles.format(monto);
export const formatearFecha = (valor: string | Date) => fecha.format(aFecha(valor));
export const formatearFechaCorta = (valor: string | Date) => fechaCorta.format(aFecha(valor)).replace(".", "");
export const formatearFechaHora = (valor: string | Date) => fechaHora.format(aFecha(valor));
export const formatearDiaSemana = (valor: string | Date) => diaSemana.format(aFecha(valor)).replace(".", "");
export const formatearHora = (hora: string) => hora.slice(0, 5);

/** Fecha de hoy en Perú, en formato AAAA-MM-DD (para comparar con columnas `date`). */
export const hoyISO = () => new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date());

/** Suma minutos a una hora "HH:MM[:SS]" y devuelve "HH:MM". */
export function horaFin(inicio: string, minutos: number) {
  const [h, m] = inicio.split(":").map(Number);
  const total = h * 60 + m + minutos;
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export const iniciales = (nombre: string) =>
  nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("") || "?";

export const nombreCompleto = (p: { nombres?: string | null; apellidos?: string | null } | null | undefined) =>
  [p?.nombres, p?.apellidos].filter(Boolean).join(" ").trim();

export const ETIQUETA_ROL: Record<Rol, string> = {
  administrador: "Administrador",
  instructor: "Instructor",
  estudiante: "Estudiante",
};

export const ETIQUETA_MODALIDAD: Record<Modalidad, string> = {
  PRESENCIAL: "Presencial",
  VIRTUAL: "Virtual",
  SEMIPRESENCIAL: "Semipresencial",
};

/** HU-16 · Tipo de sesión del horario. */
export const ETIQUETA_TIPO_SESION: Record<TipoSesion, string> = {
  VIRTUAL: "Virtual en vivo",
  ASINCRONA: "Asíncrona",
};

export const ETIQUETA_NIVEL: Record<Nivel, string> = {
  BASICO: "Básico",
  INTERMEDIO: "Intermedio",
  AVANZADO: "Avanzado",
};

export const ETIQUETA_METODO: Record<MetodoPago, string> = {
  CULQI: "Pago en línea (Culqi)",
  IZIPAY: "Tarjeta (Izipay)",
  NIUBIZ: "Tarjeta (Niubiz)",
  YAPE: "Yape",
  PLIN: "Plin",
};

export const ETIQUETA_MEDIO: Record<MedioPago, string> = {
  TARJETA: "Tarjeta",
  YAPE: "Yape",
  BILLETERA: "Billetera (Plin u otra)",
  BANCA_MOVIL: "Banca móvil",
  AGENTE: "Agente o bodega",
};

/** «Culqi · Tarjeta» para el pago en línea con su medio; el nombre del método en los demás casos. */
export const etiquetaPago = (metodo: MetodoPago, medio: MedioPago | null | undefined) =>
  metodo === "CULQI" && medio ? `Culqi · ${ETIQUETA_MEDIO[medio]}` : ETIQUETA_METODO[metodo];

/** Situación de un pago directo (Yape / Plin) pendiente, vista por el estudiante. */
export function situacionPagoPendiente(
  pago: { metodo?: MetodoPago; reportado_en: string | null; observacion: string | null },
  inscripcion: { estado: string; vence_en: string | null },
) {
  if (pago.reportado_en) return { texto: "pago en validación", accion: "Ver pago" };
  if (reservaVencida(inscripcion)) return { texto: "tu reserva venció", accion: "Ver detalle" };
  if (pago.metodo === "CULQI") {
    return pago.observacion
      ? { texto: "tu último intento de pago no se aprobó", accion: "Reintentar pago" }
      : { texto: "falta pagar en línea", accion: "Pagar en línea" };
  }
  if (pago.observacion) return { texto: "revisa la observación de tu pago", accion: "Corregir pago" };
  return { texto: "falta registrar tu pago", accion: "Registrar pago" };
}

export const ETIQUETA_ESTADO: Record<EstadoCurso | EstadoInscripcion | EstadoPago | string, string> = {
  PUBLICADO: "Publicado",
  BORRADOR: "Borrador",
  DESPUBLICADO: "Despublicado",
  PENDIENTE: "Pendiente",
  CONFIRMADA: "Confirmada",
  CANCELADA: "Cancelada",
  APROBADO: "Aprobado",
  RECHAZADO: "Rechazado",
  REEMBOLSADO: "Reembolsado",
  VENCIDO: "Vencido",
  SOLICITADO: "Solicitado",
  PROCESADO: "Procesado",
};

const ETIQUETA_ACCION_AUDITORIA: Record<string, string> = {
  INICIO_SESION: "Inicio de sesión",
  CIERRE_SESION: "Cierre de sesión",
  ACTUALIZAR_PERFIL: "Perfil actualizado",
  ACTUALIZAR_NOTIFICACIONES: "Preferencias de notificación actualizadas",
  ACTIVAR_PUSH: "Notificaciones push activadas",
  EXPORTAR_DATOS: "Datos personales exportados",
  EXPORTAR_DATOS_CORREO: "Datos personales enviados por correo",
  CREAR_CURSO: "Curso creado",
  EDITAR_CURSO: "Curso editado",
  PUBLICAR_CURSO: "Curso publicado",
  DESPUBLICAR_CURSO: "Curso despublicado",
  DUPLICAR_CURSO: "Curso duplicado",
  CREAR_CURSO_DESDE_PLANTILLA: "Curso creado desde plantilla",
  ELIMINAR_CURSO: "Curso eliminado",
  PUBLICAR_CURSO_PROGRAMADO: "Curso publicado automáticamente",
  CARGAR_CATALOGO: "Catálogo cargado",
  GUARDAR_CATEGORIA: "Categoría guardada",
  GUARDAR_PLANTILLA: "Plantilla guardada",
  APLICAR_PLANTILLA: "Plantilla aplicada",
  ELIMINAR_PLANTILLA: "Plantilla eliminada",
  CREAR_MODULO: "Módulo creado",
  EDITAR_MODULO: "Módulo editado",
  SUBIR_CONTENIDO: "Contenido subido",
  EDITAR_CONTENIDO: "Contenido editado",
  PROGRAMAR_SESION: "Sesión programada",
  REGISTRAR_ASISTENCIA: "Asistencia registrada",
  CREAR_EVALUACION: "Evaluación creada",
  RENDIR_EVALUACION: "Evaluación rendida",
  CREAR_PREGUNTA_BANCO: "Pregunta creada en el banco",
  EDITAR_PREGUNTA_BANCO: "Pregunta del banco editada",
  ELIMINAR_PREGUNTA_BANCO: "Pregunta del banco eliminada",
  IMPORTAR_PREGUNTAS_BANCO: "Preguntas importadas al banco",
  DESCARGAR_MATERIAL: "Material descargado",
  INSCRIPCION_CREADA: "Inscripción creada",
  REPORTAR_PAGO: "Pago reportado",
  PAGO_APROBADO: "Pago aprobado",
  PAGO_RECHAZADO: "Pago rechazado",
  RECHAZAR_PAGO: "Pago rechazado",
  OBSERVAR_PAGO: "Pago observado",
  PAGO_DUPLICADO: "Pago duplicado detectado",
  PAGO_SIN_CUPO: "Pago recibido sin cupo",
  PAGO_MONTO_DISTINTO: "Monto de pago distinto detectado",
  CAMBIO_A_PAGO_DIRECTO: "Cambio a pago directo",
  SOLICITAR_REEMBOLSO: "Reembolso solicitado",
  APROBAR_REEMBOLSO: "Reembolso aprobado",
  RECHAZAR_REEMBOLSO: "Reembolso rechazado",
  REEMBOLSO_MANUAL: "Reembolso procesado manualmente",
  REEMBOLSO_FALLIDO: "Reembolso fallido",
  VENCER_RESERVA: "Reserva vencida",
  CREAR_CUPON: "Cupón creado",
  EMITIR_CERTIFICADO: "Certificado emitido",
  EMITIR_CERTIFICADO_EXCEPCION: "Certificado emitido por excepción",
  EXPORTAR_CERTIFICADOS: "Certificados exportados",
  GUARDAR_FIRMA: "Firma guardada",
  QUITAR_FIRMA: "Firma eliminada",
  CREAR_ENCUESTA: "Encuesta creada",
  EDITAR_ENCUESTA: "Encuesta editada",
  ACTIVAR_ENCUESTA: "Encuesta activada",
  DESACTIVAR_ENCUESTA: "Encuesta desactivada",
  DUPLICAR_ENCUESTA: "Encuesta duplicada",
  ELIMINAR_ENCUESTA: "Encuesta eliminada",
  RESPONDER_ENCUESTA: "Encuesta respondida",
  EXPORTAR_ENCUESTA: "Encuesta exportada",
  RESENA_GUARDADA: "Reseña guardada",
  OCULTAR_RESENA: "Reseña ocultada",
  MOSTRAR_RESENA: "Reseña mostrada",
  PUBLICAR_TEMA_FORO: "Tema del foro publicado",
  RESPONDER_TEMA_FORO: "Tema del foro respondido",
  MARCAR_TEMA_RESUELTO: "Tema del foro resuelto",
  REABRIR_TEMA_FORO: "Tema del foro reabierto",
  ELIMINAR_TEMA_FORO: "Tema del foro eliminado",
  VISIBILIDAD_RANKING: "Visibilidad del ranking actualizada",
  CAMBIAR_ROL: "Rol de usuario cambiado",
  ASIGNAR_ROL_TEMPORAL: "Rol temporal asignado",
  CANCELAR_ROL_TEMPORAL: "Rol temporal cancelado",
  ACTIVAR_USUARIO: "Usuario activado",
  DESACTIVAR_USUARIO: "Usuario desactivado",
  EDITAR_USUARIO: "Usuario editado",
  INVITAR_USUARIO: "Usuario invitado",
  EXPORTAR_AUDITORIA: "Auditoría exportada",
  EXPORTAR_REPORTE: "Reporte exportado",
  EXPORTAR_REPORTE_CURSO: "Reporte del curso exportado",
};

/** Traduce el código almacenado en auditoría a una descripción legible para las personas. */
export function etiquetaAccionAuditoria(accion: string) {
  const conocida = ETIQUETA_ACCION_AUDITORIA[accion];
  if (conocida) return conocida;
  const legible = accion.trim().replaceAll("_", " ").toLowerCase();
  return legible ? legible[0]!.toUpperCase() + legible.slice(1) : "Acción sin nombre";
}

const ETIQUETA_DETALLE_AUDITORIA: Record<string, string> = {
  agente: "Navegador",
  anterior: "Referencia anterior",
  archivo: "Archivo",
  asistencia: "Asistencia",
  automatico: "Automático",
  canal: "Canal",
  categoria: "Categoría",
  categorias_demo_borradas: "Categorías de ejemplo eliminadas",
  codigo: "Código",
  comprobante: "Comprobante",
  contenido: "Contenido",
  contenidos: "Contenidos",
  copia: "Copia",
  cupon: "Cupón",
  curso: "Curso",
  curso_id: "Curso",
  cursoId: "Curso",
  cursos: "Cursos",
  cursos_demo_borrados: "Cursos de ejemplo eliminados",
  cursos_demo_despublicados: "Cursos de ejemplo despublicados",
  desde: "Desde",
  destino: "Destino",
  encuesta: "Encuesta",
  envio: "Envío",
  esperado: "Monto esperado",
  estado: "Estado",
  estudiantes: "Estudiantes",
  evaluacion: "Evaluación",
  fecha: "Fecha",
  formato: "Formato",
  hasta: "Hasta",
  importadas: "Importadas",
  inscripcion: "Inscripción",
  intento: "Intento",
  medio: "Medio de pago",
  metodo: "Método de pago",
  modulo: "Módulo",
  moduloId: "Módulo",
  monto: "Monto",
  motivo: "Motivo",
  nombre: "Nombre",
  nota_final: "Nota final",
  numero_operacion: "N.º de operación",
  omitidas: "Omitidas",
  original: "Curso original",
  pago: "Pago",
  plantilla: "Plantilla",
  pregunta: "Pregunta",
  preguntas: "Preguntas",
  proveedor: "Proveedor",
  puntaje: "Puntaje",
  razon_social: "Razón social",
  recibido: "Monto recibido",
  reembolso: "Reembolso",
  referencia: "Referencia",
  registros: "Registros",
  requisitos_no_cumplidos: "Requisitos no cumplidos",
  resena: "Reseña",
  rol: "Rol",
  rol_temporal: "Rol temporal",
  ruc: "RUC",
  sesion: "Sesión",
  slug: "Slug",
  tema: "Tema",
  tipo: "Tipo",
  titulo: "Título",
  usuario: "Usuario",
  verificacion: "Verificación",
  visible: "Visible",
};

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

function valorDetalleAuditoria(clave: string, valor: unknown): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  if (typeof valor === "boolean") return valor ? "Sí" : "No";
  if (typeof valor === "number") {
    if (["monto", "esperado", "recibido"].includes(clave)) return formatearSoles(valor / 100);
    return clave === "asistencia" ? `${valor}%` : String(valor);
  }
  if (Array.isArray(valor)) return valor.map((v) => valorDetalleAuditoria(clave, v)).join(", ");
  if (typeof valor === "object") return JSON.stringify(valor);

  const texto = String(valor);
  if (UUID.test(texto)) return `${texto.slice(0, 8)}…${texto.slice(-4)}`;
  if (["desde", "hasta", "fecha"].includes(clave) && /^\d{4}-\d{2}-\d{2}$/.test(texto)) return formatearFecha(texto);
  if (clave === "estado") return ETIQUETA_ESTADO[texto] ?? texto;
  if (clave === "metodo") return ETIQUETA_METODO[texto as MetodoPago] ?? texto;
  if (clave === "medio") return ETIQUETA_MEDIO[texto as MedioPago] ?? texto;
  if (clave === "rol") return ETIQUETA_ROL[texto as Rol] ?? texto;
  if (clave === "destino") return texto === "gerencia" ? "Gerencia" : texto === "propia" ? "Propia" : texto;
  if (clave === "proveedor" && texto === "google") return "Google";
  if (clave === "verificacion" && texto === "codigo") return "Código";
  if (clave === "formato") return texto.toUpperCase();
  if (clave === "comprobante") return texto === "FACTURA" ? "Factura" : texto === "BOLETA" ? "Boleta" : texto;
  if (clave === "tipo") return texto === "VIDEO" ? "Video" : texto === "PDF" ? "PDF" : texto === "ENLACE" ? "Enlace" : texto;
  return texto;
}

/** Convierte los campos técnicos del detalle de auditoría en un resumen legible. */
export function formatearDetalleAuditoria(detalle: Record<string, unknown> | null | undefined) {
  if (!detalle) return "—";
  const partes = Object.entries(detalle).map(([clave, valor]) => {
    const nombre = clave.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ").toLowerCase();
    const etiqueta = ETIQUETA_DETALLE_AUDITORIA[clave] ?? (nombre ? nombre[0]!.toUpperCase() + nombre.slice(1) : "Detalle");
    return `${etiqueta}: ${valorDetalleAuditoria(clave, valor)}`;
  });
  return partes.length ? partes.join(" · ") : "—";
}
