// Cliente con la clave de servicio. Solo se usa en el servidor, nunca en el
// navegador: sirve para los límites y para la migración.

import { createClient } from "@supabase/supabase-js";

import type { Entorno } from "../entorno";

export function crearClienteAdmin(entorno: Entorno) {
  return createClient(entorno.SUPABASE_URL, entorno.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
