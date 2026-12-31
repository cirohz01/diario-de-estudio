// Límites de peticiones y dirección IP del cliente.

import type { APIContext } from "astro";
import type { SupabaseClient } from "@supabase/supabase-js";

// Correos (spec 002, S6). Los topes diarios dejan margen bajo los 100 correos
// al día del plan de envío.
export const TOPE_DIARIO_CORREOS = 40;
export const PETICIONES_DE_CORREO_POR_IP = 10;
export const UN_DIA = 24 * 60 * 60;

export const SIN_LIMITES =
  "Ahora no podemos enviar el correo. Inténtalo más tarde.";
export const TOPE_ALCANZADO =
  "Hoy no se pueden enviar más correos. Inténtalo mañana.";

// Devuelve true si la petición entra dentro del límite.
export async function consumirLimite(
  admin: SupabaseClient,
  clave: string,
  maximo: number,
  ventanaSegundos: number,
): Promise<boolean> {
  const { data, error } = await admin.rpc("consumir_limite", {
    p_clave: clave,
    p_maximo: maximo,
    p_ventana_segundos: ventanaSegundos,
  });

  if (error) throw error;
  return data === true;
}

const IPV4 = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const IPV6 = /^[0-9a-f:]+$/i;

export function ipDelCliente(contexto: APIContext): string {
  const cabeceras = contexto.request.headers;

  const candidatas = [
    cabeceras.get("cf-connecting-ip"),
    cabeceras.get("x-forwarded-for")?.split(",")[0],
    cabeceras.get("x-real-ip"),
  ];

  for (const candidata of candidatas) {
    const ip = candidata?.trim();
    if (ip && (IPV4.test(ip) || IPV6.test(ip))) return ip;
  }

  return "desconocida";
}
