// Humo E2E de solo lectura contra un entorno remoto (staging).
// Solo se ejecuta con E2E_REMOTO=1 y BASE_URL apuntando a ese entorno.
// No crea sesiones ni cuentas, no escribe objetivos, no usa Mailpit y no toca
// la base local: así no se ensucia staging ni se depende de su service_role.
// Hace solo 2 inicios de sesión (Ana y Bruno), por debajo del límite de
// staging (5/15 min por email e IP); no se reutiliza `entrar` más veces.

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import {
  ANA_EMAIL,
  ANA_PASSWORD,
  BASE_URL,
  BRUNO_EMAIL,
  BRUNO_PASSWORD,
  cerrarSesion,
  entrar,
  hoyLocal,
} from "./ayuda.js";

test.skip(
  process.env.E2E_REMOTO !== "1",
  "Solo humo remoto: lanzar con E2E_REMOTO=1 y BASE_URL=https://staging.estudiaza.win",
);

// Temas de la semilla que permiten comprobar el aislamiento sin contar sesiones.
const TEMA_BRUNO = "Fundamentos de redes";
const TEMAS_ANA = ["Repaso de SQL", "Ejercicios de JavaScript", "Práctica de CSS"];

async function sinDesborde(page) {
  return page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    ventana: window.innerWidth,
  }));
}

async function analizarAxe(page, ruta) {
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

test.describe("Humo remoto de staging (solo lectura)", () => {
  test("diario, objetivo, aislamiento, mapa, axe y responsive", async ({
    browser,
  }) => {
    expect(
      Boolean(ANA_PASSWORD && BRUNO_PASSWORD),
      "Define E2E_ANA_PASSWORD y E2E_BRUNO_PASSWORD (ver tests/README.md)",
    ).toBe(true);

    const contextoAna = await browser.newContext({ baseURL: BASE_URL });
    const contextoBruno = await browser.newContext({ baseURL: BASE_URL });
    const ana = await contextoAna.newPage();
    const bruno = await contextoBruno.newPage();

    try {
      await test.step("Ana: login, sesiones, objetivo y barra", async () => {
        await entrar(ana, ANA_EMAIL, ANA_PASSWORD);

        await expect(ana.locator("#lista-sesiones .sesion").first()).toBeVisible();
        const sesionesAna = await ana.locator("#lista-sesiones .sesion").count();
        test.info().annotations.push({
          type: "sesiones-ana",
          description: `${sesionesAna} sesiones visibles en staging`,
        });
        expect(sesionesAna).toBeGreaterThan(0);

        // Aislamiento: Ana no ve la sesión de Bruno.
        await expect(ana.locator("#lista-sesiones")).not.toContainText(TEMA_BRUNO);

        // Objetivo de la semilla (300 min): texto con porcentaje y barra visible.
        await expect(ana.locator("#objetivo-porcentaje")).not.toHaveText(
          "Sin objetivo",
        );
        await expect(ana.locator("#objetivo-porcentaje")).toHaveText(/^\d+ %$/);
        await expect(ana.locator("#objetivo-detalle")).toContainText(
          "de 300 min",
        );
        const barra = ana.locator('[role="progressbar"]');
        await expect(barra).toBeVisible();
        await expect(barra).toHaveAttribute("aria-valuemin", "0");
        await expect(barra).toHaveAttribute("aria-valuemax", "100");
        const valor = Number(await barra.getAttribute("aria-valuenow"));
        expect(Number.isInteger(valor)).toBe(true);
        expect(valor).toBeGreaterThanOrEqual(0);
        expect(valor).toBeLessThanOrEqual(100);

        // «Este mes»: al menos un día con sesión (la semilla es de días hábiles).
        await expect(ana.locator("#dias-mes")).toHaveText(/^\d+ días?$/);

        // Mismo aislamiento en la respuesta de la API.
        const diarioAna = await (
          await contextoAna.request.get("/api/diario")
        ).json();
        expect(diarioAna.ok).toBe(true);
        expect(diarioAna.sesiones).toHaveLength(sesionesAna);
        expect(diarioAna.sesiones.map((s) => s.tema)).not.toContain(TEMA_BRUNO);
        expect(diarioAna.objetivo).not.toBeNull();
      });

      await test.step("Ana: mapa accesible por teclado", async () => {
        await ana.setViewportSize({ width: 1280, height: 900 });
        await expect(ana.locator("#mapa-scroll")).toBeVisible();

        const celdas = ana.locator("#mapa-rejilla .dia");
        const total = await celdas.count();
        const penultima = celdas.nth(total - 2);
        await penultima.focus();
        await expect(penultima).toHaveClass(/dia--activo/);

        await ana.keyboard.press("ArrowRight");

        const activa = ana.locator('#mapa-rejilla .dia[aria-selected="true"]');
        await expect(activa).toHaveCount(1);
        await expect(activa).toHaveAttribute("data-fecha", hoyLocal());
        await expect(ana.locator("#mapa-franja")).not.toBeEmpty();
      });

      await test.step("Ana: axe sin violaciones graves en /", async () => {
        await analizarAxe(ana, "/");
      });

      await test.step("Ana: responsive a 375 y 320 px sin desbordes", async () => {
        for (const ancho of [375, 320]) {
          await ana.setViewportSize({ width: ancho, height: 800 });
          await expect(ana.locator("#contenido-diario")).toBeVisible();
          await expect(ana.locator("#mapa-scroll")).toBeVisible();

          const medida = await sinDesborde(ana);
          expect(
            medida.scroll,
            `Desborde horizontal a ${ancho} px`,
          ).toBeLessThanOrEqual(medida.ventana);

          const mapa = await ana.evaluate(() => {
            const el = document.getElementById("mapa-scroll");
            return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
          });
          expect(
            mapa.scrollWidth,
            `El mapa debe tener scroll interno a ${ancho} px`,
          ).toBeGreaterThan(mapa.clientWidth);
        }
      });

      await test.step("Ana: cerrar sesión", async () => {
        await ana.setViewportSize({ width: 1280, height: 900 });
        await cerrarSesion(ana);
      });

      await test.step("Bruno: solo su sesión, sin objetivo ni datos de Ana", async () => {
        await entrar(bruno, BRUNO_EMAIL, BRUNO_PASSWORD);

        await expect(bruno.locator("#lista-sesiones .sesion")).toHaveCount(1);
        await expect(bruno.locator("#lista-sesiones")).toContainText(TEMA_BRUNO);
        for (const tema of TEMAS_ANA) {
          await expect(bruno.locator("#lista-sesiones")).not.toContainText(tema);
        }

        const diarioBruno = await (
          await contextoBruno.request.get("/api/diario")
        ).json();
        expect(diarioBruno.ok).toBe(true);
        expect(diarioBruno.sesiones).toHaveLength(1);
        expect(diarioBruno.sesiones[0].tema).toBe(TEMA_BRUNO);
        expect(diarioBruno.objetivo).toBeNull();

        // La semilla de staging tiene la fecha del día en que se cargó, así que
        // «Este mes» solo cuenta la sesión de Bruno mientras dure ese mes.
        const mesActual = hoyLocal().slice(0, 7);
        const esDeEsteMes =
          diarioBruno.sesiones[0].fecha.slice(0, 7) === mesActual;
        await expect(bruno.locator("#dias-mes")).toHaveText(
          esDeEsteMes ? "1 día" : "0 días",
        );

        // Sin objetivo: texto y barra oculta.
        await expect(bruno.locator("#objetivo-porcentaje")).toHaveText(
          "Sin objetivo",
        );
        await expect(bruno.locator('[role="progressbar"]')).toBeHidden();

        // Responsive también en la vista sin objetivo.
        for (const ancho of [375, 320]) {
          await bruno.setViewportSize({ width: ancho, height: 800 });
          await expect(bruno.locator("#contenido-diario")).toBeVisible();
          const medida = await sinDesborde(bruno);
          expect(
            medida.scroll,
            `Desborde horizontal de Bruno a ${ancho} px`,
          ).toBeLessThanOrEqual(medida.ventana);
        }
      });

      await test.step("Bruno: cerrar sesión", async () => {
        await bruno.setViewportSize({ width: 1280, height: 900 });
        await cerrarSesion(bruno);
      });
    } finally {
      await contextoAna.close();
      await contextoBruno.close();
    }
  });
});
