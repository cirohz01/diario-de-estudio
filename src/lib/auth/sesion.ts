// Ayuda para los endpoints: la identidad sale siempre de la sesión verificada,
// nunca de lo que envíe el cliente.

import type { APIContext } from "astro";

import { errorJson } from "../respuestas";

export type Usuario = { id: string; email: string };

export type UsuarioExigido =
  | { ok: true; usuario: Usuario }
  | { ok: false; respuesta: Response };

export function exigirUsuario(contexto: APIContext): UsuarioExigido {
  const usuario = contexto.locals.usuario;
  if (!usuario) {
    return {
      ok: false,
      respuesta: errorJson("Necesitas iniciar sesión.", 401),
    };
  }
  return { ok: true, usuario };
}
