// Responsive: sin desbordes horizontales a 375 y 320 px, mapa con scroll
// interno, aproximación a zoom 200 % (640×900) y navegación con teclado por el
// mapa con foco visible.

import { expect, test } from "@playwright/test";

import {
  ANA_EMAIL,
  ANA_PASSWORD,
  entrar,
  ES_REMOTO,
  hoyLocal,
} from "./ayuda.js";

test.skip(
  ES_REMOTO,
  "Solo en local. En remoto, usar tests/e2e/remoto.spec.js.",
);

async function sinDesborde(page) {
  return page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    ventana: window.innerWidth,
  }));
}

test.describe("Responsive y teclado", () => {
  test("375 px, 320 px, zoom 200 % y flechas del mapa", async ({ page }) => {
    await entrar(page, ANA_EMAIL, ANA_PASSWORD);

    for (const ancho of [375, 320]) {
      await page.setViewportSize({ width: ancho, height: 800 });
      await expect(page.locator("#mapa-scroll")).toBeVisible();

      const medida = await sinDesborde(page);
      expect(
        medida.scroll,
        `Desborde horizontal a ${ancho} px`,
      ).toBeLessThanOrEqual(medida.ventana);

      const mapa = await page.evaluate(() => {
        const el = document.getElementById("mapa-scroll");
        return {
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
          overflowX: getComputedStyle(el).overflowX,
        };
      });
      expect(mapa.overflowX).toBe("auto");
      expect(
        mapa.scrollWidth,
        `El mapa debe tener scroll interno a ${ancho} px`,
      ).toBeGreaterThan(mapa.clientWidth);
    }

    // Aproximación a zoom 200 %: viewport de 640×900 sin recortes del contenido.
    await page.setViewportSize({ width: 640, height: 900 });
    await expect(page.locator("#contenido-diario")).toBeVisible();

    const medida = await sinDesborde(page);
    expect(medida.scroll, "Desborde horizontal al 200 %").toBeLessThanOrEqual(
      medida.ventana,
    );

    const recorte = await page.evaluate(() => {
      const ancho = window.innerWidth;
      const hoja = document.querySelector(".hoja").getBoundingClientRect();
      return {
        izquierda: hoja.left,
        derecha: hoja.right,
        ancho,
      };
    });
    expect(recorte.izquierda).toBeGreaterThanOrEqual(0);
    expect(recorte.derecha).toBeLessThanOrEqual(recorte.ancho + 1);

    // Teclado: la penúltima celda es ayer y la flecha derecha activa hoy.
    await page.setViewportSize({ width: 1280, height: 900 });
    const celdas = page.locator("#mapa-rejilla .dia");
    const total = await celdas.count();
    const penultima = celdas.nth(total - 2);
    await penultima.focus();
    await expect(penultima).toHaveClass(/dia--activo/);

    await page.keyboard.press("ArrowRight");

    const activa = page.locator('#mapa-rejilla .dia[aria-selected="true"]');
    await expect(activa).toHaveCount(1);
    await expect(activa).toHaveAttribute("data-fecha", hoyLocal());
    await expect(page.locator("#mapa-franja")).not.toBeEmpty();

    const foco = await page.evaluate(() => {
      const el = document.activeElement;
      return {
        esCelda: Boolean(el && el.classList.contains("dia")),
        fecha: el?.dataset?.fecha ?? "",
        visible: Boolean(el && el.matches(":focus-visible")),
        contorno: el ? getComputedStyle(el).outlineStyle : "none",
      };
    });
    expect(foco.esCelda).toBe(true);
    expect(foco.fecha).toBe(hoyLocal());
    expect(foco.visible).toBe(true);
    expect(foco.contorno).not.toBe("none");
  });
});
