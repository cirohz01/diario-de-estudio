import test from "node:test";
import assert from "node:assert/strict";

import {
  destinoInterno,
  emailValido,
  mensajeDeAuth,
  normalizarEmail,
  passwordValida,
  validarAlta,
} from "../../src/lib/auth/validacion.ts";

test("el email se recorta y se pasa a minúsculas", () => {
  assert.equal(normalizarEmail("  Ana@Ejemplo.TEST "), "ana@ejemplo.test");
  assert.equal(normalizarEmail(undefined), "");
  assert.equal(normalizarEmail(42), "");
});

test("solo se aceptan emails con forma razonable", () => {
  assert.equal(emailValido("ana@ejemplo.test"), true);
  assert.equal(emailValido("a@b.co"), true);
  assert.equal(emailValido("ana@ejemplo"), false);
  assert.equal(emailValido("ana ejemplo@test.com"), false);
  assert.equal(emailValido("@ejemplo.test"), false);
  assert.equal(emailValido("ana@.test"), false);
  assert.equal(emailValido(""), false);
  assert.equal(emailValido(`${"a".repeat(250)}@b.co`), false);
});

test("la contraseña admite desde 8 caracteres hasta 72 bytes, con espacios", () => {
  assert.equal(passwordValida("1234567"), false);
  assert.equal(passwordValida("12345678"), true);
  assert.equal(passwordValida("con espacios y todo"), true);
  assert.equal(passwordValida("a".repeat(72)), true);
  assert.equal(passwordValida("a".repeat(73)), false);
  // La «ñ» ocupa 2 bytes y este emoji 4: cuentan bytes, no caracteres.
  assert.equal(passwordValida("ñ".repeat(36)), true);
  assert.equal(passwordValida("ñ".repeat(37)), false);
  assert.equal(passwordValida("😀".repeat(18)), true);
  assert.equal(passwordValida("😀".repeat(19)), false);
});

test("el alta exige email, contraseña, edad y privacidad", () => {
  const valida = validarAlta({
    email: " Nueva@Ejemplo.test ",
    password: "clave segura",
    edad: true,
    privacidad: true,
  });

  assert.equal(valida.ok, true);
  assert.equal(valida.email, "nueva@ejemplo.test");
  assert.deepEqual(valida.errores, {});

  const incompleta = validarAlta({ email: "mal", password: "corta" });
  assert.equal(incompleta.ok, false);
  assert.ok(incompleta.errores.email);
  assert.ok(incompleta.errores.password);
  assert.ok(incompleta.errores.edad);
  assert.ok(incompleta.errores.privacidad);
});

test("solo se aceptan destinos internos al volver de entrar", () => {
  assert.equal(destinoInterno("/"), "/");
  assert.equal(destinoInterno("/?x=1"), "/?x=1");
  assert.equal(destinoInterno("/api/diario"), "/api/diario");
  assert.equal(destinoInterno("/privacidad?x=1#y"), "/privacidad?x=1#y");
  assert.equal(destinoInterno("//malo.test"), "/");
  assert.equal(destinoInterno("/\\malo.test"), "/");
  assert.equal(destinoInterno("https://malo.test"), "/");
  assert.equal(destinoInterno(null), "/");
  assert.equal(destinoInterno(""), "/");
});

test("rechaza destinos con caracteres de control o que cambian de origen", () => {
  assert.equal(destinoInterno("/\t/evil.com"), "/");
  assert.equal(destinoInterno("/\n/evil.com"), "/");
  assert.equal(destinoInterno("/\r\n/evil.com"), "/");
  assert.equal(destinoInterno("/\u0000/evil.com"), "/");
  assert.equal(destinoInterno("/\u007f/evil.com"), "/");
  assert.equal(destinoInterno("/\\evil.com"), "/");
  assert.equal(destinoInterno("//evil.com"), "/");
  assert.equal(destinoInterno("https://evil.com"), "/");
});

test("los errores de auth se traducen sin revelar detalles", () => {
  assert.match(mensajeDeAuth("invalid_credentials"), /email o la contraseña/i);
  assert.match(mensajeDeAuth("email_not_confirmed"), /confirmado/i);
  assert.match(mensajeDeAuth("over_email_send_rate_limit"), /demasiadas/i);
  assert.match(mensajeDeAuth(undefined), /no se ha podido/i);
});
