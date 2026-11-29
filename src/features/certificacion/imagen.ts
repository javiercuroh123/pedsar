/**
 * Validación de las imágenes de firma (HU-11) antes de guardarlas o incrustarlas.
 *
 * El decodificador PNG de pdf-lib entra en un bucle infinito con un PNG dañado
 * (por ejemplo, sin el bloque IEND) y bloquea el servidor entero. Por eso no
 * basta con mirar la cabecera: se recorren los bloques del PNG verificando su
 * CRC y se limitan las dimensiones (un PNG pequeño puede descomprimirse en
 * cientos de megabytes).
 */
export const MAX_PIXELES_FIRMA = 8_000_000;
const MAX_LADO_FIRMA = 4000;

const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(b: Uint8Array, inicio: number, fin: number) {
  let c = 0xffffffff;
  for (let i = inicio; i < fin; i++) c = TABLA_CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const FIRMA_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** PNG bien formado: IHDR primero, CRC correcto en cada bloque, al menos un IDAT y cierre IEND. */
function pngValido(b: Uint8Array): boolean {
  if (b.length < 8 + 25 + 12 + 12 || FIRMA_PNG.some((x, i) => b[i] !== x)) return false;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let i = 8;
  let hayDatos = false;
  while (i + 12 <= b.length) {
    const largo = v.getUint32(i);
    const fin = i + 12 + largo;
    if (fin > b.length) return false;
    const tipo = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
    if (i === 8) {
      if (tipo !== "IHDR" || largo !== 13) return false;
      const ancho = v.getUint32(i + 8);
      const alto = v.getUint32(i + 12);
      if (!ancho || !alto || ancho > MAX_LADO_FIRMA || alto > MAX_LADO_FIRMA || ancho * alto > MAX_PIXELES_FIRMA) return false;
    }
    if (crc32(b, i + 4, i + 8 + largo) !== v.getUint32(i + 8 + largo)) return false;
    if (tipo === "IDAT") hayDatos = true;
    if (tipo === "IEND") return hayDatos;
    i = fin;
  }
  return false; // terminó sin IEND
}

/** JPG con inicio (FFD8) y fin (FFD9) de imagen. pdf-lib no decodifica sus píxeles. */
function jpgValido(b: Uint8Array): boolean {
  return b.length > 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9;
}

/**
 * Tipo de una imagen de firma válida, por su contenido (no por la extensión ni
 * el MIME que declara el navegador); null si no es un PNG o JPG bien formado.
 */
export function tipoImagen(bytes: Uint8Array): "png" | "jpg" | null {
  if (pngValido(bytes)) return "png";
  if (jpgValido(bytes)) return "jpg";
  return null;
}
