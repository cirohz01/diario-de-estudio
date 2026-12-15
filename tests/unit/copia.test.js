import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";

import {
  nombreArchivo,
  validarArgs,
  decidirCifrado,
  esRutaDentroDe,
  resolverSalida,
  volcadoValido,
} from "../../scripts/copia.js";

test("el nombre de la copia usa la fecha local y no UTC", () => {
  // 1 de enero a las 00:30 local: en muchos husos UTC ya es otro día.
  assert.equal(nombreArchivo(new Date(2026, 0, 1, 0, 30)), "2026-01-01.sql");
  // 31 de enero a las 23:30 local: tampoco debe pasar al 1 de febrero.
  assert.equal(nombreArchivo(new Date(2026, 0, 31, 23, 30)), "2026-01-31.sql");
  assert.equal(nombreArchivo(new Date(2026, 11, 1, 12, 0)), "2026-12-01.sql");
  assert.equal(nombreArchivo(new Date(2028, 1, 29, 12, 0)), "2028-02-29.sql");
});

test("el nombre se construye con los componentes locales de la fecha", () => {
  const fecha = new Date(2026, 0, 1, 0, 30);
  const esperado =
    `${fecha.getFullYear()}-` +
    `${String(fecha.getMonth() + 1).padStart(2, "0")}-` +
    `${String(fecha.getDate()).padStart(2, "0")}.sql`;
  assert.equal(nombreArchivo(fecha), esperado);
});

test("rechaza una fecha inválida al construir el nombre", () => {
  assert.throws(() => nombreArchivo(new Date("no-es-una-fecha")), TypeError);
  assert.throws(() => nombreArchivo("2026-01-01"), TypeError);
});

test("los argumentos por defecto son seguros: sin cifrar falso y sin rutas", () => {
  assert.deepEqual(validarArgs([]), {
    salida: null,
    sinCifrar: false,
    base: null,
    ayuda: false,
  });
});

test("lee --salida, --base y --sin-cifrar en sus dos formas", () => {
  assert.deepEqual(validarArgs(["--salida", "C:\\copias", "--sin-cifrar", "--base", "postgresql://x"]), {
    salida: "C:\\copias",
    sinCifrar: true,
    base: "postgresql://x",
    ayuda: false,
  });
  assert.deepEqual(validarArgs(["--salida=C:\\copias", "--base=postgresql://x"]), {
    salida: "C:\\copias",
    sinCifrar: false,
    base: "postgresql://x",
    ayuda: false,
  });
});

test("lee --help y -h", () => {
  assert.equal(validarArgs(["--help"]).ayuda, true);
  assert.equal(validarArgs(["-h"]).ayuda, true);
});

test("rechaza argumentos desconocidos o sin valor", () => {
  assert.throws(() => validarArgs(["--loquesea"]), /Argumento desconocido/);
  assert.throws(() => validarArgs(["--salida"]), /Falta el valor/);
  assert.throws(() => validarArgs(["--salida", "--sin-cifrar"]), /Falta el valor/);
  assert.throws(() => validarArgs(["--base"]), /Falta el valor/);
  assert.throws(() => validarArgs(["--salida="]), /necesita una ruta/);
  assert.throws(() => validarArgs(["--base="]), /necesita una cadena/);
});

test("cifra solo si hay age y clave pública, y no se pide lo contrario", () => {
  assert.deepEqual(decidirCifrado({ hayAge: true, recipient: "age1abc" }), {
    cifrar: true,
    motivo: "cifrar",
  });
  assert.deepEqual(decidirCifrado({ hayAge: false, recipient: "age1abc" }), {
    cifrar: false,
    motivo: "sin-age",
  });
  assert.deepEqual(decidirCifrado({ hayAge: true, recipient: "" }), {
    cifrar: false,
    motivo: "sin-clave",
  });
  assert.deepEqual(decidirCifrado({ hayAge: true, recipient: null }), {
    cifrar: false,
    motivo: "sin-clave",
  });
  assert.deepEqual(decidirCifrado({ hayAge: true, recipient: "age1abc", sinCifrar: true }), {
    cifrar: false,
    motivo: "sin-cifrar",
  });
  assert.deepEqual(decidirCifrado({ hayAge: false, recipient: null, sinCifrar: true }), {
    cifrar: false,
    motivo: "sin-cifrar",
  });
});

test("detecta si una ruta está dentro de la raíz", () => {
  const raiz = path.resolve(os.tmpdir(), "repo-prueba");
  assert.equal(esRutaDentroDe(path.join(raiz, "copia.sql"), raiz), true);
  assert.equal(esRutaDentroDe(path.join(raiz, "sub", "copia.sql"), raiz), true);
  assert.equal(esRutaDentroDe(raiz, raiz), true);
  assert.equal(esRutaDentroDe(path.resolve(raiz, "..", "fuera.sql"), raiz), false);
  assert.equal(esRutaDentroDe("", raiz), false);
});

test("el directorio por defecto queda fuera del repositorio", () => {
  const tempDir = path.resolve(os.tmpdir(), "temp-prueba");
  const raizRepo = path.resolve(os.tmpdir(), "repo-prueba");
  assert.equal(
    resolverSalida({ raizRepo, tempDir }),
    path.join(tempDir, "diario-copias"),
  );
});

test("rechaza guardar la copia dentro del repositorio", () => {
  const raizRepo = path.resolve(os.tmpdir(), "repo-prueba");
  assert.throws(
    () => resolverSalida({ salida: path.join(raizRepo, "copias"), raizRepo }),
    /no puede guardarse dentro del repositorio/,
  );
  assert.throws(() => resolverSalida({ salida: raizRepo, raizRepo }), /no puede guardarse dentro/);
});

test("acepta un directorio de salida fuera del repositorio", () => {
  const raizRepo = path.resolve(os.tmpdir(), "repo-prueba");
  const salida = path.resolve(os.tmpdir(), "copias-prueba");
  assert.equal(resolverSalida({ salida, raizRepo }), salida);
});

test("un volcado válido contiene esquema y datos", () => {
  assert.equal(volcadoValido("CREATE TABLE x (id int);\nCOPY x (id) FROM stdin;\n1\n\\."), true);
  assert.equal(volcadoValido("create table x (id int); copy x from stdin;"), true);
});

test("un volcado vacío o incompleto no se acepta", () => {
  assert.equal(volcadoValido(""), false);
  assert.equal(volcadoValido("   \n"), false);
  assert.equal(volcadoValido("CREATE TABLE x (id int);"), false);
  assert.equal(volcadoValido("COPY x (id) FROM stdin;"), false);
  assert.equal(volcadoValido(null), false);
});
