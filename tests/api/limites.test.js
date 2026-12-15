import test from "node:test";
import assert from "node:assert/strict";

import {
  ANA,
  comoAnonimo,
  comoUsuario,
  conectar,
  enSavepoint,
  enTransaccion,
  errorDe,
} from "../ayuda/base-datos.js";

let cliente;

test.before(async () => {
  cliente = await conectar();
});

test.after(async () => {
  await cliente.end();
});

const consumir = (clave, maximo = 2, ventana = 60) =>
  cliente.query("select public.consumir_limite($1, $2, $3) as entra", [
    clave,
    maximo,
    ventana,
  ]);

test("consumir_limite permite hasta el máximo y después corta", async () => {
  await enTransaccion(cliente, async () => {
    const clave = `prueba:${crypto.randomUUID()}`;

    const primera = await consumir(clave);
    const segunda = await consumir(clave);
    const tercera = await consumir(clave);

    assert.equal(primera.rows[0].entra, true);
    assert.equal(segunda.rows[0].entra, true);
    assert.equal(tercera.rows[0].entra, false);
  });
});

test("la ventana caducada vuelve a contar desde uno", async () => {
  await enTransaccion(cliente, async () => {
    const clave = `prueba:${crypto.randomUUID()}`;

    await consumir(clave);
    await consumir(clave);
    await cliente.query(
      `update public.limites
          set ventana_inicio = now() - interval '2 minutes'
        where clave = $1`,
      [clave],
    );

    const reiniciada = await consumir(clave);
    assert.equal(reiniciada.rows[0].entra, true);

    const { rows } = await cliente.query(
      "select contador from public.limites where clave = $1",
      [clave],
    );
    assert.equal(rows[0].contador, 1);
  });
});

test("consumir_limite rechaza claves y límites inválidos", async () => {
  await enTransaccion(cliente, async () => {
    for (const [clave, maximo, ventana] of [
      ["", 2, 60],
      ["   ", 2, 60],
      ["prueba:x", 0, 60],
      ["prueba:x", 2, 0],
    ]) {
      const error = await errorDe(
        enSavepoint(cliente, () => consumir(clave, maximo, ventana)),
      );
      assert.equal(error.code, "22023", `${clave} ${maximo} ${ventana}`);
    }
  });
});

test("un usuario autenticado no puede llamar a consumir_limite", async () => {
  await enTransaccion(cliente, async () => {
    await comoUsuario(cliente, ANA);

    const error = await errorDe(
      enSavepoint(cliente, () => consumir(`prueba:${crypto.randomUUID()}`)),
    );
    assert.equal(error.code, "42501");
  });
});

test("un anónimo tampoco puede llamar a consumir_limite ni a la limpieza", async () => {
  await enTransaccion(cliente, async () => {
    await comoAnonimo(cliente);

    const consumir = await errorDe(
      enSavepoint(cliente, () => cliente.query("select public.consumir_limite($1, $2, $3)", [
        `prueba:${crypto.randomUUID()}`,
        2,
        60,
      ])),
    );
    assert.equal(consumir.code, "42501");

    const limpieza = await errorDe(
      enSavepoint(cliente, () => cliente.query("select public.limpiar_sesiones_inactivas()")),
    );
    assert.equal(limpieza.code, "42501");

    const privilegios = await cliente.query(
      `select
         has_function_privilege('anon', 'public.consumir_limite(text, integer, integer)', 'EXECUTE') as anon_consumir,
         has_function_privilege('authenticated', 'public.consumir_limite(text, integer, integer)', 'EXECUTE') as auth_consumir,
         has_function_privilege('service_role', 'public.consumir_limite(text, integer, integer)', 'EXECUTE') as servicio_consumir,
         has_function_privilege('anon', 'public.limpiar_sesiones_inactivas()', 'EXECUTE') as anon_limpieza,
         has_function_privilege('authenticated', 'public.limpiar_sesiones_inactivas()', 'EXECUTE') as auth_limpieza,
         has_function_privilege('service_role', 'public.limpiar_sesiones_inactivas()', 'EXECUTE') as servicio_limpieza`,
    );
    const fila = privilegios.rows[0];
    assert.equal(fila.anon_consumir, false);
    assert.equal(fila.auth_consumir, false);
    assert.equal(fila.servicio_consumir, true);
    assert.equal(fila.anon_limpieza, false);
    assert.equal(fila.auth_limpieza, false);
    assert.equal(fila.servicio_limpieza, true);
  });
});

test("la tabla de límites no es visible para los usuarios", async () => {
  await enTransaccion(cliente, async () => {
    await comoUsuario(cliente, ANA);

    const error = await errorDe(
      enSavepoint(cliente, () => cliente.query("select * from public.limites")),
    );
    assert.equal(error.code, "42501");
  });
});
