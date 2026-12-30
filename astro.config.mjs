import { defineConfig, envField } from "astro/config";
import cloudflare from "@astrojs/cloudflare";

// Todas las páginas y endpoints se renderizan en el servidor para poder leer
// la sesión de las cookies. Astro sigue usando `output: "static"` con rutas
// on-demand (`prerender = false`).
export default defineConfig({
  output: "static",
  adapter: cloudflare(),
  // La app no usa sesiones de Astro (el login va por Supabase); sin esto el
  // adaptador añade un KV `SESSION` que hizo fallar el despliegue de staging.
  session: false,
  // CSP con hashes de los scripts y estilos que genera Astro. El middleware
  // añade el resto de directivas (frame-ancestors, HSTS y cabeceras) en cada
  // respuesta; aquí no se usa `script-src` ni `style-src` para no bloquear los
  // módulos que Astro inserta en la página.
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "form-action 'self'",
        "base-uri 'self'",
      ],
    },
  },
  env: {
    // Se leen solo en el servidor. En Cloudflare llegan como variables del
    // proyecto; en local, desde `.env`.
    schema: {
      SUPABASE_URL: envField.string({ context: "server", access: "secret" }),
      SUPABASE_ANON_KEY: envField.string({ context: "server", access: "secret" }),
      SUPABASE_SERVICE_ROLE_KEY: envField.string({
        context: "server",
        access: "secret",
      }),
      APP_URL: envField.string({
        context: "server",
        access: "public",
        default: "http://localhost:4321",
      }),
    },
  },
});
