import type { APIRoute } from "astro";

import { leerEntorno } from "../../lib/entorno";
import { errorJson, json } from "../../lib/respuestas";
import { crearClienteAdmin } from "../../lib/supabase/admin";

export const prerender = false;

export const GET: APIRoute = async () => {
  try {
    const entorno = leerEntorno();
    const admin = crearClienteAdmin(entorno);
    // Comprobación mínima: la base responde. No se exponen datos.
    const { error } = await admin.from("usuarios").select("id").limit(1);
    if (error) {
      return errorJson("No disponible.", 503);
    }
    return json({ ok: true });
  } catch {
    return errorJson("No disponible.", 503);
  }
};
