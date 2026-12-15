// Variables de entorno del servidor, validadas por Astro.
// En local salen de `.env`; en Cloudflare, de las variables del proyecto.

import {
  APP_URL,
  SUPABASE_ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY,
  SUPABASE_URL,
} from "astro:env/server";

export type Entorno = {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  APP_URL: string;
};

export function leerEntorno(): Entorno {
  return {
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY,
    APP_URL,
  };
}
