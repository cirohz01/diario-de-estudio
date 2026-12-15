import type { APIRoute } from "astro";

import { emailValido, mensajeDeAuth, normalizarEmail } from "../../../lib/auth/validacion";
import { leerEntorno } from "../../../lib/entorno";
import { consumirLimite, ipDelCliente } from "../../../lib/limites";
import { errorJson, json, leerCuerpo } from "../../../lib/respuestas";
import { crearClienteAdmin } from "../../../lib/supabase/admin";
import { crearClienteServidor } from "../../../lib/supabase/servidor";

export const prerender = false;

const VENTANA = 15 * 60;
const MAXIMO = 5;

export const POST: APIRoute = async (contexto) => {
  const cuerpo = await leerCuerpo(contexto.request);
  if (!cuerpo.ok) return cuerpo.respuesta;

  const email = normalizarEmail(cuerpo.datos.email);
  const password =
    typeof cuerpo.datos.password === "string" ? cuerpo.datos.password : "";

  if (!emailValido(email) || password.length === 0) {
    return errorJson("El email o la contraseña no son correctos.", 401);
  }

  const entorno = leerEntorno();
  const ip = ipDelCliente(contexto);

  try {
    const admin = crearClienteAdmin(entorno);
    const [porEmail, porIp] = await Promise.all([
      consumirLimite(admin, `login:${email}`, MAXIMO, VENTANA),
      consumirLimite(admin, `login-ip:${ip}`, MAXIMO, VENTANA),
    ]);

    if (!porEmail || !porIp) {
      return errorJson(
        "Demasiados intentos. Espera 15 minutos y vuelve a probar.",
        429,
        { reintentar_en: VENTANA },
      );
    }
  } catch {
    // Sin límite disponible, se permite el intento.
  }

  const supabase = crearClienteServidor(
    contexto.request,
    contexto.cookies,
    entorno,
  );

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    if (error.code === "email_not_confirmed") {
      return errorJson(
        "Todavía no has confirmado tu email. Revisa tu correo.",
        403,
        { codigo: "email_sin_verificar", email },
      );
    }
    return errorJson(mensajeDeAuth(error.code), 401);
  }

  return json({
    ok: true,
    usuario: { email: data.user?.email ?? email },
  });
};
