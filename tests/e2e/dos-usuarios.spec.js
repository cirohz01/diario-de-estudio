// Dos usuarios en dos contextos de navegador aislados: Ana crea una sesión y
// Bruno no debe verla ni en su lista, ni en su mapa, ni en sus totales, ni en
// su respuesta de /api/diario.

import { expect, test } from "@playwright/test";

import {
  ANA_EMAIL,
  ANA_PASSWORD,
  BASE_URL,
  BRUNO_EMAIL,
  BRUNO_PASSWORD,
  borrarSesionesPorTema,
  crearSesion,
  entrar,
  ES_REMOTO,
  hoyLocal,
  temaUnico,
} from "./ayuda.js";

const tema = temaUnico("aislamiento");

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

// Día dentro del rango del mapa que la semilla no toca (la semilla usa hoy,
// los 31 días anteriores y hoy + 3): así el nivel esperado no depende de la
// fecha. Con 45 min en un día vacío, el nivel es 3 (tramo 30–59 de mapa.js).
const diaVacio = fechaHaceDias(60);
const nivelEsperado = "3";

test.describe("Aislamiento entre dos usuarios", () => {
  test.afterAll(async () => {
    await borrarSesionesPorTema(tema);
  });

  test("la sesión de Ana no aparece en el diario de Bruno", async ({
    browser,
  }) => {
    const contextoAna = await browser.newContext({ baseURL: BASE_URL });
    const contextoBruno = await browser.newContext({ baseURL: BASE_URL });
    const ana = await contextoAna.newPage();
    const bruno = await contextoBruno.newPage();

    try {
      await entrar(ana, ANA_EMAIL, ANA_PASSWORD);
      await entrar(bruno, BRUNO_EMAIL, BRUNO_PASSWORD);

      const antesBruno = {
        racha: await bruno.locator("#racha-numero").textContent(),
        mes: await bruno.locator("#dias-mes").textContent(),
        semana: await bruno.locator("#minutos-semana").textContent(),
        sesiones: await bruno.locator("#lista-sesiones .sesion").count(),
      };
      expect(antesBruno.sesiones).toBe(1);

      // El día elegido está vacío para Ana antes de crear la sesión.
      const celdaAna = ana.locator(
        `#mapa-rejilla .dia[data-fecha="${diaVacio}"]`,
      );
      const celdaBruno = bruno.locator(
        `#mapa-rejilla .dia[data-fecha="${diaVacio}"]`,
      );
      await expect(celdaAna).toHaveAttribute("data-nivel", "0");

      await crearSesion(ana, { fecha: diaVacio, tema, minutos: 45 });

      await expect(ana.locator("#lista-sesiones")).toContainText(tema);
      await expect(celdaAna).toHaveAttribute("data-nivel", nivelEsperado);

      await bruno.reload();
      await expect(bruno.locator("#contenido-diario")).toBeVisible();

      await expect(bruno.locator("#lista-sesiones")).not.toContainText(tema);
      await expect(bruno.locator("#lista-sesiones")).toContainText(
        "Fundamentos de redes",
      );
      await expect(bruno.locator("#lista-sesiones .sesion")).toHaveCount(
        antesBruno.sesiones,
      );
      await expect(bruno.locator("#racha-numero")).toHaveText(antesBruno.racha);
      await expect(bruno.locator("#dias-mes")).toHaveText(antesBruno.mes);
      await expect(bruno.locator("#minutos-semana")).toHaveText(
        antesBruno.semana,
      );
      await expect(celdaBruno).toHaveAttribute("data-nivel", "0");

      const diarioAna = await (await contextoAna.request.get("/api/diario")).json();
      const diarioBruno = await (
        await contextoBruno.request.get("/api/diario")
      ).json();

      expect(diarioAna.ok).toBe(true);
      expect(diarioAna.sesiones.map((s) => s.tema)).toContain(tema);

      expect(diarioBruno.ok).toBe(true);
      expect(diarioBruno.sesiones).toHaveLength(antesBruno.sesiones);
      expect(diarioBruno.sesiones.map((s) => s.tema)).not.toContain(tema);
      expect(diarioBruno.objetivo).toBeNull();
    } finally {
      await contextoAna.close();
      await contextoBruno.close();
    }
  });
});
