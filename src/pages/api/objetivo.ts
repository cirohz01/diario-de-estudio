import type { APIRoute } from "astro";

import { exigirUsuario } from "../../lib/auth/sesion";
import { aplicarLimiteEscritura, borrarObjetivo, guardarObjetivo } from "../../lib/diario";
import { leerEntorno } from "../../lib/entorno";
import { leerCuerpo } from "../../lib/respuestas";
import { crearClienteAdmin } from "../../lib/supabase/admin";
import { crearClienteServidor } from "../../lib/supabase/servidor";

export const prerender = false;

export const PUT: APIRoute = async (contexto) => {
  const acceso = exigirUsuario(contexto);
  if (!acceso.ok) return acceso.respuesta;

  const cuerpo = await leerCuerpo(contexto.request);
  if (!cuerpo.ok) return cuerpo.respuesta;

  const entorno = leerEntorno();
  const admin = crearClienteAdmin(entorno);
  const limite = await aplicarLimiteEscritura(admin, acceso.usuario.id);
  if (!limite.ok) return limite.respuesta;

  const supabase = crearClienteServidor(contexto.request, contexto.cookies, entorno);
  return guardarObjetivo(supabase, acceso.usuario.id, cuerpo.datos);
};

export const DELETE: APIRoute = async (contexto) => {
  const acceso = exigirUsuario(contexto);
  if (!acceso.ok) return acceso.respuesta;

  const entorno = leerEntorno();
  const admin = crearClienteAdmin(entorno);
  const limite = await aplicarLimiteEscritura(admin, acceso.usuario.id);
  if (!limite.ok) return limite.respuesta;

  const supabase = crearClienteServidor(contexto.request, contexto.cookies, entorno);
  return borrarObjetivo(supabase, acceso.usuario.id);
};
