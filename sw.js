/**
 * SERVICE WORKER — SISTEMA DE TOXICOVIGILANCIA CIAT HNCH V2.0
 * Estrategia Network-First con respaldo Offline automático.
 * - Con internet: siempre obtiene la última versión publicada en GitHub Pages y actualiza el caché.
 * - Sin internet: sirve toda la aplicación desde caché local sin interrumpir la guardia médica.
 * - Nunca toca localStorage ni sessionStorage (datos de pacientes 100% locales e intactos).
 */

const CACHE_NAME = "ciat-hnch-v2-1-4-20261201";

const ASSETS_ESENCIALES = [
  "./",
  "./index.html",
  "./login.html",
  "./manifest.json",
  "./Logo_CIAT_HNCH.png",
  "./Centro_Toxicologico_HNCH.ico",
  "./Compartido/css/estilos_base.css",
  "./Compartido/js/autenticacion.js",
  "./Compartido/js/motor_almacenamiento.js",
  "./Compartido/js/buscador_dni.js",
  "./Compartido/js/calculadoras_clinicas.js",
  "./Compartido/js/catalogo_cie10.js",
  "./Compartido/js/soporte_remoto.js",
  "./Compartido/vistas/dashboard.html",
  "./Compartido/vistas/casos_registrados.html",
  "./Compartido/vistas/seguimiento.html",
  "./Compartido/vistas/gestion_usuarios.html",
  "./Compartido/vistas/respaldo_configuracion.html",
  "./Interconsulta/index.html",
  "./Teleinterconsulta/index.html",
  "./Consultorio%20Externo/index.html",
  "./Consultorio%20Externo/css/consultorio.css",
  "./Consultorio%20Externo/js/consultorio.js",
  "./Nota%20Evoluci%C3%B3n/index.html"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        ASSETS_ESENCIALES.map((url) =>
          cache.add(new Request(url, { cache: "reload" })).catch(() => null)
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (!event.data) return;
  if (event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  } else if (event.data.type === "CLEAR_ALL_CACHES") {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
    );
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Nunca interceptar peticiones al microservicio local (127.0.0.1:8765) ni a dominios externos
  if (url.origin !== self.location.origin) return;

  // version.json siempre debe consultarse en red sin caché para detectar actualizaciones al instante
  if (url.pathname.endsWith("/version.json") || url.pathname === "/version.json") {
    event.respondWith(
      fetch(req, { cache: "no-store" }).catch(() => caches.match(req))
    );
    return;
  }

  // Estrategia Network-First con fallback automático a caché offline
  event.respondWith(
    fetch(req, { cache: "no-cache" })
      .then((networkRes) => {
        if (networkRes && networkRes.ok) {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return networkRes;
      })
      .catch(() => {
        return caches.match(req, { ignoreSearch: true }).then((cached) => {
          if (cached) return cached;
          if (req.mode === "navigate") {
            return caches.match("./index.html");
          }
          return new Response("Sin conexión (recurso no en caché)", { status: 503 });
        });
      })
  );
});
