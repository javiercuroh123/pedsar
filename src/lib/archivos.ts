/**
 * HU-50 · Validación de los archivos de contenidos: extensión, tipo MIME y tamaño.
 *
 * La usan el formulario (antes de subir) y la Server Action (al registrar la
 * ruta). Además, el bucket «contenidos» tiene en la base de datos el mismo
 * límite de 50 MB y la misma lista de tipos MIME (migración
 * 20261129150000_limites_archivos), así que Storage rechaza en el servidor lo
 * que no cumpla aunque alguien se salte el formulario.
 */
export const LIMITE_CONTENIDO_MB = 50;

/** Extensión → tipo MIME permitido, por tipo de contenido. */
export const MIME_POR_EXTENSION: Record<"PDF" | "VIDEO", Record<string, string>> = {
  PDF: {
    pdf: "application/pdf",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    zip: "application/zip",
    rar: "application/vnd.rar",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
  },
  VIDEO: { mp4: "video/mp4", webm: "video/webm" },
};

/** Variantes que los navegadores informan para los mismos formatos. */
const SINONIMOS: Record<string, string> = {
  "application/x-zip-compressed": "application/zip",
  "application/x-rar-compressed": "application/vnd.rar",
  "application/x-rar": "application/vnd.rar",
  "image/jpg": "image/jpeg",
};

export const extensionDe = (nombre: string) => (nombre.includes(".") ? nombre.split(".").pop()!.toLowerCase() : "");

/**
 * Tipo MIME con el que se sube el archivo. Si el navegador no lo informa (pasa
 * con .rar en Windows) o informa uno genérico, se toma el de la extensión.
 */
export function mimeDeArchivo(nombre: string, mimeNavegador: string, tipo: "PDF" | "VIDEO"): string | null {
  const porExtension = MIME_POR_EXTENSION[tipo][extensionDe(nombre)];
  if (!porExtension) return null;
  const informado = SINONIMOS[mimeNavegador] ?? mimeNavegador;
  if (!informado || informado === "application/octet-stream") return porExtension;
  return informado === porExtension ? porExtension : null;
}

/** Mensaje de error, o null si el archivo se puede subir como ese tipo de contenido. */
export function validarArchivo(archivo: { name: string; type: string; size: number }, tipo: "PDF" | "VIDEO"): string | null {
  if (!MIME_POR_EXTENSION[tipo][extensionDe(archivo.name)]) {
    return tipo === "VIDEO" ? "El video debe ser MP4 o WebM" : "Formato no permitido: usa PDF, Word, Excel, PowerPoint, imágenes, ZIP o RAR";
  }
  if (!mimeDeArchivo(archivo.name, archivo.type, tipo)) return "El tipo del archivo no coincide con su extensión";
  if (archivo.size === 0) return "El archivo está vacío";
  if (archivo.size > LIMITE_CONTENIDO_MB * 1024 * 1024) return `El archivo supera ${LIMITE_CONTENIDO_MB} MB`;
  return null;
}

/** ¿La ruta guardada en Storage tiene una extensión válida para el tipo de contenido? */
export const rutaValidaPara = (ruta: string, tipo: "PDF" | "VIDEO") => Boolean(MIME_POR_EXTENSION[tipo][extensionDe(ruta)]);
