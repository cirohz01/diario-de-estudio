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
  "Si la cuenta existe y no está verificada, te hemos enviado otro correo.";

export const POST: APIRoute = async (contexto) => {
  const cuerpo = await leerCuerpo(contexto.request);
  if (!cuerpo.ok) return cuerpo.respuesta;

  const email = normalizarEmail(cuerpo.datos.email);
  if (!emailValido(email)) {
    return json({ ok: true, mensaje: MENSAJE });
  }

  const entorno = leerEntorno();

  try {
    const admin = crearClienteAdmin(entorno);

    const ip = ipDelCliente(contexto);
    if (!(await consumirLimite(admin, `reenvio-ip:${ip}`, PETICIONES_DE_CORREO_POR_IP, 3600))) {
      return errorJson("Demasiadas peticiones desde esta conexión. Espera una hora.", 429, {
        reintentar_en: 3600,
      });
    }

    const porMinuto = await consumirLimite(
      admin,
      `reenvio-min:${email}`,
      1,
      60,
    );
    if (!porMinuto) {
      return errorJson("Espera un minuto antes de pedir otro correo.", 429, {
        reintentar_en: 60,
      });
    }

    const porHora = await consumirLimite(admin, `reenvio:${email}`, 5, 3600);
    if (!porHora) {
      return errorJson("Has pedido demasiados correos. Espera una hora.", 429, {
        reintentar_en: 3600,
      });
    }

    // El mismo tope que las altas, y al final para que los bloqueos no lo gasten.
    if (!(await consumirLimite(admin, "alta-total", TOPE_DIARIO_CORREOS, UN_DIA))) {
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

  await supabase.auth.resend({
    type: "signup",
    email,
    options: {
      emailRedirectTo: `${contexto.url.origin}/api/auth/verificar`,
    },
  });

  return json({ ok: true, mensaje: MENSAJE });
};
