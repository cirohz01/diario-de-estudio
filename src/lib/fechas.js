/**
 * Utilidades de fechas locales para el Diario de Estudio.
 *
 * Todas las fechas se manejan como texto "AAAA-MM-DD" en la zona horaria
 * local del usuario. Nunca se usa UTC para calcular el día.
 *
 * @module fechas
 */

/**
 * Convierte un objeto Date local en texto "AAAA-MM-DD".
 * @param {Date} fecha
 * @returns {string}
 */
export function formatearFechaLocal(fecha) {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${anio}-${mes}-${dia}`;
}

/**
 * Comprueba que el texto sea una fecha real en formato "AAAA-MM-DD".
 * @param {unknown} texto
 * @returns {boolean}
 */
export function esFechaValida(texto) {
  if (typeof texto !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    return false;
  }

  const [anioTexto, mesTexto, diaTexto] = texto.split("-");
  const anio = Number(anioTexto);
  const mes = Number(mesTexto);
  const dia = Number(diaTexto);

  // Se construye en hora local para comprobar que la fecha existe de verdad.
  const fecha = new Date(anio, mes - 1, dia);

  return (
    fecha.getFullYear() === anio &&
    fecha.getMonth() === mes - 1 &&
    fecha.getDate() === dia
  );
}

/**
 * Convierte "AAAA-MM-DD" en un Date local a medianoche.
 * Devuelve null si la fecha no es válida.
 * @param {unknown} texto
 * @returns {Date | null}
 */
export function parseFechaLocal(texto) {
  if (!esFechaValida(texto)) {
    return null;
  }

  const [anio, mes, dia] = /** @type {string} */ (texto).split("-").map(Number);
  return new Date(anio, mes - 1, dia);
}

/**
 * Suma (o resta) días a una fecha local "AAAA-MM-DD".
 * Usa setDate para cruzar bien meses, años y cambios de hora.
 * Devuelve "" si la fecha de entrada no es válida.
 * @param {string} fechaTexto
 * @param {number} dias
 * @returns {string}
 */
export function sumarDias(fechaTexto, dias) {
  const fecha = parseFechaLocal(fechaTexto);

  if (fecha === null) {
    return "";
  }

  fecha.setDate(fecha.getDate() + dias);
  return formatearFechaLocal(fecha);
}

/**
 * Devuelve el día anterior a una fecha "AAAA-MM-DD".
 * @param {string} fechaTexto
 * @returns {string}
 */
export function diaAnterior(fechaTexto) {
  return sumarDias(fechaTexto, -1);
}

/**
 * Diferencia en días calendario entre dos fechas "AAAA-MM-DD" (hasta - desde).
 * Devuelve NaN si alguna fecha no es válida.
 * @param {string} desde
 * @param {string} hasta
 * @returns {number}
 */
export function diferenciaEnDias(desde, hasta) {
  const a = parseFechaLocal(desde);
  const b = parseFechaLocal(hasta);

  if (a === null || b === null) {
    return NaN;
  }

  // Comparación por campos locales: evita depender de milisegundos UTC.
  // Avanzamos desde la menor hacia la mayor contando días.
  if (desde === hasta) {
    return 0;
  }

  const paso = desde < hasta ? 1 : -1;
  let actual = desde;
  let cuenta = 0;

  while (actual !== hasta) {
    actual = sumarDias(actual, paso);
    cuenta += paso;

    // Paracaídas ante un caso imposible, por seguridad.
    if (actual === "" || Math.abs(cuenta) > 370000) {
      return NaN;
    }
  }

  return cuenta;
}

/**
 * Día de la semana de una fecha local.
 * Devuelve 0=domingo, 1=lunes, ..., 6=sábado, como Date.getDay().
 * Devuelve NaN si la fecha no es válida.
 * @param {string} fechaTexto
 * @returns {number}
 */
export function diaDeLaSemana(fechaTexto) {
  const fecha = parseFechaLocal(fechaTexto);
  if (fecha === null) {
    return NaN;
  }
  return fecha.getDay();
}

/**
 * Lunes de la semana de la fecha dada (semana local, lunes a domingo).
 * Devuelve "" si la fecha no es válida.
 * @param {string} hoy
 * @returns {string}
 */
export function inicioSemana(hoy) {
  const fecha = parseFechaLocal(hoy);

  if (fecha === null) {
    return "";
  }

  // getDay(): 0 domingo, 1 lunes... 6 sábado.
  // Queremos que el lunes sea el inicio (desplazamiento 0).
  const diasDesdeElLunes = (fecha.getDay() + 6) % 7;
  fecha.setDate(fecha.getDate() - diasDesdeElLunes);
  return formatearFechaLocal(fecha);
}

/**
 * Lunes de la semana de "hoy" menos 51 semanas: inicio del mapa de 52 semanas.
 * Devuelve "" si la fecha no es válida.
 * @param {string} hoy
 * @returns {string}
 */
export function inicioRangoMapa(hoy) {
  const fecha = parseFechaLocal(hoy);

  if (fecha === null) {
    return "";
  }

  const diasDesdeElLunes = (fecha.getDay() + 6) % 7;
  fecha.setDate(fecha.getDate() - diasDesdeElLunes - 51 * 7);
  return formatearFechaLocal(fecha);
}

/**
 * Construye 52 semanas (lunes a domingo) terminando en la semana de "hoy".
 * La última semana se corta en "hoy" (no incluye días futuros).
 * Devuelve [] si la fecha no es válida.
 * @param {string} hoy
 * @returns {string[][]}
 */
export function construirSemanas(hoy) {
  const inicio = inicioRangoMapa(hoy);
  const fecha = parseFechaLocal(inicio);

  if (fecha === null) {
    return [];
  }

  /** @type {string[][]} */
  const semanas = [];

  for (let semana = 0; semana < 52; semana += 1) {
    /** @type {string[]} */
    const dias = [];

    for (let dia = 0; dia < 7; dia += 1) {
      const texto = formatearFechaLocal(fecha);

      if (texto <= hoy) {
        dias.push(texto);
      }

      fecha.setDate(fecha.getDate() + 1);
    }

    semanas.push(dias);
  }

  return semanas;
}
