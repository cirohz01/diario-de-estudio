// Recorrido completo con una cuenta nueva: alta, verificación desde Mailpit,
// login, primera sesión, racha, mes, objetivo, recarga, cierre y recuperación
// de contraseña. Al terminar, borra todo lo que ha creado.

import { expect, test } from "@playwright/test";

import {
  abrirEnlaceDelCorreo,
  borrarSesionesPorTema,
  borrarUsuario,
  cerrarSesion,
  correoUnico,
  crearSesion,
  entrar,
  ES_REMOTO,
  esperarCorreo,
  hoyLocal,
  temaUnico,
} from "./ayuda.js";

const email = correoUnico();
const passwordInicial = "clave-inicial-1";
const passwordNueva = "clave-nueva-2";
const tema = temaUnico("recorrido");

test.skip(
  ES_REMOTO,
  "Escribe y usa Mailpit: solo en local. En remoto, usar tests/e2e/remoto.spec.js.",
);

test.describe("Recorrido completo de una cuenta nueva", () => {
  test.afterAll(async () => {
    await borrarSesionesPorTema(tema);
    await borrarUsuario(email);
  });

  test("alta, verificación, sesión, objetivo, recarga, cierre y recuperación", async ({
    page,
    request,
  }) => {
    await test.step("registro y verificación del correo", async () => {
      await page.goto("/crear-cuenta");
      await page.fill("#email", email);
      await page.fill("#password", passwordInicial);
      await page.check("#edad");
      await page.check("#privacidad");
      await page.click('#formulario-alta button[type="submit"]');

      await expect(page.locator("#confirmacion")).toBeVisible();

      const correo = await esperarCorreo(request, email, "email");
      await abrirEnlaceDelCorreo(page, correo);

      await expect(page).toHaveURL("/");
      await expect(page.locator("#contenido-diario")).toBeVisible();
      await expect(page.locator("#sesiones-vacias")).toBeVisible();
      await expect(page.locator("#racha-numero")).toHaveText("0");
    });

    await test.step("primera sesión: racha y mes cambian", async () => {
      await crearSesion(page, { fecha: hoyLocal(), tema, minutos: 30 });

      await expect(page.locator("#racha-numero")).toHaveText("1");
      await expect(page.locator("#dias-mes")).toHaveText("1 día");
      await expect(page.locator("#minutos-semana")).toHaveText("30");
      await expect(page.locator("#lista-sesiones")).toContainText(tema);
    });

    await test.step("objetivo semanal", async () => {
      await page.fill("#objetivo", "300");
      await page.click("#guardar-objetivo");

      await expect(page.locator("#objetivo-porcentaje")).toHaveText("10 %");
      await expect(page.locator("#objetivo-detalle")).toContainText(
        "30 de 300 min",
      );
    });

    await test.step("recarga: los datos persisten", async () => {
      await page.reload();
      await expect(page.locator("#contenido-diario")).toBeVisible();

      await expect(page.locator("#racha-numero")).toHaveText("1");
      await expect(page.locator("#minutos-semana")).toHaveText("30");
      await expect(page.locator("#dias-mes")).toHaveText("1 día");
      await expect(page.locator("#objetivo-porcentaje")).toHaveText("10 %");
      await expect(page.locator("#lista-sesiones")).toContainText(tema);
    });

    await test.step("cierre de sesión", async () => {
      await cerrarSesion(page);
    });

    await test.step("recuperación de contraseña", async () => {
      await page.goto("/recuperar");
      await page.fill("#email", email);
      await page.click('#formulario-recuperar button[type="submit"]');
      await expect(page.locator("#mensaje")).toBeVisible();
      await expect(page.locator("#mensaje")).toContainText(
        "Si el email está registrado",
      );

      const correo = await esperarCorreo(request, email, "recovery");
      await abrirEnlaceDelCorreo(page, correo);

      await expect(page).toHaveURL(/\/restablecer$/);
      await page.fill("#password", passwordNueva);
      await page.fill("#password2", passwordNueva);
      await page.click('#formulario-restablecer button[type="submit"]');

      await expect(page).toHaveURL("/");
      await expect(page.locator("#contenido-diario")).toBeVisible();
    });

    await test.step("login con la contraseña nueva", async () => {
      await cerrarSesion(page);
      await entrar(page, email, passwordNueva);

      await expect(page.locator("#lista-sesiones")).toContainText(tema);
      await expect(page.locator("#objetivo-porcentaje")).toHaveText("10 %");
    });
  });
});
