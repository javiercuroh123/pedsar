import { describe, expect, it } from "vitest";
import { proveedorVideo, srcConApi, videoTerminado } from "@/features/academico/reproductor";

describe("reproductor de lecciones (HU-28)", () => {
  it("reconoce YouTube y Vimeo y activa la API de YouTube", () => {
    expect(proveedorVideo("https://www.youtube-nocookie.com/embed/abcdefghijk")).toBe("youtube");
    expect(proveedorVideo("https://player.vimeo.com/video/123")).toBe("vimeo");
    expect(proveedorVideo("https://drive.google.com/file/d/x/preview")).toBeNull();
    expect(srcConApi("https://www.youtube-nocookie.com/embed/abcdefghijk")).toBe("https://www.youtube-nocookie.com/embed/abcdefghijk?enablejsapi=1");
    expect(srcConApi("https://player.vimeo.com/video/123")).toBe("https://player.vimeo.com/video/123");
  });

  it("detecta el final del video solo con mensajes del reproductor correcto", () => {
    const yt = "https://www.youtube-nocookie.com";
    expect(videoTerminado(yt, JSON.stringify({ event: "onStateChange", info: 0 }))).toBe(true);
    expect(videoTerminado(yt, JSON.stringify({ event: "onStateChange", info: 1 }))).toBe(false);
    expect(videoTerminado(yt, JSON.stringify({ event: "infoDelivery", info: { playerState: 0 } }))).toBe(true);
    expect(videoTerminado(yt, JSON.stringify({ event: "infoDelivery", info: { currentTime: 4 } }))).toBe(false);
    expect(videoTerminado("https://www.youtube.com", { event: "onStateChange", info: 0 })).toBe(true);
    expect(videoTerminado("https://player.vimeo.com", '{"event":"ended"}')).toBe(true);
    expect(videoTerminado("https://player.vimeo.com", '{"event":"play"}')).toBe(false);
    // Otro origen, aunque imite el mensaje, no cuenta.
    expect(videoTerminado("https://sitio-malicioso.test", JSON.stringify({ event: "onStateChange", info: 0 }))).toBe(false);
    expect(videoTerminado(yt, "no es json")).toBe(false);
    expect(videoTerminado(yt, null)).toBe(false);
  });
});
