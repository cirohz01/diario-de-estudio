import test from "node:test";
import assert from "node:assert/strict";

import {
  nivelPorMinutos,
  construirMapa,
  etiquetasMes,
  fechaLegible,
  formatDayInfo,
  formatDayLabel,
  moverDia,
  cellId,
  elegirDiaActivo,
} from "../../src/lib/mapa.js";
import { construirSemanas } from "../../src/lib/fechas.js";

const HOY = "2026-12-04";

function sesion(extra) {
  return Object.assign({ id: "s1", fecha: HOY, tema: "Álgebra", minutos: 45, creadoEn: 1 }, extra);
}

test("nivelPorMinutos aplica los cinco tramos fijos", () => {
  assert.equal(nivelPorMinutos(0.5), 1);
  assert.equal(nivelPorMinutos(1), 1);
  assert.equal(nivelPorMinutos(14), 1);
  assert.equal(nivelPorMinutos(14.999), 1);
  assert.equal(nivelPorMinutos(15), 2);
  assert.equal(nivelPorMinutos(29), 2);
  assert.equal(nivelPorMinutos(29.999), 2);
  assert.equal(nivelPorMinutos(30), 3);
  assert.equal(nivelPorMinutos(59), 3);
  assert.equal(nivelPorMinutos(59.999), 3);
  assert.equal(nivelPorMinutos(60), 4);
  assert.equal(nivelPorMinutos(1000), 4);
});

test("nivelPorMinutos devuelve 0 sin minutos o con valores no válidos", () => {
  for (const valor of [0, -1, NaN, Infinity, -Infinity, "30", null, undefined]) {
    assert.equal(nivelPorMinutos(valor), 0, String(valor));
  }
});

test("construirMapa devuelve una estructura vacía si hoy no es válido", () => {
  const mapa = construirMapa([sesion()], "2026-02-30");
  assert.equal(mapa.start, "");
  assert.equal(mapa.end, "");
  assert.equal(mapa.weeks.length, 0);
  assert.equal(mapa.hasAnyValidSession, false);
  assert.equal(mapa.hasDataInRange, false);
});

test("construirMapa devuelve una estructura vacía si las sesiones no son array", () => {
  const mapa = construirMapa("texto", HOY);
  assert.equal(mapa.weeks.length, 0);
  assert.equal(mapa.hasAnyValidSession, false);
  assert.equal(mapa.hasDataInRange, false);
});

test("construirMapa pinta 52 semanas y termina hoy", () => {
  const mapa = construirMapa([], HOY);
  assert.equal(mapa.start, "2025-12-08");
  assert.equal(mapa.end, HOY);
  assert.equal(mapa.weeks.length, 52);
  assert.equal(mapa.weeks[0].length, 7);
  const ultima = mapa.weeks[51];
  assert.equal(ultima[ultima.length - 1].fecha, HOY);
  assert.equal(mapa.weeks.flat().length, 362);
  for (const celda of mapa.weeks.flat()) {
    assert.equal(typeof celda.fecha, "string");
    assert.equal(typeof celda.minutos, "number");
    assert.ok(celda.nivel >= 0 && celda.nivel <= 4);
  }
});

test("construirMapa sin sesiones deja todo a nivel 0", () => {
  const mapa = construirMapa([], HOY);
  assert.equal(mapa.hasAnyValidSession, false);
  assert.equal(mapa.hasDataInRange, false);
  assert.ok(mapa.weeks.flat().every((celda) => celda.nivel === 0));
  assert.ok(mapa.weeks.flat().every((celda) => celda.minutos === 0));
});

test("construirMapa enciende el día de hoy", () => {
  const mapa = construirMapa([sesion({ minutos: 45 })], HOY);
  const celdas = mapa.weeks.flat();
  const hoy = celdas.find((celda) => celda.fecha === HOY);
  assert.equal(hoy.minutos, 45);
  assert.equal(hoy.nivel, 3);
  assert.equal(mapa.hasAnyValidSession, true);
  assert.equal(mapa.hasDataInRange, true);
  assert.equal(celdas.filter((celda) => celda.minutos > 0).length, 1);
});

test("construirMapa suma varias sesiones del mismo día y decide con el total", () => {
  const mapa = construirMapa([sesion({ id: "a", minutos: 30 }), sesion({ id: "b", minutos: 30 })], HOY);
  const hoy = mapa.weeks.flat().find((celda) => celda.fecha === HOY);
  assert.equal(hoy.minutos, 60);
  assert.equal(hoy.nivel, 4);
});

test("construirMapa pinta un total entre 0 y 1 como nivel 1", () => {
  const mapa = construirMapa([sesion({ minutos: 0.5 })], HOY);
  const hoy = mapa.weeks.flat().find((celda) => celda.fecha === HOY);
  assert.equal(hoy.minutos, 0.5);
  assert.equal(hoy.nivel, 1);
});

test("construirMapa pinta una sesión de hace meses dentro del rango", () => {
  const mapa = construirMapa([sesion({ id: "a", fecha: "2026-06-15", minutos: 10 })], HOY);
  const celda = mapa.weeks.flat().find((dia) => dia.fecha === "2026-06-15");
  assert.equal(celda.minutos, 10);
  assert.equal(celda.nivel, 1);
  assert.equal(mapa.hasDataInRange, true);
});

test("construirMapa no pinta sesiones anteriores al rango ni futuras", () => {
  const anterior = construirMapa([sesion({ id: "a", fecha: "2020-01-01", minutos: 30 })], HOY);
  const futura = construirMapa([sesion({ id: "a", fecha: "2026-12-31", minutos: 30 })], HOY);
  assert.equal(anterior.hasAnyValidSession, true);
  assert.equal(anterior.hasDataInRange, false);
  assert.ok(anterior.weeks.flat().every((celda) => celda.minutos === 0));
  assert.equal(futura.hasAnyValidSession, true);
  assert.equal(futura.hasDataInRange, false);
  assert.ok(futura.weeks.flat().every((celda) => celda.minutos === 0));
});

test("construirMapa cuenta como válida una sesión antigua aunque no se pinte", () => {
  const mapa = construirMapa([sesion({ id: "a", fecha: "2020-01-01", minutos: 30 }), { fecha: HOY, minutos: "no" }], HOY);
  assert.equal(mapa.hasAnyValidSession, true);
  assert.equal(mapa.hasDataInRange, false);
});

test("etiquetasMes etiqueta la primera columna con el mes de inicio", () => {
  const etiquetas = etiquetasMes(construirSemanas(HOY));
  assert.equal(etiquetas.length, 52);
  assert.equal(etiquetas[0], "dic");
});

test("etiquetasMes pone la etiqueta en la columna que contiene el día 1", () => {
  const etiquetas = etiquetasMes(construirSemanas(HOY));
  assert.equal(etiquetas[3], "ene");
});

test("etiquetasMes desplaza la etiqueta si el día 1 choca con la primera columna", () => {
  const semanas = construirSemanas("2026-12-25");
  const etiquetas = etiquetasMes(semanas);
  assert.equal(semanas[0][0], "2025-12-29");
  assert.equal(etiquetas[0], "dic");
  assert.equal(etiquetas[1], "ene");
});

test("etiquetasMes usa 'sept' y cubre diciembre y enero", () => {
  const etiquetas = etiquetasMes(construirSemanas(HOY));
  assert.ok(etiquetas.includes("sept"));
  assert.ok(etiquetas.includes("dic"));
  assert.ok(etiquetas.includes("ene"));
});

test("etiquetasMes mantiene febrero en año bisiesto", () => {
  const etiquetas = etiquetasMes(construirSemanas("2024-03-01"));
  assert.ok(etiquetas.includes("feb"));
  assert.ok(etiquetas.includes("mar"));
});

test("etiquetasMes nunca pone dos etiquetas en la misma columna", () => {
  for (const dia of ["2026-12-04", "2026-12-28", "2024-03-01", "2027-01-01"]) {
    const etiquetas = etiquetasMes(construirSemanas(dia));
    assert.equal(etiquetas.length, 52);
    for (const etiqueta of etiquetas) {
      assert.ok(etiqueta === null || typeof etiqueta === "string");
    }
  }
});

test("etiquetasMes acepta las celdas que devuelve construirMapa", () => {
  const etiquetas = etiquetasMes(construirMapa([], HOY).weeks);
  assert.equal(etiquetas[0], "dic");
  assert.equal(etiquetas[3], "ene");
});

test("etiquetasMes devuelve 52 huecos si no hay semanas", () => {
  const etiquetas = etiquetasMes([]);
  assert.equal(etiquetas.length, 52);
  assert.ok(etiquetas.every((etiqueta) => etiqueta === null));
});

test("formatDayInfo produce el texto exacto de la franja", () => {
  assert.equal(formatDayInfo("2026-12-03", 45), "Jueves, 3 de diciembre de 2026 · 45 min");
  assert.equal(formatDayInfo("2026-12-03", 0), "Jueves, 3 de diciembre de 2026 · Sin sesiones");
  assert.equal(formatDayInfo("2026-12-03", 0.5), "Jueves, 3 de diciembre de 2026 · 0,5 min");
});

test("formatDayLabel describe la celda para lectores de pantalla", () => {
  assert.equal(formatDayLabel("2026-12-03", 45), "Jueves, 3 de diciembre de 2026 · 45 min");
  assert.equal(formatDayLabel("2026-12-03", 0), "Jueves, 3 de diciembre de 2026 · Sin sesiones");
});

test("moverDia suma y resta días", () => {
  const inicio = "2025-12-08";
  const fin = "2026-12-04";
  assert.equal(moverDia("2026-12-03", 1, inicio, fin), "2026-12-04");
  assert.equal(moverDia("2026-12-03", -1, inicio, fin), "2026-12-02");
  assert.equal(moverDia("2026-12-03", -7, inicio, fin), "2026-11-26");
  assert.equal(moverDia("2026-11-20", 7, inicio, fin), "2026-11-27");
});

test("moverDia recorta al rango del mapa", () => {
  const inicio = "2025-12-08";
  const fin = "2026-12-04";
  assert.equal(moverDia(fin, 1, inicio, fin), fin);
  assert.equal(moverDia(inicio, -1, inicio, fin), inicio);
  assert.equal(moverDia(inicio, -7, inicio, fin), inicio);
  assert.equal(moverDia(fin, 7, inicio, fin), fin);
});

test("moverDia cruza mes, año y 29 de febrero", () => {
  assert.equal(moverDia("2026-12-31", 1, "2026-01-01", "2027-12-31"), "2027-01-01");
  assert.equal(moverDia("2027-01-01", -1, "2026-01-01", "2027-12-31"), "2026-12-31");
  assert.equal(moverDia("2024-02-28", 1, "2024-01-01", "2024-12-31"), "2024-02-29");
  assert.equal(moverDia("2024-02-29", 1, "2024-01-01", "2024-12-31"), "2024-03-01");
});

test("moverDia devuelve cadena vacía si la fecha no es válida", () => {
  assert.equal(moverDia("2026-02-30", 1, "2026-01-01", "2026-12-31"), "");
});

test("cellId construye el id de la celda", () => {
  assert.equal(cellId("2026-12-04"), "mapa-dia-2026-12-04");
});

test("fechaLegible devuelve texto legible en español", () => {
  assert.equal(fechaLegible("2026-12-03"), "Jueves, 3 de diciembre de 2026");
  assert.equal(fechaLegible("nope"), "");
});

/* Casos nuevos T4 */

test("sesión futura no reserva id en el mapa (una válida posterior con mismo id sí pinta)", () => {
  const mapa = construirMapa(
    [sesion({ id: "x", fecha: "2026-12-10", minutos: 90 }), sesion({ id: "x", fecha: "2026-12-03", minutos: 25 })],
    HOY,
  );
  const celda = mapa.weeks.flat().find((d) => d.fecha === "2026-12-03");
  assert.equal(celda.minutos, 25);
  assert.ok(mapa.weeks.flat().every((d) => d.fecha !== "2026-12-10" || d.minutos === 0));
});

test("construirMapa mantiene el orden validar -> futura -> deduplicar con mezcla de casos", () => {
  const mapa = construirMapa(
    [
      sesion({ id: "a", minutos: -1 }),
      sesion({ id: "a", minutos: 10 }),
      sesion({ id: "b", fecha: "2026-12-10", minutos: 10 }),
      sesion({ id: "b", fecha: "2026-12-02", minutos: 5 }),
    ],
    HOY,
  );
  const totales = new Map(mapa.weeks.flat().map((c) => [c.fecha, c.minutos]));
  assert.equal(totales.get(HOY), 10);
  assert.equal(totales.get("2026-12-02"), 5);
});

const INICIO = "2025-12-15";

test("elegirDiaActivo conserva el día previo si sigue dentro del mapa", () => {
  assert.equal(elegirDiaActivo("2026-11-20", INICIO, HOY), "2026-11-20");
  assert.equal(elegirDiaActivo(HOY, INICIO, HOY), HOY);
  assert.equal(elegirDiaActivo(INICIO, INICIO, HOY), INICIO);
});

test("elegirDiaActivo usa el último día si el previo no está en el rango", () => {
  assert.equal(elegirDiaActivo("2025-12-14", INICIO, HOY), HOY);
  assert.equal(elegirDiaActivo("2026-12-05", INICIO, HOY), HOY);
  for (const previo of [null, undefined, "", "2026-02-30", "ayer"]) {
    assert.equal(elegirDiaActivo(previo, INICIO, HOY), HOY, String(previo));
  }
});

test("elegirDiaActivo devuelve cadena vacía si el fin no es una fecha", () => {
  assert.equal(elegirDiaActivo(HOY, INICIO, ""), "");
  assert.equal(elegirDiaActivo(HOY, INICIO, "2026-02-30"), "");
});
