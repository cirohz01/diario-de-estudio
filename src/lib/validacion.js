/**
 * Validación compartida de datos de una sesión nueva (RF-7).
 *
 * Sin DOM ni red. Devuelve un objeto de errores por campo; si está vacío,
 * los datos son válidos.
 *
 * @module validacion
 */

import { esFechaValida } from "./fechas.js";

/**
 * @typedef {{ fecha?: string, tema?: string, minutos?: string }} ErroresSesion
 */

/**
 * Valida los datos para crear una sesión nueva.
 *
 * Reglas (RF-7):
 * - fecha: fecha real "AAAA-MM-DD" (pasada o futura; la futura se guarda pero no suma).
 * - tema: al menos un carácter no espacio tras recortar.
 * - minutos: número finito mayor que 0 (se aceptan decimales).
 *
 * @param {unknown} datos
 * @returns {ErroresSesion}
 */
export function validarSesionNueva(datos) {
  /** @type {ErroresSesion} */
  const errores = {};

  if (datos === null || typeof datos !== "object" || Array.isArray(datos)) {
    return {
      fecha: "La fecha no es válida.",
      tema: "El tema no puede estar vacío.",
      minutos: "Los minutos deben ser un número mayor que 0.",
    };
  }

  const d = /** @type {Record<string, unknown>} */ (datos);

  // Fecha: texto con formato real AAAA-MM-DD.
  if (!esFechaValida(d.fecha)) {
    errores.fecha = "La fecha no es válida. Usa el formato AAAA-MM-DD.";
  }

  // Tema: debe tener contenido tras recortar espacios.
  const tema = typeof d.tema === "string" ? d.tema.trim() : "";
  if (tema === "") {
    errores.tema = "El tema no puede estar vacío.";
  }

  // Minutos: número finito > 0.
  const minutos = d.minutos;
  const esNumeroValido =
    typeof minutos === "number" && Number.isFinite(minutos) && minutos > 0;

  if (!esNumeroValido) {
    errores.minutos = "Los minutos deben ser un número mayor que 0.";
  }

  return errores;
}

/**
 * Indica si el resultado de validarSesionNueva no tiene errores.
 * @param {ErroresSesion} errores
 * @returns {boolean}
 */
export function sesionNuevaEsValida(errores) {
  return Object.keys(errores).length === 0;
}
