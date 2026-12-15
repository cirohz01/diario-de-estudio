// Respuestas JSON uniformes y lectura del cuerpo con un límite de tamaño.

const CABECERAS_BASE = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

export const LIMITE_CUERPO = 64 * 1024; // 64 KB

export function json(
  datos: unknown,
  estado = 200,
  cabeceras: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(datos), {
    status: estado,
    headers: { ...CABECERAS_BASE, ...cabeceras },
  });
}

export function errorJson(
  mensaje: string,
  estado: number,
  extra: Record<string, unknown> = {},
): Response {
  return json({ ok: false, mensaje, ...extra }, estado);
}

export type CuerpoLeido =
  | { ok: true; datos: Record<string, unknown> }
  | { ok: false; respuesta: Response };

export async function leerCuerpo(request: Request): Promise<CuerpoLeido> {
  const largo = Number(request.headers.get("content-length") ?? "0");
  if (largo > LIMITE_CUERPO) {
    return {
      ok: false,
      respuesta: errorJson("La petición es demasiado grande.", 413),
    };
  }

  try {
    const texto = await request.text();
    if (texto.length > LIMITE_CUERPO) {
      return {
        ok: false,
        respuesta: errorJson("La petición es demasiado grande.", 413),
      };
    }

    const datos = JSON.parse(texto);
    if (typeof datos !== "object" || datos === null || Array.isArray(datos)) {
      return {
        ok: false,
        respuesta: errorJson("El cuerpo debe ser un objeto JSON.", 400),
      };
    }
    return { ok: true, datos: datos as Record<string, unknown> };
  } catch {
    return {
      ok: false,
      respuesta: errorJson("El cuerpo no es JSON válido.", 400),
    };
  }
}

export function redirigir(destino: string, estado = 303): Response {
  return new Response(null, {
    status: estado,
    headers: { location: destino, "cache-control": "no-store" },
  });
}
