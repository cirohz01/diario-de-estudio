import type { APIRoute } from "astro";

import { emailValido, normalizarEmail } from "../../../lib/auth/validacion";
import { leerEntorno } from "../../../lib/entorno";
import { consumirLimite } from "../../../lib/limites";
import { errorJson, json, leerCuerpo } from "../../../lib/respuestas";
import { crearClienteAdmin } from "../../../lib/supabase/admin";
import { crearClienteServidor } from "../../../lib/supabase/servidor";

export const prerender = false;

const MENSAJE =
  "Si el email está registrado, te hemos enviado un enlace para elegir una contraseña nueva.";

export const POST: APIRoute = async (contexto) => {
  const cuerpo = await leerCuerpo(contexto.request);
  if (!cuerpo.ok) return cuerpo.respuesta;

  const email = normalizarEmail(cuerpo.datos.email);
  if (!emailValido(email)) {
    // Misma respuesta que con un email válido: no se revela nada.
    return json({ ok: true, mensaje: MENSAJE });
  }

  const entorno = leerEntorno();

  try {
    const admin = crearClienteAdmin(entorno);
    const entra = await consumirLimite(admin, `recuperar:${email}`, 3, 3600);
    if (!entra) {
      return errorJson(
        "Has pedido demasiadas recuperaciones. Espera una hora.",
        429,
      );
    }

    // La fecha permite que el enlace caduque en 1 h aunque GoTrue use 24 h.
    await admin
      .from("recuperaciones")
      .upsert({ email, solicitado_en: new Date().toISOString() });
  } catch {
    // Si el límite o el registro fallan, se intenta enviar igualmente.
  }

  const supabase = crearClienteServidor(
    contexto.request,
    contexto.cookies,
    entorno,
  );

  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${contexto.url.origin}/restablecer`,
  });

  return json({ ok: true, mensaje: MENSAJE });
};
