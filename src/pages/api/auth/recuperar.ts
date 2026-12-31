import type { APIRoute } from "astro";

import { emailValido, normalizarEmail } from "../../../lib/auth/validacion";
import { leerEntorno } from "../../../lib/entorno";
import {
  PETICIONES_DE_CORREO_POR_IP,
  SIN_LIMITES,
  TOPE_ALCANZADO,
  TOPE_DIARIO_CORREOS,
  UN_DIA,
  consumirLimite,
  ipDelCliente,
} from "../../../lib/limites";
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
    const ip = ipDelCliente(contexto);
    if (!(await consumirLimite(admin, `recuperar-ip:${ip}`, PETICIONES_DE_CORREO_POR_IP, 3600))) {
      return errorJson("Demasiadas peticiones desde esta conexión. Espera una hora.", 429);
    }

    const entra = await consumirLimite(admin, `recuperar:${email}`, 3, 3600);
    if (!entra) {
      return errorJson(
        "Has pedido demasiadas recuperaciones. Espera una hora.",
        429,
      );
    }

    // El tope común va al final: quien ya está bloqueado no lo gasta.
    if (!(await consumirLimite(admin, "recuperar-total", TOPE_DIARIO_CORREOS, UN_DIA))) {
      return errorJson(TOPE_ALCANZADO, 429);
    }
  } catch {
    // Sin contador no se envía correo: fallar abierto permitiría el abuso.
    return errorJson(SIN_LIMITES, 503);
  }

  const supabase = crearClienteServidor(
    contexto.request,
    contexto.cookies,
    entorno,
  );

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${contexto.url.origin}/restablecer`,
  });

  // La fecha permite que el enlace caduque en 1 h aunque GoTrue use 24 h. Solo
  // se anota si hubo envío: si no, se alargaría la vida del enlace anterior.
  if (!error) {
    try {
      await crearClienteAdmin(entorno)
        .from("recuperaciones")
        .upsert({ email, solicitado_en: new Date().toISOString() });
    } catch {
      // Sin fecha, el enlace se rechaza y hay que pedir otro.
    }
  }

  return json({ ok: true, mensaje: MENSAJE });
};
