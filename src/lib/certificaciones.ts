/** HU-34 · Certificaciones del instructor: una por línea, sin vacías ni repetidas. */
export const listaCertificaciones = (texto: string | null | undefined) =>
  [...new Set((texto ?? "").split(/\r?\n/).map((l) => l.replace(/^[-•*·\s]+/, "").trim()).filter(Boolean))];
