import test from "node:test";
import assert from "node:assert/strict";

import {
  esFechaValida,
  parseFechaLocal,
  sumarDias,
  diaAnterior,
  inicioSemana,
  inicioRangoMapa,
  construirSemanas,
  diferenciaEnDias,
  diaDeLaSemana,
  formatearFechaLocal,
} from "../../src/lib/fechas.js";

/* ---------------------------------------------------------------------------
   Fechas válidas
   --------------------------------------------------------------------------- */

test("esFechaValida acepta fechas reales", () => {
  assert.equal(esFechaValida("2026-12-04"), true);
  assert.equal(esFechaValida("2024-02-29"), true);
  assert.equal(esFechaValida("2026-01-01"), true);
  assert.equal(esFechaValida("2026-12-31"), true);
});

test("esFechaValida rechaza fechas imposibles o mal formadas", () => {
  const invalidas = [
    "2026-02-30",
    "2025-02-29",
    "2026-13-01",
    "2026-00-10",
    "2026-12-00",
    "2026-12-32",
    "03/12/2026",
    "2026-2-3",
    "",
    null,
    undefined,
    20261204,
  ];

  for (const valor of invalidas) {
    assert.equal(esFechaValida(valor), false, String(valor));
  }
});

test("parseFechaLocal devuelve la fecha local y null si no es válida", () => {
  const fecha = parseFechaLocal("2026-12-04");
  assert.notEqual(fecha, null);
  assert.equal(fecha.getFullYear(), 2026);
  assert.equal(fecha.getMonth(), 11);
  assert.equal(fecha.getDate(), 4);

  assert.equal(parseFechaLocal("2026-02-30"), null);
  assert.equal(parseFechaLocal("03/12/2026"), null);
});

test("formatearFechaLocal construye AAAA-MM-DD con ceros", () => {
  assert.equal(formatearFechaLocal(new Date(2026, 0, 5)), "2026-01-05");
  assert.equal(formatearFechaLocal(new Date(2026, 11, 31)), "2026-12-31");
});

/* ---------------------------------------------------------------------------
   Sumar y restar días
   --------------------------------------------------------------------------- */

test("sumarDias suma y resta días cruzando mes, año y bisiesto", () => {
  assert.equal(sumarDias("2026-12-04", 1), "2026-12-05");
  assert.equal(sumarDias("2026-12-04", -1), "2026-12-03");
  assert.equal(sumarDias("2026-12-04", 0), "2026-12-04");
  assert.equal(sumarDias("2026-12-31", 1), "2027-01-01");
  assert.equal(sumarDias("2026-01-01", -1), "2025-12-31");
  assert.equal(sumarDias("2024-02-28", 1), "2024-02-29");
  assert.equal(sumarDias("2024-02-29", 1), "2024-03-01");
  assert.equal(sumarDias("2025-02-28", 1), "2025-03-01");
});

test("sumarDias no salta de día en el cambio de hora", () => {
  // Últimos domingos de marzo y octubre en España (cambio de hora).
  assert.equal(sumarDias("2026-03-28", 1), "2026-03-29");
  assert.equal(sumarDias("2026-10-24", 1), "2026-10-25");
  assert.equal(sumarDias("2026-03-29", -1), "2026-03-28");
  assert.equal(sumarDias("2026-10-25", -1), "2026-10-24");
});

test("diaAnterior devuelve el día anterior", () => {
  assert.equal(diaAnterior("2026-03-01"), "2026-02-28");
  assert.equal(diaAnterior("2024-03-01"), "2024-02-29");
});

/* ---------------------------------------------------------------------------
   Rango de 52 semanas
   --------------------------------------------------------------------------- */

test("inicioRangoMapa devuelve el lunes de 51 semanas antes", () => {
  assert.equal(inicioRangoMapa("2026-12-04"), "2025-12-08");
  assert.equal(inicioRangoMapa("2026-11-30"), "2025-12-08");
  assert.equal(inicioRangoMapa("2026-12-06"), "2025-12-08");
  assert.equal(inicioRangoMapa("2026-12-07"), "2025-12-15");
  assert.equal(inicioRangoMapa("2024-03-01"), "2023-03-06");
});

test("inicioRangoMapa devuelve cadena vacía si hoy no es válido", () => {
  assert.equal(inicioRangoMapa("2026-02-30"), "");
  assert.equal(inicioRangoMapa(""), "");
});

test("inicioSemana devuelve el lunes de la semana", () => {
  assert.equal(inicioSemana("2026-11-30"), "2026-11-30");
  assert.equal(inicioSemana("2026-12-02"), "2026-11-30");
  assert.equal(inicioSemana("2026-12-06"), "2026-11-30");
  assert.equal(inicioSemana("2026-11-29"), "2026-11-23");
});

test("inicioSemana devuelve cadena vacía si la fecha no es válida", () => {
  for (const fecha of ["2026-02-30", "", null]) {
    assert.equal(inicioSemana(/** @type {string} */ (fecha)), "", String(fecha));
  }
});

test("construirSemanas devuelve 52 semanas de lunes a domingo", () => {
  const semanas = construirSemanas("2026-12-04");
  assert.equal(semanas.length, 52);
  assert.equal(semanas[0][0], "2025-12-08");
  assert.equal(semanas[51][semanas[51].length - 1], "2026-12-04");
  assert.equal(semanas[51].length, 5);
  assert.equal(
    semanas.reduce((total, semana) => total + semana.length, 0),
    362,
  );

  for (const semana of semanas) {
    assert.ok(semana.length >= 1 && semana.length <= 7);
    assert.equal(parseFechaLocal(semana[0]).getDay(), 1);
  }

  const dias = semanas.flat();
  for (let i = 1; i < dias.length; i += 1) {
    assert.equal(sumarDias(dias[i - 1], 1), dias[i]);
  }
  assert.equal(dias[dias.length - 1], "2026-12-04");
});

test("construirSemanas corta la última semana en hoy", () => {
  const lunes = construirSemanas("2026-11-30");
  assert.equal(lunes[51].length, 1);
  assert.equal(lunes[51][0], "2026-11-30");

  const domingo = construirSemanas("2026-12-06");
  assert.equal(domingo[51].length, 7);
  assert.equal(domingo[51][6], "2026-12-06");
});

test("construirSemanas mantiene el rango en año bisiesto", () => {
  const semanas = construirSemanas("2024-03-01");
  const dias = semanas.flat();

  assert.equal(semanas.length, 52);
  assert.equal(dias[0], "2023-03-06");
  assert.equal(dias[dias.length - 1], "2024-03-01");
  assert.ok(dias.includes("2024-02-29"));
});

test("construirSemanas devuelve un array vacío si hoy no es válido", () => {
  assert.equal(construirSemanas("2026-02-30").length, 0);
});

/* ---------------------------------------------------------------------------
   Casos nuevos de T4 (fechas)
   --------------------------------------------------------------------------- */

test("sumarDias cruza cambio de mes y de año", () => {
  assert.equal(sumarDias("2026-01-31", 1), "2026-02-01");
  assert.equal(sumarDias("2026-02-01", -1), "2026-01-31");
  assert.equal(sumarDias("2025-12-31", 1), "2026-01-01");
  assert.equal(sumarDias("2026-01-01", -1), "2025-12-31");
});

test("sumarDias maneja año bisiesto completo", () => {
  assert.equal(sumarDias("2024-02-28", 1), "2024-02-29");
  assert.equal(sumarDias("2024-02-29", 1), "2024-03-01");
  assert.equal(sumarDias("2024-03-01", -1), "2024-02-29");
  assert.equal(sumarDias("2023-02-28", 1), "2023-03-01"); // no bisiesto
});

test("diferenciaEnDias calcula distancia en días calendario", () => {
  assert.equal(diferenciaEnDias("2026-12-04", "2026-12-04"), 0);
  assert.equal(diferenciaEnDias("2026-12-04", "2026-12-05"), 1);
  assert.equal(diferenciaEnDias("2026-12-05", "2026-12-04"), -1);
  assert.equal(diferenciaEnDias("2026-12-31", "2027-01-01"), 1);
  assert.equal(diferenciaEnDias("2024-02-28", "2024-03-01"), 2);
});

test("diaDeLaSemana devuelve el día local correcto", () => {
  assert.equal(diaDeLaSemana("2026-12-07"), 1); // lunes
  assert.equal(diaDeLaSemana("2026-12-06"), 0); // domingo
  assert.equal(diaDeLaSemana("2026-12-04"), 5); // viernes
  assert.ok(Number.isNaN(diaDeLaSemana("no-fecha")));
});
