// Pruebas negativas de autenticación (spec 002). Solo en local: crean cuentas
// ficticias, leen Mailpit y retocan fechas en la base de datos local.

import { expect, test } from "@playwright/test";

import { conectar } from "../ayuda/base-datos.js";
import {
  BASE_URL,
  ES_REMOTO,
  borrarUsuario,
  correoUnico,
  esperarCorreo,
  limpiarLimites,
  limpiarLimitesLogin,
} from "./ayuda.js";

const CLAVE = "Clave-inicial-1";
const CLAVE_NUEVA = "Clave-cambiada-2";

test.skip(ES_REMOTO, "solo en local");

let creados = [];
let contextos = [];

test.beforeEach(async () => {
  await limpiarLimites();
});

test.afterEach(async () => {
  for (const contexto of contextos) await contexto.close();
  contextos = [];
  for (const email of creados) await borrarUsuario(email);
  creados = [];
});

async function sql(consulta, valores) {
  const cliente = await conectar();
  try {
    return (await cliente.query(consulta, valores)).rows;
  } finally {
    await cliente.end();
  }
}

// Un «dispositivo»: contexto propio, con sus cookies.
async function dispositivo(browser) {
  const contexto = await browser.newContext({ baseURL: BASE_URL });
  contextos.push(contexto);
  const cabeceras = { origin: BASE_URL };
  return {
    contexto,
    post: (ruta, data = {}) =>
      contexto.request.post(ruta, { data, headers: cabeceras }),
    abrir: ({ token }, tipo) =>
      contexto.request.get(
        `/api/auth/verificar?token_hash=${encodeURIComponent(token)}&type=${tipo}`,
        { maxRedirects: 0 },
      ),
    estadoDiario: async () =>
      (await contexto.request.get("/api/diario")).status(),
  };
}

async function entrarComo(browser, email, password = CLAVE) {
  await limpiarLimitesLogin();
  const equipo = await dispositivo(browser);
  const respuesta = await equipo.post("/api/auth/login", { email, password });
  return { ...equipo, estadoLogin: respuesta.status() };
}

async function cuentaNueva(browser, request) {
  const email = correoUnico();
  creados.push(email);
  const equipo = await dispositivo(browser);
  const alta = await equipo.post("/api/auth/registro", {
    email,
    password: CLAVE,
    edad: true,
    privacidad: true,
  });
  expect(alta.status()).toBe(200);
  const correo = await esperarCorreo(request, email, "email");
  const verificado = await equipo.abrir(correo, "email");
  expect(verificado.headers().location).toBe("/");
  return email;
}

async function pedirRecuperacion(browser, request, email) {
  // Supabase local exige 1 s entre correos a la misma cuenta.
  await new Promise((resolve) => setTimeout(resolve, 1_500));
  const equipo = await dispositivo(browser);
  const respuesta = await equipo.post("/api/auth/recuperar", { email });
  expect(respuesta.status()).toBe(200);
  return esperarCorreo(request, email, "recovery");
}

test.describe("S1 · cambiar la contraseña", () => {
  test("control: el flujo de recuperación funciona y revoca las demás sesiones", async ({
    browser,
    request,
  }) => {
    const email = await cuentaNueva(browser, request);
    const otro = await entrarComo(browser, email);
    const correo = await pedirRecuperacion(browser, request, email);

    const equipo = await dispositivo(browser);
    const abierto = await equipo.abrir(correo, "recovery");
    expect(abierto.headers().location).toBe("/restablecer");
    const cambio = await equipo.post("/api/auth/restablecer", {
      password: CLAVE_NUEVA,
    });
    expect(cambio.status()).toBe(200);
    expect(await otro.estadoDiario()).toBe(401);
  });

  test("una sesión normal con la cookie inventada no puede cambiarla", async ({
    browser,
    request,
  }) => {
    const email = await cuentaNueva(browser, request);
    const equipo = await entrarComo(browser, email);
    await equipo.contexto.addCookies([
      { name: "recuperacion", value: "1", url: BASE_URL },
    ]);

    const cambio = await equipo.post("/api/auth/restablecer", {
      password: CLAVE_NUEVA,
    });

    expect(cambio.status()).toBe(403);
    expect((await entrarComo(browser, email)).estadoLogin).toBe(200);
  });

  test("el permiso de recuperación no se puede usar dos veces", async ({
    browser,
    request,
  }) => {
    const email = await cuentaNueva(browser, request);
    const correo = await pedirRecuperacion(browser, request, email);
    const equipo = await dispositivo(browser);
    await equipo.abrir(correo, "recovery");
    await equipo.post("/api/auth/restablecer", { password: CLAVE_NUEVA });
    await equipo.contexto.addCookies([
      { name: "recuperacion", value: "1", url: BASE_URL },
    ]);

    const segundo = await equipo.post("/api/auth/restablecer", {
      password: "Clave-tercera-3",
    });

    expect(segundo.status()).toBe(403);
  });

  test("el permiso caduca a los 15 minutos", async ({ browser, request }) => {
    const email = await cuentaNueva(browser, request);
    const correo = await pedirRecuperacion(browser, request, email);
    const equipo = await dispositivo(browser);
    await equipo.abrir(correo, "recovery");
    const caducadas = await sql(
      `update public.permisos_recuperacion p set caduca_en = now() - interval '1 second'
         from auth.users u where u.id = p.usuario_id and u.email = $1
       returning p.session_id`,
      [email],
    );
    expect(caducadas).toHaveLength(1);

    const cambio = await equipo.post("/api/auth/restablecer", {
      password: CLAVE_NUEVA,
    });

    expect(cambio.status()).toBe(403);
    expect((await entrarComo(browser, email)).estadoLogin).toBe(200);
  });
});

test.describe("S2 · enlace de recuperación de más de 1 h", () => {
  for (const tipo of ["recovery", "email", "magiclink", "signup"]) {
    test(`no inicia sesión con type=${tipo}`, async ({ browser, request }) => {
      const email = await cuentaNueva(browser, request);
      // Cuenta confirmada hace un día, como cualquier cuenta ya en uso.
      await sql(
        "update auth.users set email_confirmed_at = now() - interval '1 day' where email = $1",
        [email],
      );
      const correo = await pedirRecuperacion(browser, request, email);
      await sql(
        "update public.recuperaciones set solicitado_en = now() - interval '2 hours' where email = $1",
        [email],
      );

      const equipo = await dispositivo(browser);
      await equipo.abrir(correo, tipo);

      expect(await equipo.estadoDiario()).toBe(401);
    });
  }

  const envejecer = (email) =>
    sql(
      "update public.recuperaciones set solicitado_en = now() - interval '2 hours' where email = $1",
      [email],
    );

  test("rechazar un enlace caducado no cierra los demás dispositivos", async ({
    browser,
    request,
  }) => {
    const email = await cuentaNueva(browser, request);
    const otro = await entrarComo(browser, email);
    const correo = await pedirRecuperacion(browser, request, email);
    await envejecer(email);

    const equipo = await dispositivo(browser);
    await equipo.abrir(correo, "recovery");

    expect(await otro.estadoDiario()).toBe(200);
  });

  test("una petición que no envía correo no alarga el enlace anterior", async ({
    browser,
    request,
  }) => {
    const email = await cuentaNueva(browser, request);
    await pedirRecuperacion(browser, request, email);
    await envejecer(email);

    // Antes de 1 s desde el envío anterior el proveedor rechaza otro correo.
    await sql("update auth.users set recovery_sent_at = now() where email = $1", [
      email,
    ]);
    const equipo = await dispositivo(browser);
    await equipo.post("/api/auth/recuperar", { email });

    const [fila] = await sql(
      "select solicitado_en < now() - interval '1 hour' as vieja from public.recuperaciones where email = $1",
      [email],
    );
    expect(fila.vieja).toBe(true);
  });

  test("supuesto del plan: solo la primera confirmación cambia email_confirmed_at", async ({
    browser,
    request,
  }) => {
    const consulta = `select email_confirmed_at,
        extract(epoch from (last_sign_in_at - email_confirmed_at)) as segundos
      from auth.users where email = $1`;
    const email = await cuentaNueva(browser, request);
    const [alta] = await sql(consulta, [email]);
    test.info().annotations.push({
      type: "segundos entre confirmar e iniciar sesión (alta)",
      description: String(alta.segundos),
    });
    console.log("alta: segundos entre confirmación y sesión =", alta.segundos);
    expect(Math.abs(Number(alta.segundos))).toBeLessThan(5);

    const correo = await pedirRecuperacion(browser, request, email);
    const equipo = await dispositivo(browser);
    await equipo.abrir(correo, "email");
    const [despues] = await sql(consulta, [email]);
    console.log("recuperación usada como email: segundos =", despues.segundos);

    expect(despues.email_confirmed_at).toEqual(alta.email_confirmed_at);
  });
});

test.describe("S3 y S7 · cerrar sesión", () => {
  test("salir en un dispositivo no cierra el otro", async ({
    browser,
    request,
  }) => {
    const email = await cuentaNueva(browser, request);
    const uno = await entrarComo(browser, email);
    const dos = await entrarComo(browser, email);

    expect((await uno.post("/api/auth/logout")).status()).toBe(204);

    expect(await uno.estadoDiario()).toBe(401);
    expect(await dos.estadoDiario()).toBe(200);
  });

  test("las cookies de sesión se expiran al salir", async ({
    browser,
    request,
  }) => {
    const email = await cuentaNueva(browser, request);
    const equipo = await entrarComo(browser, email);

    const salida = await equipo.post("/api/auth/logout");
    const vaciadas = salida
      .headersArray()
      .filter((c) => c.name.toLowerCase() === "set-cookie")
      .map((c) => c.value)
      .filter((v) => /^sb-[^=]*-auth-token[^=]*=;/.test(v));

    expect(vaciadas.length).toBeGreaterThan(0);
    for (const cookie of vaciadas) expect(cookie).toMatch(/Max-Age=0/i);
  });
});
