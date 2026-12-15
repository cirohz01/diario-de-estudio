import type { EmailOtpType } from "@supabase/supabase-js";
import type { APIRoute } from "astro";

import { leerEntorno } from "../../../lib/entorno";
import { redirigir } from "../../../lib/respuestas";
import { crearClienteAdmin } from "../../../lib/supabase/admin";
import { crearClienteServidor } from "../../../lib/supabase/servidor";

export const prerender = false;

const TIPOS = new Set<EmailOtpType>([
  "signup",
  "email",
  "recovery",
  "invite",
  "magiclink",
  "email_change",
]);

const UNA_HORA = 60 * 60 * 1000;

export const GET: APIRoute = async (contexto) => {
  const params = contexto.url.searchParams;
  const tokenHash = params.get("token_hash");
  const tipoCrudo = params.get("type") ?? "email";
  const tipo = tipoCrudo as EmailOtpType;

  if (!tokenHash || !TIPOS.has(tipo)) {
    return redirigir("/entrar?error=enlace");
  }

  const entorno = leerEntorno();
  const supabase = crearClienteServidor(
    contexto.request,
    contexto.cookies,
    entorno,
  );

  const { data, error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: tipo,
  });

  if (error || !data.user) {
    return redirigir("/entrar?error=enlace");
  }

  if (tipo === "recovery") {
    // GoTrue permite 24 h; la spec exige 1 h para recuperación.
    try {
      const admin = crearClienteAdmin(entorno);
      const { data: solicitud } = await admin
        .from("recuperaciones")
        .select("solicitado_en")
        .eq("email", data.user.email ?? "")
        .maybeSingle();

      const emitida = solicitud?.solicitado_en
        ? new Date(solicitud.solicitado_en).getTime()
        : 0;

      if (!emitida || Date.now() - emitida > UNA_HORA) {
        await supabase.auth.signOut();
        return redirigir("/recuperar?caducado=1");
      }
    } catch {
      await supabase.auth.signOut();
      return redirigir("/recuperar?caducado=1");
    }

    // Solo esta marca, puesta por el servidor tras un enlace de recuperación,
    // permite cambiar la contraseña. Caduca en 15 minutos.
    contexto.cookies.set("recuperacion", "1", {
      httpOnly: true,
      secure: contexto.url.protocol === "https:",
      sameSite: "lax",
      path: "/",
      maxAge: 15 * 60,
    });

    return redirigir("/restablecer");
  }

  return redirigir("/");
};
