import { defineMiddleware } from "astro:middleware";

import { leerEntorno } from "./lib/entorno";
import { registrarErrorPeticion, registrarPeticion } from "./lib/registro";
import { json } from "./lib/respuestas";
import { crearClienteServidor, extenderSesion } from "./lib/supabase/servidor";

const PAGINAS_PUBLICAS = new Set([
  "/entrar",
  "/crear-cuenta",
  "/recuperar",
  "/restablecer",
  "/privacidad",
]);

const API_PUBLICA = ["/api/auth/", "/api/salud"];

const CABECERAS_SEGURIDAD: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "cross-origin-opener-policy": "same-origin",
};

// Astro genera la política con los hashes de scripts y estilos en la cabecera
// de cada página (`security.csp`). Aquí se añade `frame-ancestors`, que no se
// puede declarar en `<meta>`, y se conserva el resto de la política.
const CSP = "frame-ancestors 'none'";

export const onRequest = defineMiddleware(async (contexto, siguiente) => {
  const ruta = contexto.url.pathname;
  const metodo = contexto.request.method.toUpperCase();
  const inicio = Date.now();

  // Estáticos, HMR y ficheros con extensión no pasan por auth.
  if (ruta.startsWith("/_astro") || ruta.startsWith("/@") || /\.[a-z0-9]+$/i.test(ruta)) {
    return siguiente();
  }

  // Identificador único de petición (RNF-12): viaja en la respuesta y en los
  // logs. No contiene datos del usuario.
  const id = crypto.randomUUID();
  contexto.locals.peticionId = id;

  // Cierra la petición: añade `X-Request-Id` y registra una sola línea JSON.
  // Nunca se registran cuerpos, cookies ni la query string.
  const finalizar = (respuesta: Response): Response => {
    respuesta.headers.set("X-Request-Id", id);
    const linea = { id, metodo, ruta, estado: respuesta.status, ms: Date.now() - inicio };
    if (respuesta.status >= 500) registrarErrorPeticion(linea);
    else registrarPeticion(linea);
    return respuesta;
  };

  const entorno = leerEntorno();

  // Renueva el plazo antes de leer la sesión; si el token se refresca, el
  // cliente de Supabase vuelve a escribir las cookies con el valor nuevo.
  extenderSesion(contexto.request, contexto.cookies);

  const supabase = crearClienteServidor(
    contexto.request,
    contexto.cookies,
    entorno,
  );

  let usuario: App.Locals["usuario"] = null;
  try {
    const { data } = await supabase.auth.getUser();
    if (data.user?.email) {
      usuario = { id: data.user.id, email: data.user.email };
    }
  } catch {
    usuario = null;
  }
  contexto.locals.usuario = usuario;

  // CSRF: en métodos de escritura, el origen debe ser el nuestro.
  if (!["GET", "HEAD", "OPTIONS"].includes(metodo)) {
    const origen = contexto.request.headers.get("origin");
    const permitidos = new Set([contexto.url.origin, entorno.APP_URL]);
    if (origen && !permitidos.has(origen)) {
      return finalizar(json({ ok: false, mensaje: "Origen no permitido." }, 403));
    }
  }

  const esApi = ruta.startsWith("/api/");
  const esApiPublica = API_PUBLICA.some((prefijo) => ruta.startsWith(prefijo));
  const esPaginaPublica = PAGINAS_PUBLICAS.has(ruta);
  const esPaginaDeEntrada = ["/entrar", "/crear-cuenta", "/recuperar"].includes(ruta);

  if (esApi && !esApiPublica && !usuario) {
    return finalizar(json({ ok: false, mensaje: "Necesitas iniciar sesión." }, 401));
  }

  if (!esApi && !esPaginaPublica && !usuario) {
    const volver = encodeURIComponent(ruta + contexto.url.search);
    return finalizar(
      contexto.redirect(`/entrar?sesion=caducada&volver=${volver}`),
    );
  }

  if (!esApi && esPaginaDeEntrada && usuario) {
    return finalizar(contexto.redirect("/"));
  }

  const respuesta = await siguiente();

  for (const [nombre, valor] of Object.entries(CABECERAS_SEGURIDAD)) {
    respuesta.headers.set(nombre, valor);
  }

  if (contexto.url.protocol === "https:") {
    respuesta.headers.set(
      "strict-transport-security",
      "max-age=15552000; includeSubDomains",
    );
  }

  // Astro genera el CSP con los hashes de cada página; aquí solo se añade
  // `frame-ancestors`, que no se puede declarar en `<meta>`. Si la respuesta
  // no trae política (API, estáticos), basta con esa directiva.
  if (import.meta.env.PROD) {
    const existente = respuesta.headers.get("content-security-policy");
    respuesta.headers.set(
      "content-security-policy",
      existente ? `${existente}; ${CSP}` : CSP,
    );
  }

  // Todo lo que pasa por aquí es privado o sensible: nunca se cachea.
  respuesta.headers.set("cache-control", "private, no-store");

  return finalizar(respuesta);
});
