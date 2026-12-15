import type { APIRoute } from "astro";

import { exigirUsuario } from "../../lib/auth/sesion";
import { obtenerDiario } from "../../lib/diario";
import { leerEntorno } from "../../lib/entorno";
import { crearClienteServidor } from "../../lib/supabase/servidor";

export const prerender = false;

export const GET: APIRoute = async (contexto) => {
  const acceso = exigirUsuario(contexto);
  if (!acceso.ok) return acceso.respuesta;

  const entorno = leerEntorno();
  const supabase = crearClienteServidor(contexto.request, contexto.cookies, entorno);
  return obtenerDiario(supabase);
};
