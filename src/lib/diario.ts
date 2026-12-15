// Lógica de la API del diario: validación, límites y operaciones de base de datos.
// Los endpoints son capas finas sobre estas funciones.

import type { SupabaseClient } from "@supabase/supabase-js";

import { consumirLimite } from "./limites";
import { parsearObjetivo } from "./objetivo";
import { errorJson, json } from "./respuestas";
import { sesionNuevaEsValida, validarSesionNueva } from "./validacion";

export const LIMITE_ESCRITURAS = 60;
export const VENTANA_ESCRITURAS = 60;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function esUuidV4(valor: unknown): valor is string {
  return typeof valor === "string" && UUID_RE.test(valor);
}

type ResultadoLimite =
  | { ok: true }
  | { ok: false; respuesta: Response };

export async function aplicarLimiteEscritura(
  admin: SupabaseClient,
  usuarioId: string,
): Promise<ResultadoLimite> {
  try {
    const entra = await consumirLimite(
      admin,
      `escritura:${usuarioId}`,
      LIMITE_ESCRITURAS,
      VENTANA_ESCRITURAS,
    );
    if (!entra) {
      return {
        ok: false,
        respuesta: errorJson(
          "Has hecho demasiados cambios en poco tiempo. Espera un minuto y vuelve a intentarlo.",
          429,
          { reintentar_en: VENTANA_ESCRITURAS },
        ),
      };
    }
  } catch {
    // Sin límite disponible, se permite la escritura.
  }
  return { ok: true };
}

export type SesionFila = {
  id: string;
  usuario_id: string;
  fecha: string;
  tema: string;
  minutos: number;
  creadoEn: string;
  actualizadoEn: string;
  origen_id: string | null;
};

export type ObjetivoFila = {
  usuario_id: string;
  minutos: number;
  actualizadoEn: string;
};

function sesionPublica(fila: SesionFila) {
  return {
    id: fila.id,
    fecha: fila.fecha,
    tema: fila.tema,
    minutos: Number(fila.minutos),
    creadoEn: fila.creadoEn,
    actualizadoEn: fila.actualizadoEn,
  };
}

function objetivoPublico(fila: ObjetivoFila) {
  return {
    minutos: fila.minutos,
    actualizadoEn: fila.actualizadoEn,
  };
}

export async function obtenerDiario(supabase: SupabaseClient) {
  const [sesionesRes, objetivoRes] = await Promise.all([
    supabase
      .from("sesiones_estudio")
      .select("id, fecha, tema, minutos, creadoEn, actualizadoEn")
      .order("creadoEn", { ascending: false })
      .order("id", { ascending: false }),
    supabase
      .from("objetivos")
      .select("minutos, actualizadoEn")
      .maybeSingle(),
  ]);

  if (sesionesRes.error) {
    return errorJson("No se ha podido cargar el diario.", 500);
  }
  if (objetivoRes.error) {
    return errorJson("No se ha podido cargar el diario.", 500);
  }

  const sesiones = (sesionesRes.data ?? []).map((fila) => ({
    id: fila.id as string,
    fecha: fila.fecha as string,
    tema: fila.tema as string,
    minutos: Number(fila.minutos),
    creadoEn: fila.creadoEn as string,
    actualizadoEn: fila.actualizadoEn as string,
  }));

  const objetivo = objetivoRes.data
    ? objetivoPublico(objetivoRes.data as unknown as ObjetivoFila)
    : null;

  return json({ ok: true, sesiones, objetivo });
}

export async function crearSesion(
  supabase: SupabaseClient,
  datos: Record<string, unknown>,
) {
  const id = datos.id;
  if (!esUuidV4(id)) {
    return errorJson("El identificador de la sesión no es válido.", 422, {
      errores: { id: "El identificador de la sesión no es válido." },
    });
  }

  // Solo se leen los campos permitidos; usuario_id/creadoEn/actualizadoEn se ignoran.
  const entrada = {
    fecha: datos.fecha,
    tema: datos.tema,
    minutos: datos.minutos,
  };

  const errores = validarSesionNueva(entrada);
  if (!sesionNuevaEsValida(errores)) {
    return errorJson("Revisa los datos de la sesión.", 422, { errores });
  }

  const tema = (entrada.tema as string).trim();
  const fila = {
    id,
    fecha: entrada.fecha as string,
    tema,
    minutos: entrada.minutos as number,
  };

  const { data, error } = await supabase
    .from("sesiones_estudio")
    .insert(fila)
    .select("id, fecha, tema, minutos, creadoEn, actualizadoEn")
    .single();

  if (!error && data) {
    return json({ ok: true, sesion: sesionPublica(data as unknown as SesionFila) }, 201);
  }

  // Conflicto de PK (id ya existe): si es del mismo usuario devolvemos la fila
  // existente (200, idempotente). Si es de otro usuario, RLS la oculta y
  // respondemos 404 genérico para no revelar su existencia.
  if (error?.code === "23505") {
    const { data: existente, error: errorLectura } = await supabase
      .from("sesiones_estudio")
      .select("id, fecha, tema, minutos, creadoEn, actualizadoEn")
      .eq("id", id)
      .maybeSingle();

    if (errorLectura) {
      return errorJson("No se ha podido guardar la sesión.", 500);
    }
    if (!existente) {
      return errorJson("No se ha encontrado la sesión.", 404);
    }
    return json(
      { ok: true, sesion: sesionPublica(existente as unknown as SesionFila) },
      200,
    );
  }

  // Violación de RLS/permiso (p. ej. intento de forzar usuario_id ajeno por otro canal): 404 genérico.
  if (error?.code === "42501") {
    return errorJson("No se ha encontrado la sesión.", 404);
  }

  return errorJson("No se ha podido guardar la sesión.", 500);
}

export async function guardarObjetivo(
  supabase: SupabaseClient,
  usuarioId: string,
  datos: Record<string, unknown>,
) {
  const minutos = parsearObjetivo(datos.minutos);
  if (minutos === null) {
    // Aceptamos número entero ya numérico también.
    const valor = datos.minutos;
    const comoNumero =
      typeof valor === "number" && Number.isInteger(valor) && valor >= 1 && valor <= 10080
        ? valor
        : null;
    if (comoNumero === null) {
      return errorJson("El objetivo debe ser un número entero entre 1 y 10080.", 422, {
        errores: { minutos: "El objetivo debe ser un número entero entre 1 y 10080." },
      });
    }
    return guardarObjetivoValidado(supabase, usuarioId, comoNumero);
  }

  return guardarObjetivoValidado(supabase, usuarioId, minutos);
}

async function guardarObjetivoValidado(
  supabase: SupabaseClient,
  usuarioId: string,
  minutos: number,
) {
  // usuario_id se fija explícitamente al usuario autenticado (RLS también lo exige).
  // No se acepta usuario_id del cliente.
  const { data, error } = await supabase
    .from("objetivos")
    .upsert(
      { usuario_id: usuarioId, minutos },
      { onConflict: "usuario_id" },
    )
    .select("minutos, actualizadoEn")
    .single();

  if (error || !data) {
    return errorJson("No se ha podido guardar el objetivo.", 500);
  }

  return json({ ok: true, objetivo: objetivoPublico(data as unknown as ObjetivoFila) });
}

export async function borrarObjetivo(
  supabase: SupabaseClient,
  usuarioId: string,
) {
  const { error } = await supabase
    .from("objetivos")
    .delete()
    .eq("usuario_id", usuarioId);

  if (error) {
    return errorJson("No se ha podido quitar el objetivo.", 500);
  }

  return new Response(null, { status: 204 });
}
