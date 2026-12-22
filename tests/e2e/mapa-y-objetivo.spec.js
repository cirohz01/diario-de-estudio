// Regresiones tras la validación: RF-9 (primera carga del mapa a la derecha y
// día activo/scroll conservados al guardar), RF-10 (barra de progreso) y RF-5
// (aviso de sesión caducada). Las sesiones de prueba llevan tema "E2E " y se
// borran al terminar.

import { expect, test } from "@playwright/test";

import {
  ANA_EMAIL,
  ANA_PASSWORD,
  BRUNO_EMAIL,
  BRUNO_PASSWORD,
  borrarSesionesPorTema,
  cerrarSesion,
  crearSesion,
  entrar,
  ES_REMOTO,
  hoyLocal,
  temaUnico,
} from "./ayuda.js";

const tema = temaUnico("mapa");

test.skip(
  ES_REMOTO,
  "Escribe en la base: solo en local. En remoto, usar tests/e2e/remoto.spec.js.",
);

// Fecha local de hace N días, sin pasar por UTC.
function fechaHaceDias(dias) {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - dias);
  return hoyLocal(fecha);
}

test.afterAll(async () => {
  await borrarSesionesPorTema(tema);
});

test.describe("Mapa, objetivo y sesión caducada", () => {
  test("el mapa arranca a la derecha y conserva día activo y scroll al guardar", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await entrar(page, ANA_EMAIL, ANA_PASSWORD);

    const scroll = page.locator("#mapa-scroll");
    await expect
      .poll(() => scroll.evaluate((el) => el.scrollLeft))
      .toBeGreaterThan(0);

    // Se activa un día anterior a hoy; debe seguir activo tras guardar.
    const diaPrevio = fechaHaceDias(7);
    await page.locator(`#mapa-rejilla .dia[data-fecha="${diaPrevio}"]`).click();
    await expect(
      page.locator('#mapa-rejilla .dia[aria-selected="true"]'),
    ).toHaveAttribute("data-fecha", diaPrevio);

    const scrollAntes = await scroll.evaluate((el) => el.scrollLeft);
    expect(scrollAntes).toBeGreaterThan(0);

    await crearSesion(page, { fecha: hoyLocal(), tema, minutos: 15 });

    await expect(
      page.locator('#mapa-rejilla .dia[aria-selected="true"]'),
    ).toHaveAttribute("data-fecha", diaPrevio);
    const scrollDespues = await scroll.evaluate((el) => el.scrollLeft);
    expect(Math.abs(scrollDespues - scrollAntes)).toBeLessThanOrEqual(1);
    await expect(page.locator("#lista-sesiones")).toContainText(tema);
  });

  test("la barra de progreso no supera el 100 % y desaparece sin objetivo", async ({
    page,
  }) => {
    await entrar(page, ANA_EMAIL, ANA_PASSWORD);

    const barra = page.locator('[role="progressbar"]');
    await expect(barra).toBeVisible();
    await expect(barra).toHaveAttribute("aria-valuemin", "0");
    await expect(barra).toHaveAttribute("aria-valuemax", "100");

    const valor = Number(await barra.getAttribute("aria-valuenow"));
    expect(Number.isInteger(valor)).toBe(true);
    expect(valor).toBeGreaterThanOrEqual(0);
    expect(valor).toBeLessThanOrEqual(100);
    await expect(page.locator("#objetivo-porcentaje")).toHaveText(`${valor} %`);

    const anchos = await barra.evaluate((el) => {
      const relleno = el.firstElementChild;
      return {
        barra: el.clientWidth,
        relleno: relleno ? relleno.getBoundingClientRect().width : 0,
      };
    });
    expect(anchos.relleno).toBeLessThanOrEqual(anchos.barra + 1);

    // Bruno no tiene objetivo: ni barra ni porcentaje.
    await cerrarSesion(page);
    await entrar(page, BRUNO_EMAIL, BRUNO_PASSWORD);
    await expect(page.locator("#objetivo-porcentaje")).toHaveText(
      "Sin objetivo",
    );
    await expect(page.locator('[role="progressbar"]')).toBeHidden();
  });

  test("una sesión caducada avisa al volver, sin redirigir fuera", async ({
    page,
  }) => {
    await entrar(page, ANA_EMAIL, ANA_PASSWORD);

    await page.context().clearCookies();
    await page.goto("/");

    await expect(page).toHaveURL(/\/entrar\?/);
    await expect(page).toHaveURL(/sesion=caducada/);
    await expect(
      page.getByText("Tu sesión ha caducado. Vuelve a iniciar sesión."),
    ).toBeVisible();
    await expect(page.locator("#formulario-entrar")).toBeVisible();
  });
});
