/**
 * Lógica pura del mapa de calor de 52 semanas.
 *
 * Sin DOM ni red. Las funciones que dependen del día reciben "hoy".
 *
 * @module mapa
 */

import { esFechaValida, construirSemanas, inicioRangoMapa, parseFechaLocal, sumarDias } from "./fechas.js";
import { minutosPorDia, formatearMinutos } from "./sesiones.js";

/**
 * @typedef {{ fecha: string, minutos: number, nivel: 0|1|2|3|4 }} CeldaDia
 * @typedef {CeldaDia[]} Semana
 */

/**
 * Tramo de intensidad según los minutos del día.
 * 0 sin sesión; 1–14; 15–29; 30–59; 60 o más.
 * Un total positivo menor que 1 es nivel 1.
 *
 * @param {unknown} minutos
 * @returns {0|1|2|3|4}
 */
export function nivelPorMinutos(minutos) {
  if (typeof minutos !== "number" || !Number.isFinite(minutos) || minutos <= 0) {
    return 0;
  }

  if (minutos < 15) {
    return 1;
  }
  if (minutos < 30) {
    return 2;
  }
  if (minutos < 60) {
    return 3;
  }
  return 4;
}

/**
 * Construye el mapa de 52 semanas con niveles y totales por día.
 * Orden: validar la sesión → descartar fechas futuras → deduplicar por id.
 *
 * @param {unknown} sesiones
 * @param {string} hoy
 * @returns {{ start: string, end: string, weeks: Semana[], hasAnyValidSession: boolean, hasDataInRange: boolean }}
 */
export function construirMapa(sesiones, hoy) {
  if (!esFechaValida(hoy) || !Array.isArray(sesiones)) {
    return {
      start: "",
      end: "",
      weeks: [],
      hasAnyValidSession: false,
      hasDataInRange: false,
    };
  }

  const totales = minutosPorDia(sesiones, hoy);
  const semanasBase = construirSemanas(hoy);
  let hasDataInRange = false;

  const weeks = semanasBase.map((semana) =>
    semana.map((fecha) => {
      const minutos = totales.get(fecha) || 0;

      if (minutos > 0) {
        hasDataInRange = true;
      }

      return {
        fecha,
        minutos,
        nivel: nivelPorMinutos(minutos),
      };
    }),
  );

  // Hay sesión válida aunque caiga fuera del rango o sea futura.
  const hasAnyValidSession = sesiones.some((s) => {
    if (s === null || typeof s !== "object" || Array.isArray(s)) return false;
    const x = /** @type {Record<string, unknown>} */ (s);
    return (
      esFechaValida(x.fecha) &&
      typeof x.minutos === "number" &&
      Number.isFinite(x.minutos) &&
      x.minutos > 0
    );
  });

  return {
    start: inicioRangoMapa(hoy),
    end: hoy,
    weeks,
    hasAnyValidSession,
    hasDataInRange,
  };
}

/**
 * Abreviatura del mes en español.
 * @param {string} fechaTexto
 * @returns {string}
 */
function abreviaturaMes(fechaTexto) {
  const meses = [
    "ene",
    "feb",
    "mar",
    "abr",
    "may",
    "jun",
    "jul",
    "ago",
    "sept",
    "oct",
    "nov",
    "dic",
  ];
  const fecha = parseFechaLocal(fechaTexto);

  if (fecha === null) {
    return "";
  }

  return meses[fecha.getMonth()];
}

/**
 * Extrae la fecha "AAAA-MM-DD" de una celda o la devuelve si ya es texto.
 * @param {unknown} valor
 * @returns {string}
 */
function fechaDeCelda(valor) {
  if (typeof valor === "string") {
    return valor;
  }

  if (
    valor !== null &&
    typeof valor === "object" &&
    typeof /** @type {Record<string, unknown>} */ (valor).fecha === "string"
  ) {
    return /** @type {string} */ (/** @type {Record<string, unknown>} */ (valor).fecha);
  }

  return "";
}

/**
 * Etiquetas de mes para las 52 columnas del mapa.
 * Si el día 1 choca con la primera columna, la etiqueta pasa a la siguiente.
 *
 * @param {Array<Array<unknown>>} semanas
 * @returns {(string|null)[]}
 */
export function etiquetasMes(semanas) {
  /** @type {(string|null)[]} */
  const etiquetas = new Array(52).fill(null);

  if (!Array.isArray(semanas) || semanas.length === 0) {
    return etiquetas;
  }

  const primeraSemana = semanas[0];
  const primera = Array.isArray(primeraSemana) ? fechaDeCelda(primeraSemana[0]) : "";

  if (!esFechaValida(primera)) {
    return etiquetas;
  }

  etiquetas[0] = abreviaturaMes(primera);

  semanas.forEach((semana, indice) => {
    if (!Array.isArray(semana)) {
      return;
    }

    for (const valor of semana) {
      const fecha = fechaDeCelda(valor);

      // Solo el día 1 de cada mes lleva etiqueta.
      if (!esFechaValida(fecha) || fecha.slice(-2) !== "01") {
        continue;
      }

      const mes = abreviaturaMes(fecha);

      if (!mes || (indice === 0 && mes === etiquetas[0])) {
        continue;
      }

      if (etiquetas[indice] === null) {
        etiquetas[indice] = mes;
      } else if (etiquetas[indice] !== mes && indice + 1 < etiquetas.length) {
        // Conflicto en la primera columna: se desplaza.
        etiquetas[indice + 1] = mes;
      }
    }
  });

  return etiquetas;
}

/**
 * Convierte "2026-12-02" en "Miércoles, 2 de diciembre de 2026".
 * Devuelve "" si la fecha no es válida.
 * @param {string} fechaTexto
 * @returns {string}
 */
export function fechaLegible(fechaTexto) {
  const fecha = parseFechaLocal(fechaTexto);
  if (fecha === null) {
    return "";
  }

  const texto = fecha.toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/**
 * Texto de la franja: fecha completa y minutos, o «Sin sesiones».
 * @param {string} fecha
 * @param {number} minutos
 * @returns {string}
 */
export function formatDayInfo(fecha, minutos) {
  if (!esFechaValida(fecha)) {
    return "";
  }

  const base = fechaLegible(fecha);

  if (typeof minutos !== "number" || !Number.isFinite(minutos) || minutos <= 0) {
    return base + " · Sin sesiones";
  }

  return base + " · " + formatearMinutos(minutos) + " min";
}

/**
 * Texto accesible de cada celda (mismo que la franja).
 * @param {string} fecha
 * @param {number} minutos
 * @returns {string}
 */
export function formatDayLabel(fecha, minutos) {
  return formatDayInfo(fecha, minutos);
}

/**
 * Mueve un día dentro del rango del mapa, sin salirse por los extremos.
 * @param {string} fecha
 * @param {number} delta
 * @param {string} inicio
 * @param {string} fin
 * @returns {string}
 */
export function moverDia(fecha, delta, inicio, fin) {
  if (!esFechaValida(fecha)) {
    return "";
  }

  const nuevo = sumarDias(fecha, delta);

  if (!esFechaValida(inicio) || !esFechaValida(fin)) {
    return nuevo;
  }

  if (nuevo < inicio) {
    return inicio;
  }
  if (nuevo > fin) {
    return fin;
  }
  return nuevo;
}

/**
 * Día que debe seguir activo al volver a pintar el mapa: el anterior si aún
 * está dentro del rango; si no, el último día (hoy).
 *
 * @param {string | null | undefined} fechaPrevia
 * @param {string} inicio
 * @param {string} fin
 * @returns {string}
 */
export function elegirDiaActivo(fechaPrevia, inicio, fin) {
  if (
    esFechaValida(fechaPrevia) &&
    esFechaValida(inicio) &&
    esFechaValida(fin) &&
    fechaPrevia >= inicio &&
    fechaPrevia <= fin
  ) {
    return /** @type {string} */ (fechaPrevia);
  }

  return esFechaValida(fin) ? fin : "";
}

/**
 * Id de DOM para la celda de un día.
 * @param {string} fecha
 * @returns {string}
 */
export function cellId(fecha) {
  return "mapa-dia-" + fecha;
}
