import type { EmailOtpType } from "@supabase/supabase-js";
import type { APIRoute } from "astro";

import { leerEntorno } from "../../../lib/entorno";
import { redirigir } from "../../../lib/respuestas";
import { crearClienteAdmin } from "../../../lib/supabase/admin";
import { crearClienteServidor } from "../../../lib/supabase/servidor";

export const prerender = false;

// Los únicos enlaces que envía la app: alta (`email`) y recuperación.
const TIPOS = new Set<EmailOtpType>(["signup", "email", "recovery"]);

const UNA_HORA = 60 * 60 * 1000;
const DURACION_PERMISO = 15 * 60 * 1000;
const MARGEN_ALTA = 60 * 1000;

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

  if (tipo !== "recovery") {
    // El `type` viene de la URL y no es de fiar: GoTrue también acepta un
    // token de recuperación como `email`. Un enlace de alta solo vale si es
    // esta la primera confirmación de la cuenta.
    const { data: actual } = await supabase.auth.getUser();
    const confirmada = Date.parse(actual.user?.email_confirmed_at ?? "");
    const entrada = Date.parse(actual.user?.last_sign_in_at ?? "");

    // Con `!(… < …)` una fecha ausente (NaN) también se rechaza.
    if (!(Math.abs(entrada - confirmada) < MARGEN_ALTA)) {
      await supabase.auth.signOut({ scope: "local" });
      return redirigir("/entrar?error=enlace");
    }
  } else {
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
        await supabase.auth.signOut({ scope: "local" });
        return redirigir("/recuperar?caducado=1");
      }
    } catch {
      await supabase.auth.signOut({ scope: "local" });
      return redirigir("/recuperar?caducado=1");
    }

    // Solo este permiso, guardado en el servidor y ligado a la sesión que
    // acaba de abrirse, deja cambiar la contraseña. Caduca en 15 minutos.
    const { data: token } = await supabase.auth.getClaims(
      data.session?.access_token,
    );
    const sessionId = token?.claims.session_id;
    const { error: errorPermiso } = sessionId
      ? await crearClienteAdmin(entorno)
          .from("permisos_recuperacion")
          .insert({
            session_id: sessionId,
            usuario_id: data.user.id,
            caduca_en: new Date(Date.now() + DURACION_PERMISO).toISOString(),
          })
      : { error: true };

    if (errorPermiso) {
      await supabase.auth.signOut({ scope: "local" });
      return redirigir("/recuperar?caducado=1");
    }

    return redirigir("/restablecer");
  }

  return redirigir("/");
};
