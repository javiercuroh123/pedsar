import { describe, expect, it } from "vitest";
import { mimeDeArchivo, rutaValidaPara, validarArchivo } from "@/lib/archivos";

const MB = 1024 * 1024;

describe("validación de archivos de contenidos (HU-50)", () => {
  it("acepta documentos y videos con extensión y MIME coherentes", () => {
    expect(validarArchivo({ name: "Guía.PDF", type: "application/pdf", size: MB }, "PDF")).toBeNull();
    expect(validarArchivo({ name: "notas.xlsx", type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", size: MB }, "PDF")).toBeNull();
    expect(validarArchivo({ name: "clase.mp4", type: "video/mp4", size: 49 * MB }, "VIDEO")).toBeNull();
  });

  it("completa el MIME que el navegador no informa y unifica sinónimos", () => {
    expect(mimeDeArchivo("material.rar", "", "PDF")).toBe("application/vnd.rar");
    expect(mimeDeArchivo("material.zip", "application/x-zip-compressed", "PDF")).toBe("application/zip");
    expect(mimeDeArchivo("foto.jpg", "image/jpg", "PDF")).toBe("image/jpeg");
    expect(mimeDeArchivo("raro.rar", "application/octet-stream", "PDF")).toBe("application/vnd.rar");
  });

  it("rechaza extensiones no permitidas, MIME que no coincide, vacíos y archivos grandes", () => {
    expect(validarArchivo({ name: "virus.exe", type: "application/x-msdownload", size: 10 }, "PDF")).toMatch(/Formato no permitido/);
    expect(validarArchivo({ name: "clase.avi", type: "video/x-msvideo", size: 10 }, "VIDEO")).toBe("El video debe ser MP4 o WebM");
    expect(validarArchivo({ name: "falso.pdf", type: "text/html", size: 10 }, "PDF")).toBe("El tipo del archivo no coincide con su extensión");
    expect(validarArchivo({ name: "clase.mp4", type: "video/mp4", size: 0 }, "VIDEO")).toBe("El archivo está vacío");
    expect(validarArchivo({ name: "clase.mp4", type: "video/mp4", size: 51 * MB }, "VIDEO")).toBe("El archivo supera 50 MB");
    // Un PDF no se sube como video.
    expect(validarArchivo({ name: "guia.pdf", type: "application/pdf", size: 10 }, "VIDEO")).toBe("El video debe ser MP4 o WebM");
  });

  it("revisa la extensión de la ruta guardada según el tipo", () => {
    expect(rutaValidaPara("curso/123-guia.pdf", "PDF")).toBe(true);
    expect(rutaValidaPara("curso/123-clase.webm", "VIDEO")).toBe(true);
    expect(rutaValidaPara("curso/123-clase.mp4", "PDF")).toBe(false);
    expect(rutaValidaPara("curso/sin-extension", "PDF")).toBe(false);
  });
});
