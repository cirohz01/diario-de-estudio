// Rendimiento de la lógica pura con 10 000 sesiones (RNF-3).
// Umbral generoso: en un equipo normal tarda ~300 ms; el tope evita tests
// frágiles en CI sin dejar de detectar una regresión de orden de magnitud.

import test from "node:test";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";

import {
  calcularRacha,
  calcularMejorRacha,
  calcularMinutosSemana,
  calcularDiasMes,
} from "../../src/lib/sesiones.js";
import { construirMapa } from "../../src/lib/mapa.js";
import { sumarDias } from "../../src/lib/fechas.js";

const HOY = "2026-12-12";
const UMBRAL_MS = 2_000;

function sesionesSinteticas(cantidad) {
  const sesiones = [];
  for (let i = 0; i < cantidad; i += 1) {
    sesiones.push({
      id: `s-${i}`,
      fecha: sumarDias(HOY, -(i % 1095)),
      tema: `Sesión ${i}`,
      minutos: 5 + (i % 116),
    });
  }
  // Algunas futuras: se guardan, pero no suman.
  for (let i = 1; i <= 10; i += 1) {
    sesiones.push({
      id: `futura-${i}`,
      fecha: sumarDias(HOY, i),
      tema: `Futura ${i}`,
      minutos: 10 + i,
    });
  }
  return sesiones;
}

test("10 000 sesiones caben en el presupuesto de cálculo (RNF-3)", () => {
  const sesiones = sesionesSinteticas(10_000);
  assert.equal(sesiones.length, 10_010);

  const calculos = [
    ["calcularRacha", () => calcularRacha(sesiones, HOY)],
    ["calcularMejorRacha", () => calcularMejorRacha(sesiones, HOY)],
    ["calcularMinutosSemana", () => calcularMinutosSemana(sesiones, HOY)],
    ["calcularDiasMes", () => calcularDiasMes(sesiones, HOY)],
    ["construirMapa", () => construirMapa(sesiones, HOY)],
  ];

  let total = 0;
  for (const [nombre, fn] of calculos) {
    const inicio = performance.now();
    fn();
    const ms = performance.now() - inicio;
    total += ms;
    assert.ok(
      ms < UMBRAL_MS,
      `${nombre} tardó ${ms.toFixed(0)} ms con 10 000 sesiones`,
    );
  }

  assert.ok(
    total < UMBRAL_MS,
    `los cálculos sumaron ${total.toFixed(0)} ms con 10 000 sesiones`,
  );
});

test("los cálculos con 10 000 sesiones dan resultados coherentes", () => {
  const sesiones = sesionesSinteticas(10_000);

  // Hay sesión todos los días desde hoy hacia atrás (aunque varias por día).
  assert.equal(calcularRacha(sesiones, HOY), 1095);
  assert.ok(calcularMejorRacha(sesiones, HOY) >= 1095);
  assert.ok(calcularMinutosSemana(sesiones, HOY) > 0);
  assert.ok(calcularDiasMes(sesiones, HOY) > 0);

  const mapa = construirMapa(sesiones, HOY);
  assert.equal(mapa.weeks.length, 52);
  assert.equal(mapa.end, HOY);
  assert.equal(mapa.hasAnyValidSession, true);
});
