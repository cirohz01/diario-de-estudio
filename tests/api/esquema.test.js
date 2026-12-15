import test from "node:test";
import assert from "node:assert/strict";

import {
  ANA,
  BRUNO,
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

const insertarSesion = (usuario, tema, minutos, creadoEn = null) =>
  cliente.query(
    `insert into public.sesiones_estudio
       (id, usuario_id, fecha, tema, minutos, "creadoEn", "actualizadoEn")
     values (gen_random_uuid(), $1, current_date, $2, $3, $4, $4)
     returning *`,
    [usuario, tema, minutos, creadoEn],
  );

test("el servidor pone creadoEn y actualizadoEn, no el cliente", async () => {
  await enTransaccion(cliente, async () => {
    const { rows } = await cliente.query(
      `insert into public.sesiones_estudio
         (id, usuario_id, fecha, tema, minutos, "creadoEn", "actualizadoEn")
       values (gen_random_uuid(), $1, current_date, 'Prueba', 10,
               timestamptz '2000-01-01', timestamptz '2000-01-01')
       returning "creadoEn", "actualizadoEn"`,
      [ANA],
    );

    assert.ok(rows[0].creadoEn > new Date("2020-01-01"));
    assert.ok(rows[0].actualizadoEn > new Date("2020-01-01"));

    const actualizada = await cliente.query(
      `update public.sesiones_estudio
          set "actualizadoEn" = timestamptz '2000-01-01'
        where usuario_id = $1
        returning "actualizadoEn"`,
      [ANA],
    );
    assert.ok(actualizada.rows[0].actualizadoEn > new Date("2020-01-01"));
  });
});

test("un tema vacío o solo con espacios se rechaza", async () => {
  await enTransaccion(cliente, async () => {
    for (const tema of ["", "   "]) {
      const error = await errorDe(
        enSavepoint(cliente, () => insertarSesion(ANA, tema, 10)),
      );
      assert.equal(error.code, "23514", `tema ${JSON.stringify(tema)}`);
    }
  });
});

test("los minutos deben ser mayores que cero y finitos", async () => {
  await enTransaccion(cliente, async () => {
    for (const minutos of [0, -5, "NaN", "Infinity", "-Infinity"]) {
      const error = await errorDe(
        enSavepoint(cliente, () => insertarSesion(ANA, "Prueba", minutos)),
      );
      assert.equal(error.code, "23514", `minutos ${minutos}`);
    }

    const valida = await enSavepoint(cliente, () =>
      insertarSesion(ANA, "Prueba", 0.5),
    );
    assert.equal(Number(valida.rows[0].minutos), 0.5);
  });
});

test("una fecha futura se guarda", async () => {
  await enTransaccion(cliente, async () => {
    const { rows } = await cliente.query(
      `insert into public.sesiones_estudio (id, usuario_id, fecha, tema, minutos)
       values (gen_random_uuid(), $1, current_date + 10, 'Futura', 10)
       returning fecha`,
      [ANA],
    );
    const manana = new Date();
    manana.setDate(manana.getDate() + 5);
    assert.ok(new Date(rows[0].fecha) > manana);
  });
});

test("el objetivo admite de 1 a 10 080 y rechaza el resto", async () => {
  await enTransaccion(cliente, async () => {
    for (const minutos of [0, -1, 10081]) {
      const error = await errorDe(
        enSavepoint(cliente, () =>
          cliente.query(
            `insert into public.objetivos (usuario_id, minutos)
             values ($1, $2)`,
            [BRUNO, minutos],
          ),
        ),
      );
      assert.equal(error.code, "23514", `objetivo ${minutos}`);
    }

    const valido = await enSavepoint(cliente, () =>
      cliente.query(
        `insert into public.objetivos (usuario_id, minutos)
         values ($1, 1)
         on conflict (usuario_id) do update set minutos = excluded.minutos
         returning minutos`,
        [BRUNO],
      ),
    );
    assert.equal(valido.rows[0].minutos, 1);
  });
});

test("origen_id es único por usuario y puede repetirse entre usuarios", async () => {
  await enTransaccion(cliente, async () => {
    await cliente.query(
      `insert into public.sesiones_estudio
         (id, usuario_id, fecha, tema, minutos, origen_id)
       values (gen_random_uuid(), $1, current_date, 'Origen', 10, 'vieja-1')`,
      [ANA],
    );

    const duplicado = await errorDe(
      enSavepoint(cliente, () =>
        cliente.query(
          `insert into public.sesiones_estudio
             (id, usuario_id, fecha, tema, minutos, origen_id)
           values (gen_random_uuid(), $1, current_date, 'Otra', 10, 'vieja-1')`,
          [ANA],
        ),
      ),
    );
    assert.equal(duplicado.code, "23505");

    const otroUsuario = await enSavepoint(cliente, () =>
      cliente.query(
        `insert into public.sesiones_estudio
           (id, usuario_id, fecha, tema, minutos, origen_id)
         values (gen_random_uuid(), $1, current_date, 'Otra', 10, 'vieja-1')
         returning id`,
        [BRUNO],
      ),
    );
    assert.equal(otroUsuario.rowCount, 1);

    // Varios NULL conviven: las sesiones nuevas no tienen origen.
    const sinOrigen = await enSavepoint(cliente, () =>
      insertarSesion(ANA, "Sin origen", 10),
    );
    assert.equal(sinOrigen.rowCount, 1);
  });
});

test("borrar la cuenta borra sus sesiones y su objetivo", async () => {
  await enTransaccion(cliente, async () => {
    await cliente.query("delete from auth.users where id = $1", [BRUNO]);

    const sesiones = await cliente.query(
      "select count(*)::int as total from public.sesiones_estudio where usuario_id = $1",
      [BRUNO],
    );
    const usuario = await cliente.query(
      "select count(*)::int as total from public.usuarios where id = $1",
      [BRUNO],
    );
    assert.equal(sesiones.rows[0].total, 0);
    assert.equal(usuario.rows[0].total, 0);
  });
});

test("el alta y la verificación de auth.users se copian a usuarios", async () => {
  await enTransaccion(cliente, async () => {
    const id = crypto.randomUUID();

    await cliente.query(
      `insert into auth.users
         (instance_id, id, aud, role, email, email_confirmed_at,
          raw_app_meta_data, raw_user_meta_data)
       values ('00000000-0000-0000-0000-000000000000', $1, 'authenticated',
               'authenticated', 'nueva@ejemplo.test', now(), '{}', '{}')`,
      [id],
    );

    const alta = await cliente.query(
      `select email, email_verificado from public.usuarios where id = $1`,
      [id],
    );
    assert.equal(alta.rows[0].email, "nueva@ejemplo.test");
    assert.equal(alta.rows[0].email_verificado, true);

    await cliente.query(
      "update auth.users set email_confirmed_at = null where id = $1",
      [id],
    );
    const sinVerificar = await cliente.query(
      "select email_verificado from public.usuarios where id = $1",
      [id],
    );
    assert.equal(sinVerificar.rows[0].email_verificado, false);
  });
});
