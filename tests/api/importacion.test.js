// Pruebas de la migración manual (T7): importación idempotente y sin efectos
// colaterales. Todo corre dentro de transacciones que se deshacen.

import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { conectar, enTransaccion, ANA } from "../ayuda/base-datos.js";
import { importar } from "../../scripts/importar.js";

function hashOrigen(sesion) {
  const crudo = [
    sesion.fecha ?? "",
    sesion.tema ?? "",
    sesion.minutos ?? "",
    sesion.creadoEn ?? "",
  ].join("|");
  return "hash:" + createHash("sha256").update(crudo).digest("hex");
}

test("importación manual (T7)", async (t) => {
  const cliente = await conectar();
  t.after(async () => {
    await cliente.end();
  });

  await t.test("dry-run no escribe sesiones ni objetivo", async () => {
    await enTransaccion(cliente, async () => {
      const antesSesiones = await cliente.query(
        "select count(*)::int as n from public.sesiones_estudio where usuario_id = $1",
        [ANA],
      );
      const antesObjetivo = await cliente.query(
        "select minutos from public.objetivos where usuario_id = $1",
        [ANA],
      );

      const res = await importar({
        cliente,
        email: "ana@ejemplo.test",
        datos: {
          formato: "diario-de-estudio/export",
          version: 1,
          sesiones: [
            { id: "11111111-1111-4111-8111-aaaaaaaaaaaa", fecha: "2026-05-01", tema: "Prueba seca", minutos: 30 },
          ],
          objetivo: 200,
        },
        objetivo: "importar",
        dryRun: true,
      });

      const despuesSesiones = await cliente.query(
        "select count(*)::int as n from public.sesiones_estudio where usuario_id = $1",
        [ANA],
      );
      const despuesObjetivo = await cliente.query(
        "select minutos from public.objetivos where usuario_id = $1",
        [ANA],
      );

      assert.equal(res.dryRun, true);
      assert.equal(res.importadas, 1);
      assert.equal(despuesSesiones.rows[0].n, antesSesiones.rows[0].n);
      assert.equal(despuesObjetivo.rows[0].minutos, antesObjetivo.rows[0].minutos);
    });
  });

  await t.test("importa sesiones nuevas con origen_id y creadoEn preservado", async () => {
    await enTransaccion(cliente, async () => {
      const creadoEn = "2024-03-10T10:00:00.000Z";
      const res = await importar({
        cliente,
        email: "ana@ejemplo.test",
        datos: {
          formato: "diario-de-estudio/export",
          version: 1,
          sesiones: [
            { id: "orig-1", fecha: "2026-05-02", tema: "Álgebra", minutos: 25, creadoEn },
            { id: "orig-2", fecha: "2026-05-03", tema: "Física", minutos: 40 },
          ],
          objetivo: null,
        },
        dryRun: false,
      });

      assert.equal(res.total, 2);
      assert.equal(res.importadas, 2);
      assert.equal(res.omitidas, 0);
      assert.equal(res.invalidas, 0);

      const filas = await cliente.query(
        `select fecha::text as fecha, tema, minutos::float as minutos, origen_id, "creadoEn"
         from public.sesiones_estudio
         where usuario_id = $1 and origen_id in ('orig-1', 'orig-2')
         order by origen_id`,
        [ANA],
      );
      assert.equal(filas.rowCount, 2);
      assert.equal(filas.rows[0].origen_id, "orig-1");
      assert.equal(filas.rows[0].fecha, "2026-05-02");
      assert.equal(filas.rows[0].tema, "Álgebra");
      assert.equal(filas.rows[0].minutos, 25);
      assert.equal(new Date(filas.rows[0].creadoEn).toISOString(), creadoEn);
      assert.equal(filas.rows[1].origen_id, "orig-2");
    });
  });

  await t.test("creadoEn: acepta número de milisegundos y cadena ISO dentro de rango", async () => {
    await enTransaccion(cliente, async () => {
      const ms = Date.parse("2024-03-10T10:00:00.000Z");
      const iso = "2023-06-15T08:30:00.000Z";
      const res = await importar({
        cliente,
        email: "ana@ejemplo.test",
        datos: [
          { id: "creado-num", fecha: "2026-06-01", tema: "Milisegundos", minutos: 10, creadoEn: ms },
          { id: "creado-iso", fecha: "2026-06-01", tema: "ISO", minutos: 10, creadoEn: iso },
        ],
        dryRun: false,
      });

      assert.equal(res.importadas, 2);
      const filas = await cliente.query(
        `select origen_id, "creadoEn"
         from public.sesiones_estudio
         where usuario_id = $1 and origen_id in ('creado-num', 'creado-iso')`,
        [ANA],
      );
      assert.equal(filas.rowCount, 2);
      const porOrigen = new Map(filas.rows.map((f) => [f.origen_id, f.creadoEn]));
      assert.equal(new Date(porOrigen.get("creado-num")).toISOString(), new Date(ms).toISOString());
      assert.equal(new Date(porOrigen.get("creado-iso")).toISOString(), iso);
    });
  });

  await t.test("creadoEn fuera de rango o ilegible: usa el instante del servidor", async () => {
    await enTransaccion(cliente, async () => {
      const antes = Date.now();
      const res = await importar({
        cliente,
        email: "ana@ejemplo.test",
        datos: [
          // Antes del mínimo permitido (2000-01-01).
          { id: "creado-antiguo", fecha: "2026-06-02", tema: "Antiguo", minutos: 10, creadoEn: Date.parse("1999-12-31T23:59:59Z") },
          // Muy en el futuro (más de un día por delante).
          { id: "creado-futuro", fecha: "2026-06-02", tema: "Futuro", minutos: 10, creadoEn: Date.now() + 30 * 24 * 60 * 60 * 1000 },
          // Texto que no es una fecha.
          { id: "creado-basura", fecha: "2026-06-02", tema: "Basura", minutos: 10, creadoEn: "no es una fecha" },
        ],
        dryRun: false,
      });

      assert.equal(res.importadas, 3);
      assert.equal(res.invalidas, 0);

      const filas = await cliente.query(
        `select origen_id, "creadoEn"
         from public.sesiones_estudio
         where usuario_id = $1
           and origen_id in ('creado-antiguo', 'creado-futuro', 'creado-basura')`,
        [ANA],
      );
      assert.equal(filas.rowCount, 3);
      const despues = Date.now();
      for (const fila of filas.rows) {
        const instante = new Date(fila.creadoEn).getTime();
        assert.ok(
          instante >= antes - 1000 && instante <= despues + 1000,
          `"${fila.origen_id}" debería llevar el instante del servidor`,
        );
      }
    });
  });

  await t.test("acepta la clave objetivoSemanal del Anexo C (y prefiere objetivo)", async () => {
    await enTransaccion(cliente, async () => {
      await cliente.query("delete from public.objetivos where usuario_id = $1", [ANA]);

      const conClaveDocumentada = await importar({
        cliente,
        email: "ana@ejemplo.test",
        datos: {
          formato: "diario-de-estudio/export",
          version: 1,
          sesiones: [],
          objetivoSemanal: 250,
        },
        dryRun: false,
      });
      assert.equal(conClaveDocumentada.objetivo, "importado");
      const obj = await cliente.query(
        "select minutos from public.objetivos where usuario_id = $1",
        [ANA],
      );
      assert.equal(obj.rows[0].minutos, 250);

      // Si llegan las dos claves, manda `objetivo`.
      const ambas = await importar({
        cliente,
        email: "ana@ejemplo.test",
        datos: { sesiones: [], objetivo: 400, objetivoSemanal: 250 },
        objetivo: "importar",
        dryRun: false,
      });
      assert.equal(ambas.objetivo, "importado");
      const objFinal = await cliente.query(
        "select minutos from public.objetivos where usuario_id = $1",
        [ANA],
      );
      assert.equal(objFinal.rows[0].minutos, 400);
    });
  });

  await t.test("reimportación no duplica (idempotente)", async () => {
    await enTransaccion(cliente, async () => {
      const datos = {
        formato: "diario-de-estudio/export",
        version: 1,
        sesiones: [
          { id: "re-1", fecha: "2026-05-04", tema: "Repaso", minutos: 15 },
          { id: "re-2", fecha: "2026-05-05", tema: "Lectura", minutos: 20 },
        ],
        objetivo: null,
      };
      const primera = await importar({ cliente, email: "ana@ejemplo.test", datos, dryRun: false });
      const segunda = await importar({ cliente, email: "ana@ejemplo.test", datos, dryRun: false });

      assert.equal(primera.importadas, 2);
      assert.equal(segunda.importadas, 0);
      assert.equal(segunda.omitidas, 2);

      const cuenta = await cliente.query(
        "select count(*)::int as n from public.sesiones_estudio where usuario_id = $1 and origen_id in ('re-1','re-2')",
        [ANA],
      );
      assert.equal(cuenta.rows[0].n, 2);
    });
  });

  await t.test("sesiones inválidas se omiten y una futura válida se acepta", async () => {
    await enTransaccion(cliente, async () => {
      const res = await importar({
        cliente,
        email: "ana@ejemplo.test",
        datos: [
          { id: "mala-fecha", fecha: "2026-02-30", tema: "Mal", minutos: 10 },
          { id: "mala-tema", fecha: "2026-05-06", tema: "   ", minutos: 10 },
          { id: "malo-min", fecha: "2026-05-06", tema: "Cero", minutos: 0 },
          { id: "malo-nan", fecha: "2026-05-06", tema: "NaN", minutos: "x" },
          { id: "futura-ok", fecha: "2099-01-01", tema: "Futuro", minutos: 10 },
        ],
        dryRun: false,
      });

      assert.equal(res.total, 5);
      assert.equal(res.invalidas, 4);
      assert.equal(res.importadas, 1);

      const fila = await cliente.query(
        "select fecha::text as fecha from public.sesiones_estudio where usuario_id = $1 and origen_id = 'futura-ok'",
        [ANA],
      );
      assert.equal(fila.rowCount, 1);
      assert.equal(fila.rows[0].fecha, "2099-01-01");
    });
  });

  await t.test("id ausente genera hash estable y no duplica al reimportar", async () => {
    await enTransaccion(cliente, async () => {
      const sesion = { fecha: "2026-05-07", tema: "Sin id", minutos: 45, creadoEn: "2024-01-01T00:00:00Z" };
      const esperado = hashOrigen(sesion);
      const datos = { sesiones: [ { ...sesion } ], objetivo: null };

      const primera = await importar({ cliente, email: "ana@ejemplo.test", datos, dryRun: false });
      const segunda = await importar({ cliente, email: "ana@ejemplo.test", datos, dryRun: false });

      assert.equal(primera.importadas, 1);
      assert.equal(segunda.importadas, 0);
      assert.equal(segunda.omitidas, 1);

      const fila = await cliente.query(
        "select origen_id from public.sesiones_estudio where usuario_id = $1 and origen_id = $2",
        [ANA, esperado],
      );
      assert.equal(fila.rowCount, 1);
    });
  });

  await t.test("acepta array crudo y número suelto como objetivo", async () => {
    await enTransaccion(cliente, async () => {
      // Quitar objetivo de Ana para poder importar el número suelto sin conflicto.
      await cliente.query("delete from public.objetivos where usuario_id = $1", [ANA]);
      const resSes = await importar({
        cliente,
        email: "ana@ejemplo.test",
        datos: [{ id: "raw-1", fecha: "2026-05-08", tema: "Raw", minutos: 10 }],
        dryRun: false,
      });
      assert.equal(resSes.importadas, 1);

      const resObj = await importar({
        cliente,
        email: "ana@ejemplo.test",
        datos: 120,
        dryRun: false,
      });
      assert.equal(resObj.objetivo, "importado");
      const obj = await cliente.query("select minutos from public.objetivos where usuario_id = $1", [ANA]);
      assert.equal(obj.rows[0].minutos, 120);
    });
  });

  await t.test("cuenta inexistente aborta sin escribir", async () => {
    await enTransaccion(cliente, async () => {
      await assert.rejects(
        () => importar({ cliente, email: "nadie@ejemplo.test", datos: [{ id: "x", fecha: "2026-05-01", tema: "X", minutos: 1 }], dryRun: false }),
        /no existe/i,
      );
    });
  });

  await t.test("cuenta sin verificar aborta sin escribir", async () => {
    await enTransaccion(cliente, async () => {
      await cliente.query("update public.usuarios set email_verificado = false where id = $1", [ANA]);
      await assert.rejects(
        () => importar({ cliente, email: "ana@ejemplo.test", datos: [{ id: "x2", fecha: "2026-05-01", tema: "X", minutos: 1 }], dryRun: false }),
        /no está verificada|no verificada|verific/i,
      );
      const cuenta = await cliente.query(
        "select count(*)::int as n from public.sesiones_estudio where usuario_id = $1 and origen_id = 'x2'",
        [ANA],
      );
      assert.equal(cuenta.rows[0].n, 0);
    });
  });

  await t.test("objetivo existente: sin flag aborta; conservar mantiene; importar actualiza; valida rango", async () => {
    await enTransaccion(cliente, async () => {
      await cliente.query(
        "insert into public.objetivos (usuario_id, minutos) values ($1, 300) on conflict (usuario_id) do update set minutos = 300",
        [ANA],
      );

      await assert.rejects(
        () => importar({ cliente, email: "ana@ejemplo.test", datos: { sesiones: [], objetivo: 200 }, dryRun: false }),
        /objetivo/i,
      );

      const conservado = await importar({
        cliente,
        email: "ana@ejemplo.test",
        datos: { sesiones: [], objetivo: 200 },
        objetivo: "conservar",
        dryRun: false,
      });
      assert.equal(conservado.objetivo, "conservado");
      const trasConservar = await cliente.query("select minutos from public.objetivos where usuario_id = $1", [ANA]);
      assert.equal(trasConservar.rows[0].minutos, 300);

      const importado = await importar({
        cliente,
        email: "ana@ejemplo.test",
        datos: { sesiones: [], objetivo: 200 },
        objetivo: "importar",
        dryRun: false,
      });
      assert.equal(importado.objetivo, "importado");
      const trasImportar = await cliente.query("select minutos from public.objetivos where usuario_id = $1", [ANA]);
      assert.equal(trasImportar.rows[0].minutos, 200);

      await assert.rejects(
        () => importar({ cliente, email: "ana@ejemplo.test", datos: { sesiones: [], objetivo: 0 }, objetivo: "importar", dryRun: false }),
        /objetivo/i,
      );
    });
  });
});
