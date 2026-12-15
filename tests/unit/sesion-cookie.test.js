// Contrato de la cookie de sesión: HttpOnly, SameSite=Lax y 30 días.

import test from "node:test";
import assert from "node:assert/strict";

import {
  DURACION_SESION,
  extenderSesion,
} from "../../src/lib/supabase/servidor.ts";

function cookiesFalsas() {
  const puestas = [];
  return {
    puestas,
    cookies: {
      set(nombre, valor, opciones) {
        puestas.push({ nombre, valor, opciones });
      },
    },
  };
}

test("la sesión dura 30 días", () => {
  assert.equal(DURACION_SESION, 60 * 60 * 24 * 30);
});

test("cada visita renueva el plazo de la cookie de sesión", () => {
  const { cookies, puestas } = cookiesFalsas();
  const peticion = new Request("http://localhost/", {
    headers: { cookie: "sb-127-auth-token=abc; otra=1" },
  });

  extenderSesion(peticion, cookies);

  assert.equal(puestas.length, 1);
  assert.deepEqual(puestas[0], {
    nombre: "sb-127-auth-token",
    valor: "abc",
    opciones: {
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      path: "/",
      maxAge: DURACION_SESION,
    },
  });
});

test("en https la cookie se marca Secure y se ignoran otras cookies", () => {
  const { cookies, puestas } = cookiesFalsas();
  const peticion = new Request("https://diario.test/", {
    headers: { cookie: "otra=1; sb-abc-auth-token.0=trozo" },
  });

  extenderSesion(peticion, cookies);

  assert.equal(puestas.length, 1);
  assert.equal(puestas[0].nombre, "sb-abc-auth-token.0");
  assert.equal(puestas[0].opciones.secure, true);
  assert.equal(puestas[0].opciones.maxAge, DURACION_SESION);
});
