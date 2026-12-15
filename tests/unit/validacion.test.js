import test from "node:test";
import assert from "node:assert/strict";

import { validarSesionNueva, sesionNuevaEsValida } from "../../src/lib/validacion.js";

test("acepta una sesión válida con fecha, tema y minutos", () => {
  const errores = validarSesionNueva({ fecha: "2026-12-04", tema: "Álgebra", minutos: 45 });
  assert.deepEqual(errores, {});
  assert.equal(sesionNuevaEsValida(errores), true);
});

test("acepta fecha futura (se guarda, aunque no sume en cálculos)", () => {
  const errores = validarSesionNueva({ fecha: "2099-01-01", tema: "Futuro", minutos: 10 });
  assert.deepEqual(errores, {});
});

test("acepta minutos decimales positivos", () => {
  const errores = validarSesionNueva({ fecha: "2026-12-04", tema: "Repaso", minutos: 0.5 });
  assert.deepEqual(errores, {});
});

test("rechaza fecha inválida, inexistente o mal formada", () => {
  for (const fecha of ["2026-02-30", "03/12/2026", "", null, undefined, "2026-2-3"]) {
    const errores = validarSesionNueva({ fecha, tema: "Tema", minutos: 10 });
    assert.equal(typeof errores.fecha, "string", String(fecha));
  }
});

test("rechaza tema vacío o solo espacios", () => {
  for (const tema of ["", "   ", null, undefined]) {
    const errores = validarSesionNueva({ fecha: "2026-12-04", tema, minutos: 10 });
    assert.equal(typeof errores.tema, "string", JSON.stringify(tema));
  }
});

test("rechaza minutos 0, negativos, NaN, infinitos o no numéricos", () => {
  for (const minutos of [0, -1, -100, NaN, Infinity, -Infinity, "45", null, undefined]) {
    const errores = validarSesionNueva({ fecha: "2026-12-04", tema: "Tema", minutos });
    assert.equal(typeof errores.minutos, "string", String(minutos));
  }
});

test("devuelve errores por cada campo inválido a la vez", () => {
  const errores = validarSesionNueva({ fecha: "mala", tema: "  ", minutos: 0 });
  assert.equal(typeof errores.fecha, "string");
  assert.equal(typeof errores.tema, "string");
  assert.equal(typeof errores.minutos, "string");
  assert.equal(sesionNuevaEsValida(errores), false);
});

test("rechaza datos que no son un objeto", () => {
  for (const datos of [null, undefined, "texto", [], 42]) {
    const errores = validarSesionNueva(datos);
    assert.equal(sesionNuevaEsValida(errores), false);
  }
});

test("acepta tema con emojis y acentos", () => {
  const errores = validarSesionNueva({ fecha: "2026-12-04", tema: "Álgebra 🧮 y repaso", minutos: 30 });
  assert.deepEqual(errores, {});
});

test("no impone límite funcional de longitud de tema ni de minutos (solo > 0)", () => {
  const temaLargo = "a".repeat(5000);
  const errores = validarSesionNueva({ fecha: "2026-12-04", tema: temaLargo, minutos: 999999 });
  assert.deepEqual(errores, {});
});
