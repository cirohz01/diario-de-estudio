import type { APIRoute } from "astro";

import { mensajeDeAuth, passwordValida } from "../../../lib/auth/validacion";
import { leerEntorno } from "../../../lib/entorno";
import { errorJson, json, leerCuerpo } from "../../../lib/respuestas";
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

  // El cambio solo vale dentro del flujo de recuperación.
  if (contexto.cookies.get("recuperacion")?.value !== "1") {
    return errorJson(
      "Abre el enlace del correo de recuperación para cambiar la contraseña.",
      403,
    );
  }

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

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return errorJson(mensajeDeAuth(error.code), 400);
  }

  // Las demás sesiones dejan de valer; esta se mantiene.
  await supabase.auth.signOut({ scope: "others" });

  contexto.cookies.delete("recuperacion", { path: "/" });

  return json({ ok: true, mensaje: "Contraseña actualizada." });
};
