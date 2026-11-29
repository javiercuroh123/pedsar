import { describe, expect, it, vi } from "vitest";
import { guardarFirma, quitarFirma } from "@/features/certificacion/acciones-firma";
import { aDataUrl, firmasDelCertificado, leerFirma, rutaFirma } from "@/features/certificacion/firmas";
import { tipoImagen } from "@/features/certificacion/imagen";
import { generarPdfCertificado, type DatosPdfCertificado } from "@/features/certificacion/pdf-certificado";
import { conSesion, entorno, formulario, Redireccion, responder, UUID } from "../../apoyo/entorno";

vi.mock("@/lib/auth", () => import("../../apoyo/auth-falso"));

// PNG de 1×1 px válido y un JPG mínimo (inicio FFD8 y fin FFD9; pdf-lib no decodifica sus píxeles).
const PNG = new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64"));
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
const TEXTO = new Uint8Array(Buffer.from("no soy una imagen"));

/** Cantidad de imágenes incrustadas en el PDF (los diccionarios de los streams quedan legibles). */
const imagenes = (pdf: Uint8Array) => (Buffer.from(pdf).toString("latin1").match(/\/Subtype \/Image/g) ?? []).length;

const archivo = (bytes: Uint8Array, nombre = "firma.png") => new File([Buffer.from(bytes)], nombre);
const conArchivo = (destino: string, bytes?: Uint8Array) => {
  const fd = formulario({ destino });
  if (bytes) fd.append("firma", archivo(bytes));
  return fd;
};

describe("imágenes de firma (HU-11)", () => {
  it("reconoce PNG y JPG por sus bytes y arma la data URL", () => {
    expect(tipoImagen(PNG)).toBe("png");
    expect(tipoImagen(JPG)).toBe("jpg");
    expect(tipoImagen(TEXTO)).toBeNull();
    expect(aDataUrl(PNG)).toMatch(/^data:image\/png;base64,iVBOR/);
    expect(aDataUrl(JPG)).toMatch(/^data:image\/jpeg;base64,/);
    expect(aDataUrl(TEXTO)).toBeNull();
    expect(aDataUrl(null)).toBeNull();
    expect(rutaFirma("gerencia")).toBe("firmas/gerencia");
  });

  it("rechaza PNG dañados o enormes, que colgarían el decodificador de pdf-lib", () => {
    // Sin el bloque IEND (como un archivo cortado): pdf-lib entraría en un bucle infinito.
    expect(tipoImagen(PNG.slice(0, PNG.length - 12))).toBeNull();
    // Un byte cambiado en los datos: el CRC ya no coincide.
    const alterado = PNG.slice();
    alterado[40] ^= 0xff;
    expect(tipoImagen(alterado)).toBeNull();
    // Un largo de bloque que se sale del archivo.
    const largo = PNG.slice();
    largo[33] = 0x7f;
    expect(tipoImagen(largo)).toBeNull();
    // Dimensiones absurdas en la cabecera (aunque el CRC sea correcto).
    const enorme = PNG.slice();
    new DataView(enorme.buffer).setUint32(16, 5000);
    const crc = (b: Uint8Array) => {
      let c = 0xffffffff;
      for (const x of b) {
        c ^= x;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      return (c ^ 0xffffffff) >>> 0;
    };
    new DataView(enorme.buffer).setUint32(29, crc(enorme.slice(12, 29)));
    expect(tipoImagen(enorme)).toBeNull();
    // Un JPG cortado (sin el marcador final).
    expect(tipoImagen(JPG.slice(0, 6))).toBeNull();
    expect(rutaFirma({ usuarioId: UUID.instructor })).toBe(`firmas/personal/${UUID.instructor}`);
  });

  it("lee la firma del bucket privado; si falta o no es imagen, null", async () => {
    const bucket = entorno.admin.cliente.storage.from();
    expect(await leerFirma("gerencia")).toBeNull();
    expect(entorno.admin.cliente.storage.from).toHaveBeenCalledWith("certificados");
    bucket.download.mockResolvedValueOnce({ data: new Blob([Buffer.from(PNG)]), error: null });
    expect(await leerFirma("gerencia")).toEqual(PNG);
    bucket.download.mockResolvedValueOnce({ data: new Blob([Buffer.from(TEXTO)]), error: null });
    expect(await leerFirma("gerencia")).toBeNull();
    bucket.download.mockRejectedValueOnce(new Error("red caída"));
    expect(await leerFirma("gerencia")).toBeNull();
  });

  it("usa la firma del instructor solo si es quien figura en el certificado", async () => {
    const certificado = (instructor_nombre: string | null) => ({
      data: { instructor_nombre, inscripcion: { curso: { instructor: { id: UUID.instructor, nombres: "Luis", apellidos: "Ramos" } } } },
    });
    responder({}, { certificados: certificado("Luis Ramos") });
    entorno.admin.cliente.storage.from().download.mockImplementation(async () => ({ data: new Blob([Buffer.from(PNG)]), error: null }));
    expect(await firmasDelCertificado("PED-1")).toEqual({ gerencia: PNG, instructor: PNG });
    expect(entorno.admin.de("certificados")[0].filtros).toEqual([["eq", "codigo_unico", "PED-1"]]);
    expect(entorno.admin.cliente.storage.from().download.mock.calls.map((c) => (c as unknown[])[0])).toEqual(["firmas/gerencia", `firmas/personal/${UUID.instructor}`]);

    // El curso cambió de instructor después de emitirlo: no se pone la firma del nuevo.
    responder({}, { certificados: certificado("María Soto") });
    entorno.admin.cliente.storage.from().download.mockImplementation(async () => ({ data: new Blob([Buffer.from(PNG)]), error: null }));
    expect(await firmasDelCertificado("PED-1")).toEqual({ gerencia: PNG, instructor: null });
  });
});

describe("subir y quitar firmas (HU-11)", () => {
  it("la de la gerencia solo la cambia el administrador; los estudiantes no firman", async () => {
    conSesion("instructor");
    await expect(guardarFirma({}, conArchivo("gerencia", PNG))).resolves.toEqual({ ok: false, mensaje: "No tienes permiso para cambiar esta firma" });
    await expect(quitarFirma({}, conArchivo("gerencia"))).resolves.toMatchObject({ ok: false });
    conSesion("estudiante");
    await expect(guardarFirma({}, conArchivo("propia", PNG))).resolves.toMatchObject({ ok: false });
    await expect(guardarFirma({}, conArchivo("otra", PNG))).resolves.toMatchObject({ ok: false });
    expect(entorno.admin.cliente.storage.from().upload).not.toHaveBeenCalled();
  });

  it("valida que haya archivo, su tamaño y que sea PNG o JPG", async () => {
    conSesion("instructor");
    await expect(guardarFirma({}, conArchivo("propia"))).resolves.toEqual({ ok: false, mensaje: "Elige la imagen de la firma" });
    await expect(guardarFirma({}, conArchivo("propia", new Uint8Array(500 * 1024 + 1)))).resolves.toEqual({ ok: false, mensaje: "La imagen supera 500 KB" });
    await expect(guardarFirma({}, conArchivo("propia", TEXTO))).resolves.toEqual({ ok: false, mensaje: "La firma debe ser una imagen PNG o JPG válida" });
  });

  it("guarda la firma propia del instructor y la de la gerencia, y las quita", async () => {
    conSesion("instructor");
    const bucket = entorno.admin.cliente.storage.from();
    await expect(guardarFirma({}, conArchivo("propia", JPG))).resolves.toEqual({ ok: true, mensaje: "Firma guardada. Se usará en los certificados." });
    expect(bucket.upload).toHaveBeenCalledWith(`firmas/personal/${UUID.instructor}`, JPG, { upsert: true, contentType: "image/jpeg" });

    conSesion("administrador");
    await guardarFirma({}, conArchivo("gerencia", PNG));
    expect(bucket.upload).toHaveBeenLastCalledWith("firmas/gerencia", PNG, { upsert: true, contentType: "image/png" });
    await expect(quitarFirma({}, conArchivo("gerencia"))).resolves.toMatchObject({ ok: true });
    expect(bucket.remove).toHaveBeenCalledWith(["firmas/gerencia"]);
    expect(entorno.admin.de("registro_actividad").map((c) => (c.valores as { accion: string }).accion)).toEqual(["GUARDAR_FIRMA", "GUARDAR_FIRMA", "QUITAR_FIRMA"]);

    bucket.upload.mockResolvedValueOnce({ data: null, error: { message: "fallo" } } as never);
    await expect(guardarFirma({}, conArchivo("propia", PNG))).resolves.toEqual({ ok: false, mensaje: "No se pudo guardar la firma" });
    bucket.remove.mockResolvedValueOnce({ data: null, error: { message: "fallo" } } as never);
    await expect(quitarFirma({}, conArchivo("propia"))).resolves.toEqual({ ok: false, mensaje: "No se pudo quitar la firma" });
  });

  it("sin sesión, al login", async () => {
    await expect(guardarFirma({}, conArchivo("propia", PNG))).rejects.toBeInstanceOf(Redireccion);
  });
});

describe("firmas en el PDF del certificado (HU-11)", () => {
  const datos = (extra: Partial<DatosPdfCertificado> = {}): DatosPdfCertificado => ({
    estudiante: "Ana Lucía Quispe Rojas",
    curso: "Seguridad y salud en el trabajo",
    duracion_horas: 24,
    fecha_emision: "2026-09-30",
    codigo_unico: "PED-2026-ABCDEFGH",
    instructor: "Luis Ramos",
    nota_final: 15.5,
    urlVerificacion: "https://pedsar.test/verificar?codigo=PED-2026-ABCDEFGH",
    ...extra,
  });

  it("dibuja las firmas que haya sobre sus líneas; una imagen dañada no rompe el PDF", async () => {
    const base = imagenes(await generarPdfCertificado(datos()));
    const unaFirma = imagenes(await generarPdfCertificado(datos({ firmas: { gerencia: PNG } })));
    const dosFirmas = imagenes(await generarPdfCertificado(datos({ firmas: { gerencia: PNG, instructor: PNG } })));
    expect(unaFirma).toBeGreaterThan(base);
    expect(dosFirmas).toBeGreaterThan(unaFirma);

    // Sin instructor la línea es «Coordinación académica»: no lleva la firma de nadie.
    expect(imagenes(await generarPdfCertificado(datos({ instructor: null, firmas: { gerencia: PNG, instructor: PNG } })))).toBe(unaFirma);
    const danada = new Uint8Array([...PNG.slice(0, 16), 0, 0, 0]);
    expect(imagenes(await generarPdfCertificado(datos({ firmas: { gerencia: danada, instructor: TEXTO } })))).toBe(base);
  });
});
