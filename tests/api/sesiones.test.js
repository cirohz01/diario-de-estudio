// Sesión de 30 días: GoTrue emite la sesión y `limpiar_sesiones_inactivas`
// borra las que llevan más de 30 días sin refrescarse.

import test from "node:test";
import assert from "node:assert/strict";

import {
  ANA,
  API_URL,
  CLAVE_ANONIMA,
  comoUsuario,
  conectar,
  enSavepoint,
  enTransaccion,
  errorDe,
} from "../ayuda/base-datos.js";

async function iniciarSesion() {
  const respuesta = await fetch(
    `${API_URL}/auth/v1/token?grant_type=password`,
    {
      method: "POST",
      headers: {
        apikey: CLAVE_ANONIMA,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        email: "ana@ejemplo.test",
        password: "clave-de-ana-1",
      }),
    },
  );

  assert.equal(respuesta.status, 200, "el seed debe permitir iniciar sesión");
  return respuesta.json();
}

async function renovar(refreshToken) {
  const respuesta = await fetch(
    `${API_URL}/auth/v1/token?grant_type=refresh_token`,
    {
      method: "POST",
      headers: {
        apikey: CLAVE_ANONIMA,
        "content-type": "application/json",
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
    },
  );

  return { estado: respuesta.status, cuerpo: await respuesta.json() };
}

test("una sesión en uso se renueva y sigue viva tras la limpieza", async () => {
  const cliente = await conectar();
  try {
    const sesion = await iniciarSesion();
    assert.ok(sesion.refresh_token);

    const primera = await renovar(sesion.refresh_token);
    assert.equal(primera.estado, 200);
    assert.ok(primera.cuerpo.access_token);

    const { rows } = await cliente.query(
      "select public.limpiar_sesiones_inactivas() as borradas",
    );
    assert.equal(rows[0].borradas, 0, "una sesión recién usada no se borra");

    const segunda = await renovar(primera.cuerpo.refresh_token);
    assert.equal(segunda.estado, 200, "la sesión sigue valiendo");
  } finally {
    await cliente.end();
  }
});

test("tras 30 días sin uso la sesión se borra y no se puede renovar", async () => {
  const cliente = await conectar();
  try {
    const sesion = await iniciarSesion();

    await cliente.query(
      `update auth.sessions
          set refreshed_at = (now() at time zone 'utc') - interval '31 days',
              updated_at = now() - interval '31 days'
        where user_id = $1`,
      [ANA],
    );

    const { rows } = await cliente.query(
      "select public.limpiar_sesiones_inactivas() as borradas",
    );
    assert.ok(rows[0].borradas >= 1, "la sesión vieja se borra");

    const renovada = await renovar(sesion.refresh_token);
    assert.equal(renovada.estado, 400, "el refresh token ya no vale");
  } finally {
    await cliente.end();
  }
});

test("solo service_role puede ejecutar la limpieza de sesiones", async () => {
  const cliente = await conectar();
  try {
    await enTransaccion(cliente, async () => {
      await enSavepoint(cliente, async () => {
        await comoUsuario(cliente, ANA);
        const error = await errorDe(
          cliente.query("select public.limpiar_sesiones_inactivas()"),
        );
        assert.equal(error.code, "42501");
      });
    });
  } finally {
    await cliente.end();
  }
});
