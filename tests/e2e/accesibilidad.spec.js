// Accesibilidad con axe: solo fallan las violaciones «serious» o «critical»;
// el resto se imprime como aviso. Además comprueba etiquetas de formulario y
// que el primer error del diario recibe el foco.

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { ANA_EMAIL, ANA_PASSWORD, entrar, ES_REMOTO } from "./ayuda.js";

test.skip(
  ES_REMOTO,
  "Solo en local. En remoto, usar tests/e2e/remoto.spec.js.",
);

async function analizar(page, ruta) {
  const resultado = await new AxeBuilder({ page }).analyze();
  const graves = resultado.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );

  for (const violacion of resultado.violations) {
    if (graves.includes(violacion)) continue;
    console.warn(
      `[axe aviso] ${ruta}: ${violacion.id} (${violacion.impact}) — ${violacion.help}`,
    );
  }

  expect(
    graves.map((v) => `${v.id} (${v.impact}): ${v.help}`),
    `Violaciones graves de axe en ${ruta}`,
  ).toEqual([]);
}

async function camposSinEtiqueta(page) {
  return page.evaluate(() => {
    const visibles = [...document.querySelectorAll("input, select, textarea")]
      .filter((el) => el.type !== "hidden")
      .filter((el) => el.getClientRects().length > 0);

    return visibles
      .filter((el) => {
        if (el.getAttribute("aria-label") || el.getAttribute("aria-labelledby")) {
          return false;
        }
        if (!el.id) return true;
        return !document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      })
      .map((el) => el.outerHTML);
  });
}

test.describe("Accesibilidad", () => {
  test("axe y formularios en las páginas públicas", async ({ page }) => {
    for (const ruta of ["/entrar", "/crear-cuenta", "/recuperar", "/privacidad"]) {
      await page.goto(ruta);
      // `main h1`: en `astro dev` la toolbar de Astro también añade h1.
      await expect(page.locator("main h1")).toBeVisible();
      await analizar(page, ruta);
      expect(
        await camposSinEtiqueta(page),
        `Campos sin etiqueta en ${ruta}`,
      ).toEqual([]);
    }
  });

  test("axe en el diario, etiquetas y foco en el primer error", async ({
    page,
  }) => {
    await entrar(page, ANA_EMAIL, ANA_PASSWORD);
    await analizar(page, "/");

    expect(await camposSinEtiqueta(page), "Campos sin etiqueta en /").toEqual([]);

    await page.fill("#fecha", "");
    await page.fill("#tema", "");
    await page.fill("#minutos", "");
    await page.click("#guardar-sesion");

    await expect(page.locator("#error-fecha")).not.toBeEmpty();
    await expect(page.locator("#error-tema")).not.toBeEmpty();
    await expect(page.locator("#error-minutos")).not.toBeEmpty();

    const foco = await page.evaluate(() => document.activeElement?.id ?? "");
    expect(foco).toBe("fecha");
  });
});
