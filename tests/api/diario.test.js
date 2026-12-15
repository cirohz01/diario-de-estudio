// Contrato e integración de la API del diario (T5).
// Necesita Supabase local (`npx supabase start`) y usa el dev server de Astro.

import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";

import {
  ANA,
  BRUNO,
  conectar,
  enTransaccion,
} from "../ayuda/base-datos.js";

const PUERTO = 4323;
const BASE = `http://localhost:${PUERTO}`;

let servidor;
let cliente;

async function puertoLibre(puerto) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once("error", () => resolve(false));
    s.once("listening", () => s.close(() => resolve(true)));
    s.listen(puerto, "127.0.0.1");
  });
}

async function esperarServidor(url, ms = 60000) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {
      // aún arrancando
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`El servidor de Astro no arrancó en ${ms} ms`);
}

async function arrancarServidor() {
  const libre = await puertoLibre(PUERTO);
  assert.ok(libre, `El puerto ${PUERTO} está ocupado; libera el puerto y vuelve a lanzar los tests.`);

  // Ejecutamos el binario local directamente para evitar el wrapper de npx,
  // que en Windows puede quedarse colgado o no propagar bien la salida.
  const binAstro = "node_modules/astro/bin/astro.mjs";
  servidor = spawn(process.execPath, [binAstro, "dev", "--port", String(PUERTO), "--host", "127.0.0.1"], {
    cwd: process.cwd(),
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env },
  });

  let salida = "";
  servidor.stdout.on("data", (d) => { salida += d.toString(); });
  servidor.stderr.on("data", (d) => { salida += d.toString(); });

  servidor.on("exit", (code) => {
    if (code !== null && code !== 0 && !salida.includes("ready")) {
      // se verá en el timeout/errores
    }
  });

  await esperarServidor(`${BASE}/api/salud`, 90000);
}

async function pararServidor() {
  const proc = servidor;
  if (!proc) return;
  servidor = undefined;

  // Cerrar los pipes para no dejar el event loop vivo aunque el proceso cuelgue.
  proc.stdout?.destroy();
  proc.stderr?.destroy();

  const salido = new Promise((resolve) => {
    if (proc.exitCode !== null || proc.signalCode !== null) return resolve();
    proc.once("exit", resolve);
    proc.once("error", resolve);
  });

  if (process.platform === "win32") {
    await new Promise((resolve) => {
      const killer = spawn("taskkill", ["/pid", String(proc.pid), "/T", "/F"], {
        stdio: "ignore",
      });
      killer.once("exit", resolve);
      killer.once("error", resolve);
    });
  } else {
    try {
      proc.kill("SIGTERM");
    } catch {
      // ya salió
    }
  }

  await Promise.race([salido, new Promise((r) => setTimeout(r, 5000))]);
}

async function limpiarLimitesPrueba() {
  // Los tests hacen varios logins con las mismas cuentas; limpiamos los límites
  // de login para no agotar el rate limit (5/15 min) entre pruebas.
  // `login%` (sin ':') cubre ambas claves del login: `login:<email>` y `login-ip:<ip>`.
  await cliente.query("delete from public.limites where clave like 'login%'");
}

async function login(email, password) {
  await limpiarLimitesPrueba();

  const respuesta = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: BASE },
    body: JSON.stringify({ email, password }),
  });
  const cuerpo = await respuesta.json();
  const cookie = (respuesta.headers.getSetCookie?.() ?? [])
    .map((c) => c.split(";")[0])
    .join("; ");
  return { estado: respuesta.status, cuerpo, cookie, respuesta };
}

function cabeceras(cookie) {
  return {
    "content-type": "application/json",
    origin: BASE,
    cookie,
  };
}

const SESION_ANA = {
  id: "11111111-1111-4111-8111-111111111101",
  fecha: "2026-12-10",
  tema: "Álgebra lineal",
  minutos: 45,
};

test.before(async () => {
  // Comprobar que Supabase local responde antes de arrancar Astro.
  try {
    cliente = await conectar();
  } catch (error) {
    throw new Error(
      "No se pudo conectar a Supabase local (¿has ejecutado `npx supabase start`?). " +
        String(error.message || error),
    );
  }
  // Limpieza defensiva: ejecuciones interrumpidas pueden dejar límites/objetivos sucios.
  // `login%` (sin ':') cubre ambas claves del login: `login:<email>` y `login-ip:<ip>`.
  await cliente.query("delete from public.limites where clave like 'login%' or clave like 'escritura:%'");
  await cliente.query(
    "insert into public.objetivos (usuario_id, minutos) values ($1, 300) on conflict (usuario_id) do update set minutos = excluded.minutos",
    [ANA],
  );
  await arrancarServidor();
});

test.after(async () => {
  await pararServidor();
  if (cliente) await cliente.end();
});

test("GET /api/salud responde sin auth y sin datos personales", async () => {
  const r = await fetch(`${BASE}/api/salud`);
  assert.equal(r.status, 200);
  const cuerpo = await r.json();
  assert.deepEqual(cuerpo, { ok: true });
  assert.equal(r.headers.get("cache-control")?.includes("no-store"), true);
});

test("cada respuesta lleva X-Request-Id y dos peticiones tienen ids distintos", async () => {
  const primera = await fetch(`${BASE}/api/salud`);
  const segunda = await fetch(`${BASE}/api/salud`);
  const idPrimera = primera.headers.get("x-request-id");
  const idSegunda = segunda.headers.get("x-request-id");

  const formatoUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  assert.match(idPrimera ?? "", formatoUuid);
  assert.match(idSegunda ?? "", formatoUuid);
  assert.notEqual(idPrimera, idSegunda);

  // También en las respuestas tempranas del middleware (401 sin sesión).
  const sinSesion = await fetch(`${BASE}/api/diario`);
  assert.equal(sinSesion.status, 401);
  assert.match(sinSesion.headers.get("x-request-id") ?? "", formatoUuid);
});

test("GET /api/diario sin sesión devuelve 401", async () => {
  const r = await fetch(`${BASE}/api/diario`);
  assert.equal(r.status, 401);
  const cuerpo = await r.json();
  assert.equal(cuerpo.ok, false);
  assert.match(cuerpo.mensaje, /iniciar sesión/i);
});

test("POST /api/sesiones sin sesión devuelve 401", async () => {
  const r = await fetch(`${BASE}/api/sesiones`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: BASE },
    body: JSON.stringify(SESION_ANA),
  });
  assert.equal(r.status, 401);
});

test("PUT /api/objetivo sin sesión devuelve 401", async () => {
  const r = await fetch(`${BASE}/api/objetivo`, {
    method: "PUT",
    headers: { "content-type": "application/json", origin: BASE },
    body: JSON.stringify({ minutos: 300 }),
  });
  assert.equal(r.status, 401);
});

test("POST /api/sesiones con Origin ajeno devuelve 403 y no escribe", async () => {
  const sesion = await login("ana@ejemplo.test", "clave-de-ana-1");
  const id = "11111111-1111-4111-8111-111111111103";
  await cliente.query("delete from public.sesiones_estudio where id = $1", [id]);

  try {
    const r = await fetch(`${BASE}/api/sesiones`, {
      method: "POST",
      headers: { ...cabeceras(sesion.cookie), origin: "https://ajeno.invalid" },
      body: JSON.stringify({
        id,
        fecha: "2026-12-10",
        tema: "No debe guardarse",
        minutos: 10,
      }),
    });
    assert.equal(r.status, 403);
    assert.deepEqual(await r.json(), {
      ok: false,
      mensaje: "Origen no permitido.",
    });

    const { rows } = await cliente.query(
      "select id from public.sesiones_estudio where id = $1",
      [id],
    );
    assert.equal(rows.length, 0);
  } finally {
    await cliente.query("delete from public.sesiones_estudio where id = $1", [id]);
  }
});

test("POST /api/sesiones valida cuerpo JSON inválido", async () => {
  const sesion = await login("ana@ejemplo.test", "clave-de-ana-1");
  assert.equal(sesion.estado, 200);
  const r = await fetch(`${BASE}/api/sesiones`, {
    method: "POST",
    headers: { ...cabeceras(sesion.cookie), "content-type": "application/json" },
    body: "{no es json",
  });
  assert.equal(r.status, 400);
  const cuerpo = await r.json();
  assert.equal(cuerpo.ok, false);
});

test("POST /api/sesiones rechaza datos inválidos con 422 y errores por campo", async () => {
  const sesion = await login("ana@ejemplo.test", "clave-de-ana-1");

  // id inválido: se rechaza antes de validar el resto
  const rId = await fetch(`${BASE}/api/sesiones`, {
    method: "POST",
    headers: cabeceras(sesion.cookie),
    body: JSON.stringify({ id: "no-es-uuid", fecha: "2026-12-10", tema: "Algo", minutos: 10 }),
  });
  assert.equal(rId.status, 422);
  const cuerpoId = await rId.json();
  assert.equal(cuerpoId.ok, false);
  assert.ok(cuerpoId.errores.id);

  // campos inválidos (con id válido)
  const r = await fetch(`${BASE}/api/sesiones`, {
    method: "POST",
    headers: cabeceras(sesion.cookie),
    body: JSON.stringify({ id: "11111111-1111-4111-8111-111111111102", fecha: "ayer", tema: "   ", minutos: 0 }),
  });
  assert.equal(r.status, 422);
  const cuerpo = await r.json();
  assert.equal(cuerpo.ok, false);
  assert.equal(typeof cuerpo.errores, "object");
  assert.ok(cuerpo.errores.fecha);
  assert.ok(cuerpo.errores.tema);
  assert.ok(cuerpo.errores.minutos);
});

test("flujo autenticado: crear sesión, listar diario, idempotencia y aislamiento", async () => {
  const ana = await login("ana@ejemplo.test", "clave-de-ana-1");
  const bruno = await login("bruno@ejemplo.test", "clave-de-bruno-1");
  assert.equal(ana.estado, 200);
  assert.equal(bruno.estado, 200);

  // Limpieza previa por si quedó de otra ejecución (los tests API no usan transacción).
  await cliente.query("delete from public.sesiones_estudio where id = $1", [SESION_ANA.id]);

  // Crear sesión
  const creada = await fetch(`${BASE}/api/sesiones`, {
    method: "POST",
    headers: cabeceras(ana.cookie),
    body: JSON.stringify({ ...SESION_ANA, usuario_id: BRUNO, creadoEn: "2000-01-01T00:00:00Z" }),
  });
  assert.equal(creada.status, 201);
  const cuerpoCreada = await creada.json();
  assert.equal(cuerpoCreada.ok, true);
  assert.equal(cuerpoCreada.sesion.id, SESION_ANA.id);
  assert.equal(cuerpoCreada.sesion.fecha, SESION_ANA.fecha);
  assert.equal(cuerpoCreada.sesion.tema, SESION_ANA.tema);
  assert.equal(cuerpoCreada.sesion.minutos, 45);
  assert.ok(cuerpoCreada.sesion.creadoEn);
  // usuario_id no aparece en la respuesta pública
  assert.equal(cuerpoCreada.sesion.usuario_id, undefined);

  // Idempotencia: mismo id, misma respuesta útil, sin duplicar
  const repetida = await fetch(`${BASE}/api/sesiones`, {
    method: "POST",
    headers: cabeceras(ana.cookie),
    body: JSON.stringify(SESION_ANA),
  });
  assert.equal(repetida.status, 200);
  const cuerpoRepetida = await repetida.json();
  assert.equal(cuerpoRepetida.sesion.id, SESION_ANA.id);

  const { rows: filas } = await cliente.query(
    "select id, usuario_id, \"creadoEn\" from public.sesiones_estudio where id = $1",
    [SESION_ANA.id],
  );
  assert.equal(filas.length, 1);
  assert.equal(filas[0].usuario_id, ANA);
  // creadoEn lo pone el servidor, no el cliente
  assert.notEqual(new Date(filas[0].creadoEn).toISOString(), "2000-01-01T00:00:00.000Z");

  // Bruno no puede ver la sesión de Ana en su diario
  const diarioBruno = await fetch(`${BASE}/api/diario`, { headers: { cookie: bruno.cookie } });
  assert.equal(diarioBruno.status, 200);
  const cuerpoBruno = await diarioBruno.json();
  assert.equal(cuerpoBruno.ok, true);
  assert.ok(!cuerpoBruno.sesiones.some((s) => s.id === SESION_ANA.id));

  // Ana sí la ve
  const diarioAna = await fetch(`${BASE}/api/diario`, { headers: { cookie: ana.cookie } });
  const cuerpoAna = await diarioAna.json();
  const encontrada = cuerpoAna.sesiones.find((s) => s.id === SESION_ANA.id);
  assert.ok(encontrada);
  assert.equal(encontrada.tema, "Álgebra lineal");

  // Un id de Ana no puede ser reclamado por Bruno: 404 genérico, sin sobrescribir
  const conflicto = await fetch(`${BASE}/api/sesiones`, {
    method: "POST",
    headers: cabeceras(bruno.cookie),
    body: JSON.stringify({ ...SESION_ANA, tema: "Robo" }),
  });
  assert.equal(conflicto.status, 404);
  const cuerpoConflicto = await conflicto.json();
  assert.equal(cuerpoConflicto.ok, false);
  assert.ok(!/bruno|ana@|usuario_id/i.test(JSON.stringify(cuerpoConflicto)));

  const { rows: trasConflicto } = await cliente.query(
    "select usuario_id, tema from public.sesiones_estudio where id = $1",
    [SESION_ANA.id],
  );
  assert.equal(trasConflicto.length, 1);
  assert.equal(trasConflicto[0].usuario_id, ANA);
  assert.equal(trasConflicto[0].tema, "Álgebra lineal");

  // Limpieza
  await cliente.query("delete from public.sesiones_estudio where id = $1", [SESION_ANA.id]);
});

test("objetivo: PUT valida, guarda por usuario, DELETE es idempotente y aísla", async () => {
  const ana = await login("ana@ejemplo.test", "clave-de-ana-1");
  const bruno = await login("bruno@ejemplo.test", "clave-de-bruno-1");

  await cliente.query("delete from public.objetivos where usuario_id in ($1, $2)", [ANA, BRUNO]);

  const invalido = await fetch(`${BASE}/api/objetivo`, {
    method: "PUT",
    headers: cabeceras(ana.cookie),
    body: JSON.stringify({ minutos: 0 }),
  });
  assert.equal(invalido.status, 422);
  const cuerpoInvalido = await invalido.json();
  assert.equal(cuerpoInvalido.ok, false);
  assert.ok(cuerpoInvalido.errores.minutos);

  const puesto = await fetch(`${BASE}/api/objetivo`, {
    method: "PUT",
    headers: cabeceras(ana.cookie),
    body: JSON.stringify({ minutos: 300, usuario_id: BRUNO }),
  });
  assert.equal(puesto.status, 200);
  const cuerpoPuesto = await puesto.json();
  assert.equal(cuerpoPuesto.ok, true);
  assert.equal(cuerpoPuesto.objetivo.minutos, 300);

  // El objetivo se guardó para Ana, no para Bruno
  const { rows: objetivos } = await cliente.query(
    "select usuario_id, minutos from public.objetivos where usuario_id in ($1, $2) order by usuario_id",
    [ANA, BRUNO],
  );
  assert.equal(objetivos.length, 1);
  assert.equal(objetivos[0].usuario_id, ANA);
  assert.equal(objetivos[0].minutos, 300);

  // Bruno no ve el objetivo de Ana
  const diarioBruno = await fetch(`${BASE}/api/diario`, { headers: { cookie: bruno.cookie } });
  const cuerpoBruno = await diarioBruno.json();
  assert.equal(cuerpoBruno.objetivo, null);

  // DELETE idempotente
  const borrado = await fetch(`${BASE}/api/objetivo`, {
    method: "DELETE",
    headers: { origin: BASE, cookie: ana.cookie },
  });
  assert.equal(borrado.status, 204);

  const borradoOtraVez = await fetch(`${BASE}/api/objetivo`, {
    method: "DELETE",
    headers: { origin: BASE, cookie: ana.cookie },
  });
  assert.equal(borradoOtraVez.status, 204);

  const diarioAna = await fetch(`${BASE}/api/diario`, { headers: { cookie: ana.cookie } });
  const cuerpoAna = await diarioAna.json();
  assert.equal(cuerpoAna.objetivo, null);

  // Restaura el estado del seed para no afectar a otros tests.
  await cliente.query("delete from public.objetivos where usuario_id in ($1, $2)", [ANA, BRUNO]);
  await cliente.query(
    "insert into public.objetivos (usuario_id, minutos) values ($1, 300) on conflict (usuario_id) do update set minutos = excluded.minutos",
    [ANA],
  );
});

test("límite de escritura: bloquea la escritura 61 en una ventana", async () => {
  // Usamos la función real contra la DB directamente para no depender de 61 HTTPs lentos
  // y para no ensuciar datos. El endpoint ya está cableado (ver código) y el contrato
  // 429 se comprueba abajo a nivel de función.
  await enTransaccion(cliente, async () => {
    const clave = `escritura:${ANA}`;
    // Limpiar estado previo de esta clave dentro de la transacción (se deshace).
    await cliente.query("delete from public.limites where clave = $1", [clave]);
    for (let i = 0; i < 60; i++) {
      const { rows } = await cliente.query(
        "select public.consumir_limite($1, $2, $3) as entra",
        [clave, 60, 60],
      );
      assert.equal(rows[0].entra, true, `intento ${i + 1} debe entrar`);
    }
    const { rows } = await cliente.query(
      "select public.consumir_limite($1, $2, $3) as entra",
      [clave, 60, 60],
    );
    assert.equal(rows[0].entra, false, "el intento 61 debe bloquearse");
  });
});

test("POST /api/sesiones devuelve 429 cuando el límite de escritura está agotado", async () => {
  const ana = await login("ana@ejemplo.test", "clave-de-ana-1");
  const clave = `escritura:${ANA}`;
  // Agotar el límite directamente en DB (fuera de transacción) y limpiarlo al final.
  await cliente.query("delete from public.limites where clave = $1", [clave]);
  for (let i = 0; i < 60; i++) {
    await cliente.query("select public.consumir_limite($1, $2, $3)", [clave, 60, 60]);
  }
  try {
    const r = await fetch(`${BASE}/api/sesiones`, {
      method: "POST",
      headers: cabeceras(ana.cookie),
      body: JSON.stringify({
        id: "11111111-1111-4111-8111-111111111199",
        fecha: "2026-12-10",
        tema: "Debe bloquearse",
        minutos: 10,
      }),
    });
    assert.equal(r.status, 429);
    const cuerpo = await r.json();
    assert.equal(cuerpo.ok, false);
    assert.equal(cuerpo.reintentar_en, 60);
  } finally {
    await cliente.query("delete from public.limites where clave = $1", [clave]);
  }
});
