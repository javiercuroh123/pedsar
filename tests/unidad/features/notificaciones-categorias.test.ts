import { describe, expect, it } from "vitest";
import { categoriaNotificacion } from "@/features/notificaciones/categorias";

describe("tipos de notificación (HU-49)", () => {
  it.each([
    ["/estudiante/mensajes/curso-1", "Nuevo mensaje de Luis", "mensajes"],
    ["/instructor/mensajes/abc", "Nuevo mensaje", "mensajes"],
    ["/estudiante/cursos/44444444-4444-4444-8444-444444444444?c=3#foro", "Nueva respuesta en el foro", "mensajes"],
    ["/instructor/contenidos?curso=1", "Nueva pregunta en una lección", "mensajes"],
    ["/estudiante/evaluaciones/12", "Nueva evaluación disponible", "evaluaciones"],
    ["/estudiante/certificados", "¡Felicidades! Ya puedes descargar tu certificado", "certificados"],
    ["/estudiante/encuestas/5", "Cuéntanos cómo te fue", "certificados"],
    ["/estudiante/pagos", "Tu solicitud de reembolso fue aprobada.", "pagos"],
    ["/admin/inscripciones?estado=PENDIENTE", "Nuevo pago por validar", "pagos"],
    ["/estudiante/cursos", "¡Tu inscripción fue confirmada!", "pagos"],
    ["/cursos/excel", "Tu reserva venció", "pagos"],
    ["/estudiante", "Nueva sesión programada", "clases"],
    [null, "Recordatorio: tu sesión inicia a las 19:00", "clases"],
    [null, "Aviso general", "otros"],
    ["/nosotros", "Algo distinto", "otros"],
  ])("%s → %s", (enlace, mensaje, esperada) => {
    expect(categoriaNotificacion({ enlace, mensaje })).toBe(esperada);
  });
});
