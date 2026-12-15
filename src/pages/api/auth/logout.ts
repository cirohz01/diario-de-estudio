import type { APIRoute } from "astro";

import { leerEntorno } from "../../../lib/entorno";
import { crearClienteServidor } from "../../../lib/supabase/servidor";

export const prerender = false;

export const POST: APIRoute = async (contexto) => {
  const entorno = leerEntorno();
  const supabase = crearClienteServidor(
    contexto.request,
    contexto.cookies,
    entorno,
  );

  await supabase.auth.signOut();

  return new Response(null, {
    status: 204,
    headers: { "cache-control": "no-store" },
  });
};
