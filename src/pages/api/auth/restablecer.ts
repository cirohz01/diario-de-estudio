import type { APIRoute } from "astro";

import { mensajeDeAuth, passwordValida } from "../../../lib/auth/validacion";
import { leerEntorno } from "../../../lib/entorno";
import { errorJson, json, leerCuerpo } from "../../../lib/respuestas";
import { crearClienteAdmin } from "../../../lib/supabase/admin";
import { crearClienteServidor } from "../../../lib/supabase/servidor";

export const prerender = false;

export const POST: APIRoute = async (contexto) => {
  const cuerpo = await leerCuerpo(contexto.request);
  if (!cuerpo.ok) return cuerpo.respuesta;

  const password =
    typeof cuerpo.datos.password === "string" ? cuerpo.datos.password : "";

  if (!passwordValida(password)) {
    return errorJson("La contraseña debe tener entre 8 y 128 caracteres.", 422);
  }

  const entorno = leerEntorno();

  const supabase = crearClienteServidor(
    contexto.request,
    contexto.cookies,
    entorno,
  );

  const { data: sesion } = await supabase.auth.getUser();
  if (!sesion.user) {
    return errorJson(
      "El enlace ha caducado o ya se ha usado. Pide otro correo.",
      401,
    );
  }

  // El cambio solo vale en la sesión que abrió un enlace de recuperación.
  const { data: token } = await supabase.auth.getClaims();
  const sessionId = token?.claims.session_id;
  const admin = crearClienteAdmin(entorno);
  const { data: permiso } = sessionId
    ? await admin
        .from("permisos_recuperacion")
        .select("session_id")
        .eq("session_id", sessionId)
        .eq("usuario_id", sesion.user.id)
        .gt("caduca_en", new Date().toISOString())
        .maybeSingle()
    : { data: null };

  if (!permiso) {
    return errorJson(
      "Abre el enlace del correo de recuperación para cambiar la contraseña.",
      403,
    );
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return errorJson(mensajeDeAuth(error.code), 400);
  }

  // El permiso se gasta solo si el cambio sale bien: si la contraseña se
  // rechaza, se puede reintentar.
  await admin
    .from("permisos_recuperacion")
    .delete()
    .eq("session_id", permiso.session_id);

  // Las demás sesiones dejan de valer; esta se mantiene.
  await supabase.auth.signOut({ scope: "others" });

  return json({ ok: true, mensaje: "Contraseña actualizada." });
};
