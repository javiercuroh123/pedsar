import type { MetadataRoute } from "next";

/** HU-39 · Manifiesto de la aplicación instalable (PWA). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "PEDSAR · Cursos y capacitaciones",
    short_name: "PEDSAR",
    description: "Tus cursos, clases, evaluaciones y certificados de PEDSAR en el celular.",
    lang: "es-PE",
    start_url: "/abrir",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#2e1065",
    categories: ["education"],
    icons: [
      { src: "/iconos/icono-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/iconos/icono-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/iconos/icono-adaptable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/iconos/icono-adaptable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Mis cursos", url: "/estudiante/cursos", icons: [{ src: "/iconos/icono-192.png", sizes: "192x192" }] },
      { name: "Catálogo", url: "/cursos", icons: [{ src: "/iconos/icono-192.png", sizes: "192x192" }] },
    ],
  };
}
