import test from "node:test";
import assert from "node:assert/strict";

import {
  OBJETIVO_MINIMO,
  OBJETIVO_MAXIMO,
  objetivoValido,
  parsearObjetivo,
  parsearObjetivoGuardado,
  calcularPorcentaje,
  objetivoCumplido,
} from "../../src/lib/objetivo.js";

test("parsearObjetivo acepta enteros y normaliza ceros a la izquierda", () => {
  for (const texto of ["300", "0300"]) {
    const resultado = parsearObjetivo(texto);
    assert.equal(resultado, 300, texto);
  }
  assert.equal(parsearObjetivo(" 300 "), 300);
  assert.equal(parsearObjetivo("10080"), 10080);
});

test("parsearObjetivo rechaza fuera de rango, decimales, signos, letras y espacios internos", () => {
  for (const texto of ["0", "10081", "1.5", "1,5", "1e3", "+5", "-5", "abc", "12 3"]) {
    assert.equal(parsearObjetivo(texto), null, texto);
  }
});

test("parsearObjetivo trata como vacío el texto sin dígitos", () => {
  for (const texto of ["", "   ", null, undefined]) {
    assert.equal(parsearObjetivo(texto), null, JSON.stringify(texto));
  }
});

test("objetivoValido solo acepta enteros entre 1 y 10 080", () => {
  assert.equal(objetivoValido(1), true);
  assert.equal(objetivoValido(10080), true);
  for (const valor of [0, 10081, 1.5, NaN, Infinity, "300", null]) {
    assert.equal(objetivoValido(valor), false, String(valor));
  }
});

test("parsearObjetivoGuardado devuelve el número guardado", () => {
  assert.equal(parsearObjetivoGuardado("300"), 300);
  assert.equal(parsearObjetivoGuardado("10080"), 10080);
});

test("parsearObjetivoGuardado devuelve null con texto, nulos, ceros, decimales u objetos", () => {
  for (const valor of ['"300"', "null", "0", "1.5", '{"valor":300}', "no-json"]) {
    assert.equal(parsearObjetivoGuardado(valor), null, valor);
  }
});

test("calcularPorcentaje redondea hacia abajo y limita al 100", () => {
  assert.equal(calcularPorcentaje(145, 300), 48);
  assert.equal(calcularPorcentaje(300, 300), 100);
  assert.equal(calcularPorcentaje(320, 300), 100);
});

test("calcularPorcentaje no se deja engañar por el ruido binario", () => {
  assert.equal(calcularPorcentaje(87, 300), 29);
  assert.equal(calcularPorcentaje(171, 300), 57);
  assert.equal(calcularPorcentaje(174, 300), 58);
  assert.equal(calcularPorcentaje(0.9999999999999999, 1), 100);
});

test("objetivoCumplido compara sin ruido binario", () => {
  assert.equal(objetivoCumplido(300, 300), true);
  assert.equal(objetivoCumplido(320, 300), true);
  assert.equal(objetivoCumplido(299, 300), false);
  assert.equal(objetivoCumplido(0.9999999999999999, 1), true);
  assert.equal(objetivoCumplido(299.99999999999994, 300), true);
});

test("objetivoCumplido devuelve false con entradas no válidas", () => {
  for (const objetivo of [0, -1, 1.5, NaN, Infinity, "300", null]) {
    assert.equal(objetivoCumplido(300, objetivo), false, String(objetivo));
  }
  for (const minutos of [NaN, Infinity, -Infinity, "300", null, undefined]) {
    assert.equal(objetivoCumplido(minutos, 300), false, String(minutos));
  }
});

test("calcularPorcentaje devuelve 0 sin minutos o con un objetivo no válido", () => {
  assert.equal(calcularPorcentaje(0, 300), 0);
  assert.equal(calcularPorcentaje(0.5, 300), 0);
  for (const objetivo of [0, -1, 1.5, NaN, Infinity, "300", null]) {
    assert.equal(calcularPorcentaje(145, objetivo), 0, String(objetivo));
  }
});

/* Casos nuevos T4 */

test("objetivo 1 y 10080 son válidos (límites)", () => {
  assert.equal(objetivoValido(OBJETIVO_MINIMO), true);
  assert.equal(objetivoValido(OBJETIVO_MAXIMO), true);
  assert.equal(parsearObjetivo("1"), 1);
  assert.equal(parsearObjetivo("10080"), 10080);
  assert.equal(parsearObjetivo("0"), null);
  assert.equal(parsearObjetivo("10081"), null);
});

test("porcentaje mayor que 100 se limita a 100", () => {
  assert.equal(calcularPorcentaje(500, 100), 100);
  assert.equal(calcularPorcentaje(999999, 1), 100);
});
