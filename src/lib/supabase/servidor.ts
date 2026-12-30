// Cliente de Supabase para el servidor: la sesión vive en cookies HttpOnly.
// Se crea uno nuevo por petición, como exige @supabase/ssr.

import { createServerClient } from "@supabase/ssr";
import type { AstroCookies } from "astro";

import type { Entorno } from "../entorno";

export const DURACION_SESION = 60 * 60 * 24 * 30; // 30 días

type CookiePuesta = {
  name: string;
  value: string;
  options?: Record<string, unknown>;
};

function leerCookies(request: Request): { name: string; value: string }[] {
  const cabecera = request.headers.get("cookie");
  if (!cabecera) return [];

  const cookies: { name: string; value: string }[] = [];
  for (const parte of cabecera.split(";")) {
    const corte = parte.indexOf("=");
    if (corte < 0) continue;
    const nombre = parte.slice(0, corte).trim();
    if (!nombre) continue;
    const valorCrudo = parte.slice(corte + 1).trim();
    try {
      cookies.push({ name: nombre, value: decodeURIComponent(valorCrudo) });
    } catch {
      cookies.push({ name: nombre, value: valorCrudo });
    }
  }
  return cookies;
}

export function crearClienteServidor(
  request: Request,
  cookies: AstroCookies,
  entorno: Entorno,
) {
  const seguro = esHttps(request);

  return createServerClient(
    entorno.SUPABASE_URL,
    entorno.SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => leerCookies(request),
        setAll: (porPoner: CookiePuesta[]) => {
          for (const { name, value, options } of porPoner) {
            const esSesion = name.includes("-auth-token");
            const opciones = (options ?? {}) as Record<string, unknown>;
            cookies.set(name, value, {
              ...opciones,
              httpOnly: true,
              secure: seguro,
              sameSite: "lax",
              path: "/",
              // `maxAge: 0` es un borrado: hay que respetarlo para que la
              // cookie desaparezca en vez de quedarse vacía 30 días.
              maxAge: esSesion && opciones.maxAge !== 0
                ? DURACION_SESION
                : (opciones.maxAge as number | undefined),
            });
          }
        },
      },
    },
  );
}

// Renueva el plazo de 30 días en cada visita, aunque el token todavía no haya
// caducado: así la sesión solo termina tras un mes sin usar la app.
export function extenderSesion(
  request: Request,
  cookies: AstroCookies,
) {
  const seguro = esHttps(request);
  const sesion = /^sb-.*-auth-token(\.\d+)?$/;

  for (const cookie of leerCookies(request)) {
    if (!sesion.test(cookie.name)) continue;
    cookies.set(cookie.name, cookie.value, {
      httpOnly: true,
      secure: seguro,
      sameSite: "lax",
      path: "/",
      maxAge: DURACION_SESION,
    });
  }
}

function esHttps(request: Request): boolean {
  return new URL(request.url).protocol === "https:";
}
