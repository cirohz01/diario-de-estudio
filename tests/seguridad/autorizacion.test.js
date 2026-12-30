import test from "node:test";
import assert from "node:assert/strict";

import {
  ANA,
  BRUNO,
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

// Prepara una sesión de Bruno dentro de la transacción, como postgres.
async function sesionDeBruno(tema = "Sesión de Bruno") {
  const { rows } = await cliente.query(
    `insert into public.sesiones_estudio
       (id, usuario_id, fecha, tema, minutos)
     values (gen_random_uuid(), $1, current_date - 1, $2, 30)
     returning id`,
    [BRUNO, tema],
  );
  return rows[0].id;
}

test("un usuario solo ve sus sesiones", async () => {
  await enTransaccion(cliente, async () => {
    const deBruno = await sesionDeBruno();
    await comoUsuario(cliente, ANA);

    const { rows } = await cliente.query(
      "select id, usuario_id from public.sesiones_estudio",
    );

    assert.ok(rows.length > 0);
    assert.ok(rows.every((fila) => fila.usuario_id === ANA));
    assert.ok(!rows.some((fila) => fila.id === deBruno));
  });
});

test("un usuario solo ve su fila de usuarios y su email", async () => {
  await enTransaccion(cliente, async () => {
    await comoUsuario(cliente, ANA);

    const { rows } = await cliente.query(
      "select id, email from public.usuarios",
    );

    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, ANA);
    assert.equal(rows[0].email, "ana@ejemplo.test");
  });
});

test("el usuario_id del cliente se ignora: manda el token", async () => {
  await enTransaccion(cliente, async () => {
    await comoUsuario(cliente, ANA);

    const { rows } = await cliente.query(
      `insert into public.sesiones_estudio (id, fecha, tema, minutos)
       values (gen_random_uuid(), current_date, 'Sin usuario_id', 10)
       returning usuario_id`,
    );

    assert.equal(rows[0].usuario_id, ANA);
  });
});

test("no se puede crear una sesión a nombre de otro usuario", async () => {
  await enTransaccion(cliente, async () => {
    await comoUsuario(cliente, ANA);

    const error = await errorDe(
      enSavepoint(cliente, () =>
        cliente.query(
          `insert into public.sesiones_estudio
             (id, usuario_id, fecha, tema, minutos)
           values (gen_random_uuid(), $1, current_date, 'Intruso', 10)`,
          [BRUNO],
        ),
      ),
    );

    assert.equal(error.code, "42501");
  });
});

test("no se puede modificar ni borrar una sesión, ni propia ni ajena", async () => {
  await enTransaccion(cliente, async () => {
    const deBruno = await sesionDeBruno();
    await comoUsuario(cliente, ANA);

    const ajena = await errorDe(
      enSavepoint(cliente, () =>
        cliente.query(
          "update public.sesiones_estudio set tema = 'Cambiada' where id = $1",
          [deBruno],
        ),
      ),
    );
    assert.equal(ajena.code, "42501");

    const borrarAjena = await errorDe(
      enSavepoint(cliente, () =>
        cliente.query("delete from public.sesiones_estudio where id = $1", [
          deBruno,
        ]),
      ),
    );
    assert.equal(borrarAjena.code, "42501");

    const propia = await errorDe(
      enSavepoint(cliente, () =>
        cliente.query(
          "delete from public.sesiones_estudio where usuario_id = $1",
          [ANA],
        ),
      ),
    );
    assert.equal(propia.code, "42501");
  });
});

test("el objetivo ajeno no se ve, no se cambia y no se borra", async () => {
  await enTransaccion(cliente, async () => {
    await cliente.query(
      `insert into public.objetivos (usuario_id, minutos)
       values ($1, 120)
       on conflict (usuario_id) do update set minutos = excluded.minutos`,
      [BRUNO],
    );
    await comoUsuario(cliente, ANA);

    const visibles = await cliente.query(
      "select usuario_id, minutos from public.objetivos",
    );
    assert.equal(visibles.rows.length, 1);
    assert.equal(visibles.rows[0].usuario_id, ANA);

    const cambiar = await cliente.query(
      "update public.objetivos set minutos = 999 where usuario_id = $1",
      [BRUNO],
    );
    assert.equal(cambiar.rowCount, 0);

    const borrar = await cliente.query(
      "delete from public.objetivos where usuario_id = $1",
      [BRUNO],
    );
    assert.equal(borrar.rowCount, 0);
  });
});

test("el objetivo propio se puede crear, cambiar y quitar", async () => {
  await enTransaccion(cliente, async () => {
    await comoUsuario(cliente, ANA);

    const creado = await cliente.query(
      `insert into public.objetivos (usuario_id, minutos)
       values ($1, 500)
       on conflict (usuario_id) do update set minutos = excluded.minutos
       returning minutos`,
      [ANA],
    );
    assert.equal(creado.rows[0].minutos, 500);

    const cambiado = await cliente.query(
      "update public.objetivos set minutos = 600 where usuario_id = $1 returning minutos",
      [ANA],
    );
    assert.equal(cambiado.rows[0].minutos, 600);

    const borrado = await cliente.query(
      "delete from public.objetivos where usuario_id = $1",
      [ANA],
    );
    assert.equal(borrado.rowCount, 1);
  });
});

test("un anónimo no puede leer ninguna tabla", async () => {
  await enTransaccion(cliente, async () => {
    await comoAnonimo(cliente);

    for (const tabla of [
      "usuarios",
      "sesiones_estudio",
      "objetivos",
      "limites",
      "recuperaciones",
      "permisos_recuperacion",
    ]) {
      const error = await errorDe(
        enSavepoint(cliente, () => cliente.query(`select * from public.${tabla}`)),
      );
      assert.equal(error.code, "42501", tabla);
    }
  });
});

test("un usuario no puede escribir en usuarios", async () => {
  await enTransaccion(cliente, async () => {
    await comoUsuario(cliente, ANA);

    const error = await errorDe(
      enSavepoint(cliente, () =>
        cliente.query(
          `insert into public.usuarios (id, email) values ($1, 'otro@ejemplo.test')`,
          [ANA],
        ),
      ),
    );
    assert.equal(error.code, "42501");
  });
});

test("las políticas están activas en las seis tablas", async () => {
  await enTransaccion(cliente, async () => {
    const { rows } = await cliente.query(
      `select relname, relrowsecurity
         from pg_class
        where relname in (
          'usuarios', 'sesiones_estudio', 'objetivos', 'limites',
          'recuperaciones', 'permisos_recuperacion'
        )
        order by relname`,
    );

    assert.equal(rows.length, 6);
    for (const fila of rows) {
      assert.equal(fila.relrowsecurity, true, fila.relname);
    }
  });
});

test("un anónimo no puede escribir sesiones ni objetivos", async () => {
  await enTransaccion(cliente, async () => {
    await comoAnonimo(cliente);

    const sesion = await errorDe(
      enSavepoint(cliente, () =>
        cliente.query(
          `insert into public.sesiones_estudio (id, usuario_id, fecha, tema, minutos)
           values (gen_random_uuid(), $1, current_date, 'Anónimo', 10)`,
          [ANA],
        ),
      ),
    );
    assert.equal(sesion.code, "42501");

    const objetivo = await errorDe(
      enSavepoint(cliente, () =>
        cliente.query(
          `insert into public.objetivos (usuario_id, minutos) values ($1, 100)`,
          [ANA],
        ),
      ),
    );
    assert.equal(objetivo.code, "42501");
  });
});

test("no se puede crear un objetivo a nombre de otro usuario", async () => {
  await enTransaccion(cliente, async () => {
    await comoUsuario(cliente, ANA);

    const error = await errorDe(
      enSavepoint(cliente, () =>
        cliente.query(
          `insert into public.objetivos (usuario_id, minutos) values ($1, 100)`,
          [BRUNO],
        ),
      ),
    );

    assert.equal(error.code, "42501");
  });
});

test("el usuario no puede cambiar ni borrar su fila de usuarios", async () => {
  await enTransaccion(cliente, async () => {
    await comoUsuario(cliente, ANA);

    const cambiar = await errorDe(
      enSavepoint(cliente, () =>
        cliente.query(
          "update public.usuarios set email = 'otro@ejemplo.test' where id = $1",
          [ANA],
        ),
      ),
    );
    assert.equal(cambiar.code, "42501");

    const borrar = await errorDe(
      enSavepoint(cliente, () =>
        cliente.query("delete from public.usuarios where id = $1", [ANA]),
      ),
    );
    assert.equal(borrar.code, "42501");
  });
});

test("el usuario no puede usar la tabla interna de límites", async () => {
  await enTransaccion(cliente, async () => {
    await comoUsuario(cliente, ANA);

    const insertar = await errorDe(
      enSavepoint(cliente, () =>
        cliente.query(
          "insert into public.limites (clave) values ('intruso:limite')",
        ),
      ),
    );
    assert.equal(insertar.code, "42501");

    const cambiar = await errorDe(
      enSavepoint(cliente, () =>
        cliente.query("update public.limites set contador = 0"),
      ),
    );
    assert.equal(cambiar.code, "42501");

    const borrar = await errorDe(
      enSavepoint(cliente, () =>
        cliente.query("delete from public.limites"),
      ),
    );
    assert.equal(borrar.code, "42501");
  });
});

test("service_role tiene permisos sobre todas las tablas de public", async () => {
  await enTransaccion(cliente, async () => {
    const { rows } = await cliente.query(
      `select
         has_schema_privilege('service_role', 'public', 'USAGE') as uso_esquema,
         bool_and(has_table_privilege('service_role', 'public.' || t, 'SELECT')) as lee,
         bool_and(has_table_privilege('service_role', 'public.' || t, 'INSERT')) as inserta,
         bool_and(has_table_privilege('service_role', 'public.' || t, 'UPDATE')) as actualiza,
         bool_and(has_table_privilege('service_role', 'public.' || t, 'DELETE')) as borra
       from unnest(array[
         'usuarios', 'sesiones_estudio', 'objetivos', 'limites', 'recuperaciones',
         'permisos_recuperacion'
       ]) as t`,
    );

    assert.equal(rows[0].uso_esquema, true);
    assert.equal(rows[0].lee, true);
    assert.equal(rows[0].inserta, true);
    assert.equal(rows[0].actualiza, true);
    assert.equal(rows[0].borra, true);
  });
});

test("permisos_recuperacion es interna: el usuario no se concede permisos", async () => {
  await enTransaccion(cliente, async () => {
    await comoUsuario(cliente, ANA);

    for (const sql of [
      "select * from public.permisos_recuperacion",
      `insert into public.permisos_recuperacion (session_id, usuario_id, caduca_en)
       values (gen_random_uuid(), '${ANA}', now() + interval '1 hour')`,
      "update public.permisos_recuperacion set caduca_en = now()",
      "delete from public.permisos_recuperacion",
    ]) {
      const error = await errorDe(
        enSavepoint(cliente, () => cliente.query(sql)),
      );
      assert.equal(error.code, "42501", sql);
    }
  });
});

test("recuperaciones es interna: el usuario no la lee ni la escribe", async () => {
  await enTransaccion(cliente, async () => {
    await comoUsuario(cliente, ANA);

    for (const sql of [
      "select * from public.recuperaciones",
      "insert into public.recuperaciones (email) values ('ana@ejemplo.test')",
      "update public.recuperaciones set solicitado_en = now()",
      "delete from public.recuperaciones",
    ]) {
      const error = await errorDe(
        enSavepoint(cliente, () => cliente.query(sql)),
      );
      assert.equal(error.code, "42501", sql);
    }
  });
});
