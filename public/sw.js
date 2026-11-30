/* PEDSAR · Service worker
 * HU-39 · Aplicación instalable: recursos estáticos en caché y página sin conexión.
 * HU-38 · Materiales PDF guardados para leerlos sin conexión.
 * HU-62 · Notificaciones push del navegador.
 *
 * Las páginas con datos personales NO se guardan en caché: sin conexión se muestra
 * /sin-conexion, que lista solo los materiales que el estudiante guardó.
 */
const VERSION = "v1";
const CACHE_ESTATICOS = `pedsar-estaticos-${VERSION}`;
const CACHE_PAGINAS = `pedsar-paginas-${VERSION}`;
const CACHE_MATERIALES = "pedsar-materiales"; // sin versión: lo que guarda el estudiante sobrevive a las actualizaciones
const PAGINA_SIN_CONEXION = "/sin-conexion";
const PREFIJO_MATERIAL = "/sin-conexion/material/";
const ICONO = "/iconos/icono-192.png";

/** Guarda /sin-conexion y los archivos estáticos que usa, para que abra sin internet. */
async function precargarSinConexion() {
  const cache = await caches.open(CACHE_PAGINAS);
  const respuesta = await fetch(PAGINA_SIN_CONEXION, { cache: "no-store" });
  if (!respuesta.ok) return;
  const html = await respuesta.clone().text();
  await cache.put(PAGINA_SIN_CONEXION, respuesta);
  const recursos = [...new Set(html.match(/\/_next\/static\/[^"'\s)]+/g) || [])];
  const estaticos = await caches.open(CACHE_ESTATICOS);
  await Promise.all(
    [...recursos, ICONO].map((url) =>
      estaticos.add(url).catch(() => {
        /* un recurso que falla no impide instalar */
      }),
    ),
  );
}

self.addEventListener("install", (evento) => {
  evento.waitUntil(precargarSinConexion().catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((c) => c.startsWith("pedsar-") && c !== CACHE_MATERIALES && !c.endsWith(VERSION)).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (evento) => {
  const { request } = evento;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // HU-38 · Material guardado: solo desde la caché del dispositivo.
  if (url.pathname.startsWith(PREFIJO_MATERIAL)) {
    evento.respondWith(
      caches.open(CACHE_MATERIALES).then(async (cache) => (await cache.match(url.pathname)) || new Response("Material no guardado en este dispositivo", { status: 404 })),
    );
    return;
  }

  // Archivos con nombre único por versión: primero la caché.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/iconos/")) {
    evento.respondWith(
      caches.open(CACHE_ESTATICOS).then(async (cache) => {
        const guardada = await cache.match(request);
        if (guardada) return guardada;
        const respuesta = await fetch(request);
        if (respuesta.ok) cache.put(request, respuesta.clone());
        return respuesta;
      }),
    );
    return;
  }

  // Navegación: siempre la red; sin conexión, la página de materiales guardados. A las
  // demás rutas se responde con una redirección para que la página abra con su propia
  // URL (Next.js hidrata según la URL de la barra).
  if (request.mode === "navigate") {
    evento.respondWith(
      fetch(request).catch(async () => {
        if (url.pathname !== PAGINA_SIN_CONEXION) return Response.redirect(new URL(PAGINA_SIN_CONEXION, self.location.origin).href, 302);
        return (await caches.match(PAGINA_SIN_CONEXION, { cacheName: CACHE_PAGINAS })) || Response.error();
      }),
    );
  }
});

// ---------- HU-62 · Notificaciones push ----------
self.addEventListener("push", (evento) => {
  let datos = {};
  try {
    datos = evento.data ? evento.data.json() : {};
  } catch {
    datos = { cuerpo: evento.data ? evento.data.text() : "" };
  }
  const titulo = datos.titulo || "PEDSAR";
  evento.waitUntil(
    self.registration.showNotification(titulo, {
      body: datos.cuerpo || "",
      icon: ICONO,
      badge: ICONO,
      tag: datos.etiqueta || undefined,
      data: { url: datos.url || "/cuenta/notificaciones" },
      lang: "es",
    }),
  );
});

self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  const destino = new URL((evento.notification.data && evento.notification.data.url) || "/", self.location.origin);
  // Solo rutas del propio sitio.
  if (destino.origin !== self.location.origin) return;
  evento.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => {
      const abierta = ventanas.find((v) => new URL(v.url).origin === destino.origin);
      if (abierta) {
        abierta.focus();
        return abierta.navigate(destino.href);
      }
      return self.clients.openWindow(destino.href);
    }),
  );
});
