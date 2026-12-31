import type { APIRoute } from "astro";

import { mensajeDeAuth, validarAlta } from "../../../lib/auth/validacion";
import { leerEntorno } from "../../../lib/entorno";
import {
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

const MENSAJE_GENERICO =
  "Si el email es válido, te hemos enviado un correo para confirmar la cuenta.";

export const POST: APIRoute = async (contexto) => {
  const cuerpo = await leerCuerpo(contexto.request);
  if (!cuerpo.ok) return cuerpo.respuesta;

  const alta = validarAlta(cuerpo.datos);
  if (!alta.ok) {
    return errorJson("Revisa los datos del formulario.", 422, {
      campos: alta.errores,
    });
  }

  const entorno = leerEntorno();

  try {
    const admin = crearClienteAdmin(entorno);
    const ip = ipDelCliente(contexto);
    const entra = await consumirLimite(admin, `alta:${ip}`, 3, 3600);
    if (!entra) {
      return errorJson(
        "Demasiadas altas desde esta conexión. Inténtalo más tarde.",
        429,
      );
    }

    // El tope común va al final: una IP ya bloqueada no lo gasta.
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

  const { error } = await supabase.auth.signUp({
    email: alta.email,
    password: alta.password,
    options: {
      emailRedirectTo: `${contexto.url.origin}/api/auth/verificar`,
    },
  });

  const codigosEsperados = [
    "user_already_exists",
    "email_exists",
    "over_email_send_rate_limit",
  ];

  if (error && !codigosEsperados.includes(error.code ?? "")) {
    return errorJson(mensajeDeAuth(error.code), 400);
  }

  return json({ ok: true, mensaje: MENSAJE_GENERICO });
};
