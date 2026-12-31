// Utilidades de los tests E2E: fechas locales, login, correo de Mailpit y
// limpieza de la base de datos. Los datos de prueba llevan siempre el prefijo
// "E2E " en el tema y un correo `e2e-...@ejemplo.test` inventado.

import { expect } from "@playwright/test";

import { conectar } from "../ayuda/base-datos.js";

export const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:4321";
// Modo remoto: BASE_URL apunta a un servidor desplegado (staging). No se toca
// la base local ni Mailpit; los tests de escritura solo corren en local.
export const ES_REMOTO = Boolean(process.env.BASE_URL);
export const URL_MAILPIT =
  process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

// En local valen las del seed. En remoto se leen del entorno: el repositorio es
// público y las cuentas de staging no pueden usar contraseñas escritas en él.
function claveDePrueba(variable, local) {
  return ES_REMOTO ? (process.env[variable] ?? "") : local;
}

export const ANA_EMAIL = "ana@ejemplo.test";
export const ANA_PASSWORD = claveDePrueba(
  "E2E_ANA_PASSWORD",
  "clave-de-ana-1",
);
export const BRUNO_EMAIL = "bruno@ejemplo.test";
export const BRUNO_PASSWORD = claveDePrueba(
  "E2E_BRUNO_PASSWORD",
  "clave-de-bruno-1",
);

// Fecha local AAAA-MM-DD sin pasar por UTC.
export function hoyLocal(fecha = new Date()) {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${anio}-${mes}-${dia}`;
}

export function correoUnico() {
  return `e2e-${Date.now()}-${process.pid}@ejemplo.test`;
}

export function temaUnico(nombre) {
  return `E2E ${nombre} ${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

// Deja limpias las claves de los límites de auth y de escritura antes de cada
// ejecución. OJO: `login%` cubre `login:<email>` y `login-ip:<ip>`.
export async function limpiarLimites() {
  const cliente = await conectar();
  try {
    await cliente.query(
      `delete from public.limites
        where clave like 'login%'
           or clave like 'alta%'
           or clave like 'recuperar%'
           or clave like 'recuperacion%'
           or clave like 'reenvio%'
           or clave like 'escritura%'`,
    );
  } finally {
    await cliente.end();
  }
}

export async function borrarSesionesPorTema(tema) {
  const cliente = await conectar();
  try {
    await cliente.query(
      "delete from public.sesiones_estudio where tema like $1",
      [`${tema}%`],
    );
  } finally {
    await cliente.end();
  }
}

// Borra la cuenta de prueba y todo lo que cuelga de ella (FK en cascada).
export async function borrarUsuario(email) {
  const cliente = await conectar();
  try {
    await cliente.query("delete from public.recuperaciones where email = $1", [
      email,
    ]);
    await cliente.query("delete from auth.users where email = $1", [email]);
  } finally {
    await cliente.end();
  }
}

function urlDetalle(id) {
  return `${URL_MAILPIT}/api/v1/message/${encodeURIComponent(id)}`;
}

function extraerEnlace(texto) {
  const token = texto.match(/token_hash=([A-Za-z0-9._~%-]+)/);
  const tipo = texto.match(/(?:&amp;|&)type=([a-z]+)/);
  if (!token || !tipo) return null;
  return { token: decodeURIComponent(token[1]), tipo: tipo[1] };
}

// Espera a que Mailpit reciba un correo para `email` cuyo enlace sea del tipo
// indicado ("email" para confirmar la cuenta, "recovery" para recuperarla).
export async function esperarCorreo(request, email, tipoEsperado) {
  const limite = Date.now() + 30_000;
  const destinatario = email.toLowerCase();

  while (Date.now() < limite) {
    const respuesta = await request.get(`${URL_MAILPIT}/api/v1/messages`);
    if (respuesta.ok()) {
      const cuerpo = await respuesta.json();
      const propios = (cuerpo.messages ?? []).filter((m) =>
        (m.To ?? []).some(
          (destino) => (destino.Address ?? "").toLowerCase() === destinatario,
        ),
      );

      propios.sort(
        (a, b) => new Date(b.Created ?? 0) - new Date(a.Created ?? 0),
      );

      for (const mensaje of propios) {
        const detalle = await request.get(urlDetalle(mensaje.ID));
        if (!detalle.ok()) continue;
        const contenido = await detalle.json();
        const enlace = extraerEnlace(
          `${contenido.HTML ?? ""}\n${contenido.Text ?? ""}`,
        );
        if (enlace && enlace.tipo === tipoEsperado) {
          return { ...enlace, asunto: contenido.Subject ?? "" };
        }
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }

  throw new Error(`Mailpit no recibió el correo «${tipoEsperado}» a tiempo`);
}

// Navega al enlace del correo sobre el servidor de pruebas (127.0.0.1), no
// sobre el `SiteURL` de Supabase (localhost), para que la cookie quede en el
// mismo origen que el resto del recorrido.
export async function abrirEnlaceDelCorreo(page, enlace) {
  await page.goto(
    `/api/auth/verificar?token_hash=${encodeURIComponent(enlace.token)}&type=${encodeURIComponent(enlace.tipo)}`,
  );
}

// Borra solo los contadores de login. La suite E2E entra más veces que el
// límite real de 5/15 min por email o IP; ese límite (RNF-4) se prueba en
// `tests/api`, no aquí, y sin esta limpieza una pasada larga acaba en 429.
export async function limpiarLimitesLogin() {
  const cliente = await conectar();
  try {
    await cliente.query(
      "delete from public.limites where clave like 'login%'",
    );
  } finally {
    await cliente.end();
  }
}

export async function entrar(page, email, password) {
  // En remoto no se conecta a la base local: el límite de login de staging
  // (5/15 min por email e IP) se respeta espaciando los inicios de sesión.
  if (!ES_REMOTO) {
    await limpiarLimitesLogin();
  }
  await page.goto("/entrar");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click('#formulario-entrar button[type="submit"]');
  await expect(page).toHaveURL("/");
  await expect(page.locator("#contenido-diario")).toBeVisible();
}

export async function cerrarSesion(page) {
  await page.click("#cerrar-sesion");
  await expect(page).toHaveURL(/\/entrar$/);
  await expect(page.locator("#formulario-entrar")).toBeVisible();
}

export async function crearSesion(page, { fecha, tema, minutos }) {
  await page.fill("#fecha", fecha);
  await page.fill("#tema", tema);
  await page.fill("#minutos", String(minutos));
  await page.click("#guardar-sesion");
  await expect(page.locator("#aviso-estado")).toHaveText("Sesión guardada.");
}
