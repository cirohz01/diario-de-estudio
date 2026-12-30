import type { APIRoute } from "astro";

import { leerEntorno } from "../../../lib/entorno";
import { errorJson } from "../../../lib/respuestas";
import { crearClienteServidor } from "../../../lib/supabase/servidor";

export const prerender = false;

export const POST: APIRoute = async (contexto) => {
  const entorno = leerEntorno();
  const supabase = crearClienteServidor(
    contexto.request,
    contexto.cookies,
    entorno,
  );

  // Solo se cierra este dispositivo (RF-3). Sin `scope`, Supabase cerraría
  // todas las sesiones de la cuenta.
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) {
    return errorJson(
      "No se ha podido cerrar la sesión. Inténtalo de nuevo.",
      503,
    );
  }

  return new Response(null, {
    status: 204,
    headers: { "cache-control": "no-store" },
  });
};
