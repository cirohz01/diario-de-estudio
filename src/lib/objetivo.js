/**
 * Lógica pura del objetivo semanal.
 *
 * Sin DOM ni almacenamiento. Las funciones reciben y devuelven datos.
 *
 * @module objetivo
 */

export const OBJETIVO_MINIMO = 1;
export const OBJETIVO_MAXIMO = 10080;

/**
 * Comprueba que el valor sea un entero finito dentro del rango permitido.
 * @param {unknown} valor
 * @returns {boolean}
 */
export function objetivoValido(valor) {
  return (
    typeof valor === "number" &&
    Number.isInteger(valor) &&
    valor >= OBJETIVO_MINIMO &&
    valor <= OBJETIVO_MAXIMO
  );
}

/**
 * Convierte texto del campo en un objetivo válido o null.
 * Acepta enteros con espacios alrededor y ceros a la izquierda.
 * Rechaza decimales, signos, letras, espacios internos y valores fuera de rango.
 *
 * @param {unknown} texto
 * @returns {number | null}
 */
export function parsearObjetivo(texto) {
  const limpio = String(texto ?? "").trim();

  if (limpio === "") {
    return null;
  }

  // Solo dígitos: nada de decimales, signos, letras ni espacios internos.
  if (!/^\d+$/.test(limpio)) {
    return null;
  }

  // Number normaliza los ceros a la izquierda.
  const valor = Number(limpio);

  if (!objetivoValido(valor)) {
    return null;
  }

  return valor;
}

/**
 * Lee un valor guardado como objetivo (JSON serializado).
 * Cualquier error o valor no válido devuelve null.
 *
 * @param {unknown} guardado
 * @returns {number | null}
 */
export function parsearObjetivoGuardado(guardado) {
  if (typeof guardado !== "string") {
    return null;
  }

  try {
    const valor = JSON.parse(guardado);
    return objetivoValido(valor) ? valor : null;
  } catch {
    return null;
  }
}

/**
 * Porcentaje entero hacia abajo, limitado al 100 %.
 * Sin objetivo válido o sin minutos válidos devuelve 0.
 *
 * @param {unknown} minutos
 * @param {unknown} objetivo
 * @returns {number}
 */
export function calcularPorcentaje(minutos, objetivo) {
  if (!objetivoValido(objetivo)) {
    return 0;
  }

  if (typeof minutos !== "number" || !Number.isFinite(minutos) || minutos <= 0) {
    return 0;
  }

  // Dividir y multiplicar por 100 deja ruido binario (87/300*100).
  // Redondeamos a 6 decimales antes de truncar para que el porcentaje sea
  // el que ve el usuario.
  const porcentaje = Math.floor(Number(((/** @type {number} */ (minutos) / /** @type {number} */ (objetivo)) * 100).toFixed(6)));
  return Math.min(porcentaje, 100);
}

/**
 * true cuando los minutos alcanzan o superan el objetivo.
 * La tolerancia 1e-9 absorbe el ruido de sumar decimales.
 *
 * @param {unknown} minutos
 * @param {unknown} objetivo
 * @returns {boolean}
 */
export function objetivoCumplido(minutos, objetivo) {
  if (!objetivoValido(objetivo)) {
    return false;
  }

  if (typeof minutos !== "number" || !Number.isFinite(minutos)) {
    return false;
  }

  return minutos >= /** @type {number} */ (objetivo) - 1e-9;
}
