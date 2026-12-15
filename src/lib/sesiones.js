/**
 * Lógica pura de sesiones, rachas y totales.
 *
 * No toca el DOM ni la red. Todas las funciones que dependen del día
 * reciben "hoy" como parámetro (texto "AAAA-MM-DD" en hora local).
 *
 * @module sesiones
 */

import { esFechaValida, diaAnterior, inicioSemana } from "./fechas.js";

/**
 * Comprueba si un id sirve para deduplicar.
 * Acepta cadenas no vacías y números finitos.
 * @param {unknown} id
 * @returns {boolean}
 */
function esIdUsable(id) {
  return (
    (typeof id === "string" && id !== "") ||
    (typeof id === "number" && Number.isFinite(id))
  );
}

/**
 * Una sesión cuenta si es un objeto con fecha real y minutos > 0 finitos.
 * @param {unknown} sesion
 * @returns {boolean}
 */
export function sesionValida(sesion) {
  if (sesion === null || typeof sesion !== "object" || Array.isArray(sesion)) {
    return false;
  }

  const s = /** @type {Record<string, unknown>} */ (sesion);

  return (
    esFechaValida(s.fecha) &&
    typeof s.minutos === "number" &&
    Number.isFinite(s.minutos) &&
    s.minutos > 0
  );
}

/**
 * Minutos totales por día, con las reglas del mapa y de los totales:
 * 1) validar la sesión, 2) descartar fechas futuras, 3) deduplicar por id.
 *
 * Una entrada inválida o futura NO reserva el id.
 * Devuelve un Map(fecha -> minutos).
 *
 * @param {unknown} sesiones
 * @param {string} hoy
 * @returns {Map<string, number>}
 */
export function minutosPorDia(sesiones, hoy) {
  /** @type {Map<string, number>} */
  const totales = new Map();

  if (!Array.isArray(sesiones) || !esFechaValida(hoy)) {
    return totales;
  }

  /** @type {Set<string | number>} */
  const idsVistos = new Set();

  for (const sesion of sesiones) {
    if (!sesionValida(sesion)) {
      continue;
    }

    const s = /** @type {{ id?: unknown, fecha: string, minutos: number }} */ (
      sesion
    );

    // Las fechas futuras se guardan, pero no cuentan.
    if (s.fecha > hoy) {
      continue;
    }

    if (esIdUsable(s.id)) {
      const id = /** @type {string | number} */ (s.id);
      if (idsVistos.has(id)) {
        continue;
      }
      idsVistos.add(id);
    }

    const previo = totales.get(s.fecha) || 0;
    totales.set(s.fecha, previo + s.minutos);
  }

  return totales;
}

/**
 * Racha actual: días consecutivos con al menos una sesión que terminan hoy.
 * Si hoy no hay sesión pero ayer sí, la racha sigue viva y se cuenta desde ayer.
 * Las fechas futuras no cuentan.
 *
 * @param {unknown} sesiones
 * @param {string} hoy
 * @returns {number}
 */
export function calcularRacha(sesiones, hoy) {
  if (!Array.isArray(sesiones) || !esFechaValida(hoy)) {
    return 0;
  }

  // Días con sesión válida y no futura.
  /** @type {Set<string>} */
  const diasConSesion = new Set();

  for (const sesion of sesiones) {
    if (!sesionValida(sesion)) {
      continue;
    }
    const s = /** @type {{ fecha: string }} */ (sesion);
    if (s.fecha <= hoy) {
      diasConSesion.add(s.fecha);
    }
  }

  let dia = hoy;

  // Si hoy aún no hay sesión, la racha sigue viva desde ayer.
  if (!diasConSesion.has(dia)) {
    dia = diaAnterior(dia);
  }

  let racha = 0;

  while (diasConSesion.has(dia)) {
    racha += 1;
    dia = diaAnterior(dia);
  }

  return racha;
}

/**
 * Mejor racha: la serie de días consecutivos con sesión más larga de todo
 * el historial. Se calcula al renderizar, no se guarda. Incluye la racha en
 * curso y no cuenta fechas futuras.
 *
 * @param {unknown} sesiones
 * @param {string} hoy
 * @returns {number}
 */
export function calcularMejorRacha(sesiones, hoy) {
  if (!Array.isArray(sesiones) || !esFechaValida(hoy)) {
    return 0;
  }

  // Días únicos con al menos una sesión válida, sin fechas futuras.
  /** @type {Set<string>} */
  const diasUnicos = new Set();

  for (const sesion of sesiones) {
    if (!sesionValida(sesion)) {
      continue;
    }
    const s = /** @type {{ fecha: string }} */ (sesion);
    if (s.fecha <= hoy) {
      diasUnicos.add(s.fecha);
    }
  }

  const dias = Array.from(diasUnicos).sort();

  let mejor = 0;
  let serie = 0;
  let diaPrevio = "";

  for (const dia of dias) {
    if (diaPrevio !== "" && diaAnterior(dia) === diaPrevio) {
      serie += 1;
    } else {
      serie = 1;
    }

    if (serie > mejor) {
      mejor = serie;
    }

    diaPrevio = dia;
  }

  return mejor;
}

/**
 * Minutos totales de la semana actual (lunes a hoy, ambos incluidos).
 * Suma todas las sesiones del rango (varias el mismo día suman).
 * Las fechas futuras no cuentan. Las entradas inválidas se ignoran.
 *
 * @param {unknown} sesiones
 * @param {string} hoy
 * @returns {number}
 */
export function calcularMinutosSemana(sesiones, hoy) {
  if (!Array.isArray(sesiones) || !esFechaValida(hoy)) {
    return 0;
  }

  const lunes = inicioSemana(hoy);
  let total = 0;

  for (const sesion of sesiones) {
    if (!sesionValida(sesion)) {
      continue;
    }

    const s = /** @type {{ fecha: string, minutos: number }} */ (sesion);

    // Las fechas "AAAA-MM-DD" se pueden comparar como texto.
    if (s.fecha >= lunes && s.fecha <= hoy) {
      total += s.minutos;
    }
  }

  return total;
}

/**
 * Días únicos con sesión en el mes natural de "hoy" (día 1 hasta hoy).
 * Varias sesiones el mismo día cuentan como un solo día.
 * Las fechas futuras no cuentan.
 *
 * @param {unknown} sesiones
 * @param {string} hoy
 * @returns {number}
 */
export function calcularDiasMes(sesiones, hoy) {
  if (!Array.isArray(sesiones) || !esFechaValida(hoy)) {
    return 0;
  }

  const inicio = hoy.slice(0, 8) + "01"; // primer día del mes de "hoy"

  /** @type {Set<string>} */
  const dias = new Set();

  for (const sesion of sesiones) {
    if (!sesionValida(sesion)) {
      continue;
    }
    const s = /** @type {{ fecha: string }} */ (sesion);
    if (s.fecha >= inicio && s.fecha <= hoy) {
      dias.add(s.fecha);
    }
  }

  return dias.size;
}

/**
 * Formatea minutos para mostrarlos: coma decimal, máximo 2 decimales,
 * sin ceros falsos. Un valor positivo menor que 0,01 se muestra como "<0,01".
 *
 * @param {unknown} minutos
 * @returns {string}
 */
export function formatearMinutos(minutos) {
  if (typeof minutos !== "number" || !Number.isFinite(minutos) || minutos <= 0) {
    return "0";
  }

  if (minutos < 0.01) {
    return "<0,01";
  }

  const redondeado = Math.round(minutos * 100) / 100;
  return String(redondeado).replace(".", ",");
}

/**
 * Texto en singular o plural para un número de días.
 * @param {number} dias
 * @returns {string}
 */
export function textoDias(dias) {
  return dias + (dias === 1 ? " día" : " días");
}
