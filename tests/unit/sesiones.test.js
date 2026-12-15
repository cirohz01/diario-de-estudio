import test from "node:test";
import assert from "node:assert/strict";

import {
  sesionValida,
  minutosPorDia,
  calcularRacha,
  calcularMejorRacha,
  calcularMinutosSemana,
  calcularDiasMes,
  formatearMinutos,
  textoDias,
} from "../../src/lib/sesiones.js";

const HOY = "2026-12-04";

function sesion(extra) {
  return Object.assign(
    { id: "s1", fecha: HOY, tema: "Álgebra", minutos: 45, creadoEn: 1 },
    extra,
  );
}

test("sesionValida acepta sesiones completas y sin id", () => {
  assert.equal(sesionValida(sesion()), true);
  assert.equal(sesionValida(sesion({ id: undefined })), true);
  assert.equal(sesionValida(sesion({ minutos: 0.5 })), true);
});

test("sesionValida rechaza minutos no numéricos, no finitos, cero o negativos", () => {
  for (const minutos of ["45", null, undefined, 0, -1, NaN, Infinity, -Infinity]) {
    assert.equal(sesionValida(sesion({ minutos })), false, "minutos=" + String(minutos));
  }
});

test("sesionValida rechaza fechas inválidas y entradas que no son objetos", () => {
  for (const fecha of ["2026-02-30", "03/12/2026", "", null, undefined]) {
    assert.equal(sesionValida(sesion({ fecha })), false, String(fecha));
  }
  assert.equal(sesionValida(null), false);
  assert.equal(sesionValida(undefined), false);
  assert.equal(sesionValida([]), false);
  assert.equal(sesionValida("texto"), false);
  assert.equal(sesionValida(42), false);
});

test("minutosPorDia devuelve un Map vacío si las sesiones no son un array", () => {
  for (const entrada of [null, undefined, "texto", {}, 42]) {
    assert.equal(minutosPorDia(entrada, HOY).size, 0);
  }
});

test("minutosPorDia suma varias sesiones del mismo día", () => {
  const totales = minutosPorDia(
    [
      sesion({ id: "a", minutos: 30 }),
      sesion({ id: "b", minutos: 30 }),
      sesion({ id: "c", fecha: "2026-12-03", minutos: 10 }),
    ],
    HOY,
  );
  assert.equal(totales.get(HOY), 60);
  assert.equal(totales.get("2026-12-03"), 10);
  assert.equal(totales.size, 2);
});

test("minutosPorDia suma decimales sin redondear", () => {
  const totales = minutosPorDia(
    [sesion({ id: "a", minutos: 0.1 }), sesion({ id: "b", minutos: 0.2 })],
    HOY,
  );
  assert.equal(totales.get(HOY), 0.1 + 0.2);
});

test("minutosPorDia cuenta solo la primera aparición de un id", () => {
  const totales = minutosPorDia(
    [sesion({ id: "repetido", minutos: 30 }), sesion({ id: "repetido", minutos: 60 })],
    HOY,
  );
  assert.equal(totales.get(HOY), 30);
});

test("minutosPorDia no deja que un duplicado inválido oculte al válido", () => {
  const totales = minutosPorDia(
    [sesion({ id: "repetido", minutos: "no es un número" }), sesion({ id: "repetido", minutos: 20 })],
    HOY,
  );
  assert.equal(totales.get(HOY), 20);
});

test("minutosPorDia no deja que un duplicado futuro oculte al válido", () => {
  const totales = minutosPorDia(
    [sesion({ id: "repetido", fecha: "2026-12-31", minutos: 90 }), sesion({ id: "repetido", fecha: HOY, minutos: 25 })],
    HOY,
  );
  assert.equal(totales.get(HOY), 25);
  assert.equal(totales.has("2026-12-31"), false);
});

test("minutosPorDia conserva las entradas sin id utilizable", () => {
  const totales = minutosPorDia(
    [sesion({ id: undefined, minutos: 10 }), sesion({ id: undefined, minutos: 5 }), sesion({ id: null, minutos: 1 })],
    HOY,
  );
  assert.equal(totales.get(HOY), 16);
});

test("minutosPorDia excluye fechas futuras", () => {
  const totales = minutosPorDia([sesion({ id: "a", fecha: "2026-12-05", minutos: 40 })], HOY);
  assert.equal(totales.size, 0);
});

test("minutosPorDia incluye las sesiones anteriores al rango", () => {
  const totales = minutosPorDia([sesion({ id: "a", fecha: "2019-01-15", minutos: 40 })], HOY);
  assert.equal(totales.get("2019-01-15"), 40);
});

test("minutosPorDia ignora entradas corruptas y sigue con las buenas", () => {
  const totales = minutosPorDia(
    [
      null,
      "texto",
      [],
      { fecha: "2026-02-30", minutos: 10 },
      { fecha: HOY, minutos: "10" },
      { fecha: HOY, minutos: 0 },
      sesion({ id: "buena", minutos: 12 }),
    ],
    HOY,
  );
  assert.equal(totales.size, 1);
  assert.equal(totales.get(HOY), 12);
});

test("calcularMinutosSemana suma varias sesiones del mismo día", () => {
  assert.equal(calcularMinutosSemana([sesion({ id: "a", minutos: 30 }), sesion({ id: "b", minutos: 30 })], HOY), 60);
});

test("calcularMinutosSemana suma decimales sin redondear", () => {
  assert.equal(calcularMinutosSemana([sesion({ id: "a", minutos: 0.1 }), sesion({ id: "b", minutos: 0.2 })], HOY), 0.1 + 0.2);
});

test("calcularMinutosSemana cuenta el lunes y hoy, ambos incluidos", () => {
  const total = calcularMinutosSemana(
    [sesion({ id: "a", fecha: "2026-11-30", minutos: 15 }), sesion({ id: "b", fecha: "2026-12-03", minutos: 25 })],
    HOY,
  );
  assert.equal(total, 40);
});

test("calcularMinutosSemana no cuenta fechas futuras", () => {
  assert.equal(calcularMinutosSemana([sesion({ id: "a", fecha: "2026-12-05", minutos: 40 })], HOY), 0);
});

test("calcularMinutosSemana no cuenta sesiones anteriores al lunes", () => {
  assert.equal(calcularMinutosSemana([sesion({ id: "a", fecha: "2026-11-29", minutos: 100 })], HOY), 0);
});

test("calcularMinutosSemana ignora las fechas inválidas", () => {
  assert.equal(calcularMinutosSemana([sesion({ id: "a", fecha: "2026-02-30", minutos: 40 })], HOY), 0);
});

test("calcularMinutosSemana ignora minutos negativos, cero, no finitos o texto", () => {
  for (const minutos of [-5, 0, NaN, Infinity, -Infinity, "45"]) {
    assert.equal(calcularMinutosSemana([sesion({ id: "a", minutos })], HOY), 0, String(minutos));
  }
});

test("calcularMinutosSemana suma las entradas válidas e ignora el resto", () => {
  const total = calcularMinutosSemana(
    [
      null,
      "texto",
      sesion({ id: "a", minutos: -10 }),
      sesion({ id: "b", minutos: "no es un número" }),
      sesion({ id: "c", fecha: "2026-12-31", minutos: 50 }),
      sesion({ id: "d", fecha: "2026-11-20", minutos: 50 }),
      sesion({ id: "e", minutos: 12 }),
      sesion({ id: "f", fecha: "2026-12-01", minutos: 8 }),
    ],
    HOY,
  );
  assert.equal(total, 20);
});

test("calcularMinutosSemana suma todos los id duplicados", () => {
  const total = calcularMinutosSemana([sesion({ id: "repetido", minutos: 30 }), sesion({ id: "repetido", minutos: 60 })], HOY);
  assert.equal(total, 90);
});

test("calcularMinutosSemana devuelve 0 si hoy no es válido", () => {
  for (const today of ["2026-02-30", "", null]) {
    assert.equal(calcularMinutosSemana([sesion({ minutos: 30 })], /** @type {string} */ (today)), 0, String(today));
  }
});

test("calcularRacha devuelve 0 sin sesiones", () => {
  assert.equal(calcularRacha([], HOY), 0);
});

test("calcularRacha cuenta días consecutivos que terminan hoy", () => {
  const sesiones = [sesion({ id: "1", fecha: "2026-12-04" }), sesion({ id: "2", fecha: "2026-12-03" }), sesion({ id: "3", fecha: "2026-12-02" })];
  assert.equal(calcularRacha(sesiones, HOY), 3);
});

test("calcularRacha sigue viva desde ayer si hoy no hay sesión", () => {
  const sesiones = [sesion({ id: "1", fecha: "2026-12-03" }), sesion({ id: "2", fecha: "2026-12-02" })];
  assert.equal(calcularRacha(sesiones, HOY), 2);
});

test("calcularRacha se rompe si falta un día intermedio", () => {
  const sesiones = [sesion({ id: "1", fecha: "2026-12-04" }), sesion({ id: "2", fecha: "2026-12-02" })];
  assert.equal(calcularRacha(sesiones, HOY), 1);
});

test("calcularRacha no cuenta fechas futuras", () => {
  const sesiones = [sesion({ id: "1", fecha: "2026-12-05" }), sesion({ id: "2", fecha: "2026-12-04" })];
  assert.equal(calcularRacha(sesiones, HOY), 1);
});

test("calcularRacha cuenta varias sesiones del mismo día como un día", () => {
  const sesiones = [sesion({ id: "1", fecha: "2026-12-04", minutos: 10 }), sesion({ id: "2", fecha: "2026-12-04", minutos: 20 }), sesion({ id: "3", fecha: "2026-12-03", minutos: 5 })];
  assert.equal(calcularRacha(sesiones, HOY), 2);
});

test("calcularRacha ignora sesiones inválidas", () => {
  const sesiones = [null, sesion({ id: "1", fecha: "2026-12-04", minutos: -5 }), sesion({ id: "2", fecha: "2026-12-04", minutos: 30 })];
  assert.equal(calcularRacha(sesiones, HOY), 1);
});

test("calcularMejorRacha devuelve 0 sin sesiones", () => {
  assert.equal(calcularMejorRacha([], HOY), 0);
});

test("calcularMejorRacha devuelve la serie más larga del historial", () => {
  const sesiones = [sesion({ id: "1", fecha: "2026-11-01" }), sesion({ id: "2", fecha: "2026-11-02" }), sesion({ id: "3", fecha: "2026-11-03" }), sesion({ id: "4", fecha: "2026-12-04" })];
  assert.equal(calcularMejorRacha(sesiones, HOY), 3);
});

test("calcularMejorRacha incluye la racha en curso", () => {
  const sesiones = [sesion({ id: "1", fecha: "2026-12-02" }), sesion({ id: "2", fecha: "2026-12-03" }), sesion({ id: "3", fecha: "2026-12-04" })];
  assert.equal(calcularMejorRacha(sesiones, HOY), 3);
});

test("calcularMejorRacha no cuenta fechas futuras", () => {
  const sesiones = [sesion({ id: "1", fecha: "2026-12-04" }), sesion({ id: "2", fecha: "2026-12-05" }), sesion({ id: "3", fecha: "2026-12-06" })];
  assert.equal(calcularMejorRacha(sesiones, HOY), 1);
});

test("calcularDiasMes cuenta días únicos del mes hasta hoy", () => {
  const sesiones = [sesion({ id: "1", fecha: "2026-12-01" }), sesion({ id: "2", fecha: "2026-12-01" }), sesion({ id: "3", fecha: "2026-12-04" }), sesion({ id: "4", fecha: "2026-11-30" })];
  assert.equal(calcularDiasMes(sesiones, HOY), 2);
});

test("calcularDiasMes no cuenta fechas futuras ni inválidas", () => {
  const sesiones = [sesion({ id: "1", fecha: "2026-12-10" }), sesion({ id: "2", fecha: "2026-12-02", minutos: -1 }), sesion({ id: "3", fecha: "2026-12-02", minutos: 10 })];
  assert.equal(calcularDiasMes(sesiones, HOY), 1);
});

test("calcularDiasMes devuelve 0 sin sesiones", () => {
  assert.equal(calcularDiasMes([], HOY), 0);
});

test("formatearMinutos usa coma decimal y no muestra falsos ceros", () => {
  assert.equal(formatearMinutos(45), "45");
  assert.equal(formatearMinutos(0.5), "0,5");
  assert.equal(formatearMinutos(1.25), "1,25");
  assert.equal(formatearMinutos(0.1 + 0.2), "0,3");
  assert.equal(formatearMinutos(59.999), "60");
  assert.equal(formatearMinutos(0.001), "<0,01");
  assert.equal(formatearMinutos(0), "0");
  assert.equal(formatearMinutos(-5), "0");
  assert.equal(formatearMinutos(NaN), "0");
});

test("textoDias usa singular y plural", () => {
  assert.equal(textoDias(0), "0 días");
  assert.equal(textoDias(1), "1 día");
  assert.equal(textoDias(2), "2 días");
});

/* Casos nuevos T4 */

test("sesión futura no reserva id: una válida posterior con mismo id sí cuenta", () => {
  const totales = minutosPorDia([sesion({ id: "x", fecha: "2026-12-10", minutos: 30 }), sesion({ id: "x", fecha: "2026-12-03", minutos: 15 })], HOY);
  assert.equal(totales.get("2026-12-03"), 15);
  assert.equal(totales.has("2026-12-10"), false);
});

test("sesión inválida no reserva id: una válida posterior con mismo id sí cuenta", () => {
  const totales = minutosPorDia([sesion({ id: "x", minutos: NaN }), sesion({ id: "x", fecha: "2026-12-03", minutos: 15 })], HOY);
  assert.equal(totales.get("2026-12-03"), 15);
});

test("duplicados con distinto id suman (son sesiones distintas)", () => {
  const totales = minutosPorDia([sesion({ id: "a", fecha: "2026-12-04", minutos: 10 }), sesion({ id: "b", fecha: "2026-12-04", minutos: 20 })], HOY);
  assert.equal(totales.get("2026-12-04"), 30);
});

test("minutos 0, negativos, NaN e infinitos se rechazan", () => {
  for (const minutos of [0, -1, -100, NaN, Infinity, -Infinity]) {
    assert.equal(sesionValida(sesion({ minutos })), false, String(minutos));
  }
  const totales = minutosPorDia([0, -1, NaN, Infinity].map((minutos, i) => sesion({ id: String(i), minutos })), HOY);
  assert.equal(totales.size, 0);
});

test("calcularRacha cruza cambio de mes y año", () => {
  const sesiones = [sesion({ id: "1", fecha: "2026-01-01" }), sesion({ id: "2", fecha: "2025-12-31" }), sesion({ id: "3", fecha: "2025-12-30" })];
  assert.equal(calcularRacha(sesiones, "2026-01-01"), 3);
});

test("calcularRacha cruza año bisiesto", () => {
  const sesiones = [sesion({ id: "1", fecha: "2024-03-01" }), sesion({ id: "2", fecha: "2024-02-29" }), sesion({ id: "3", fecha: "2024-02-28" })];
  assert.equal(calcularRacha(sesiones, "2024-03-01"), 3);
});

test("calcularMinutosSemana cruza cambio de mes (semana a caballo)", () => {
  const hoy = "2026-04-01";
  const total = calcularMinutosSemana(
    [
      sesion({ id: "1", fecha: "2026-03-30", minutos: 10 }),
      sesion({ id: "2", fecha: "2026-03-31", minutos: 20 }),
      sesion({ id: "3", fecha: "2026-04-01", minutos: 30 }),
      sesion({ id: "4", fecha: "2026-03-29", minutos: 99 }),
    ],
    hoy,
  );
  assert.equal(total, 60);
});

test("calcularDiasMes cuenta bien en año bisiesto", () => {
  const sesiones = [sesion({ id: "1", fecha: "2024-02-29", minutos: 10 }), sesion({ id: "2", fecha: "2024-02-28", minutos: 10 })];
  assert.equal(calcularDiasMes(sesiones, "2024-02-29"), 2);
});
