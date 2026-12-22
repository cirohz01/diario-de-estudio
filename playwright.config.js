// Configuración de Playwright para los tests E2E del Diario de Estudio.
// En local se ejecuta contra `astro dev`; en staging basta con definir BASE_URL
// (por ejemplo `BASE_URL=https://staging... npm run test:e2e`).

import { defineConfig } from "@playwright/test";

// En Windows, Playwright para el servidor web con `taskkill`, que vive en
// System32. Algunos entornos (Git Bash u otros con un PATH reducido) no lo
// incluyen y el cierre se queda colgado para siempre. Lo añadimos al PATH.
if (process.platform === "win32") {
  const system32 = "C:\\Windows\\System32";
  const actual = process.env.PATH ?? "";
  if (!actual.toLowerCase().includes(system32.toLowerCase())) {
    process.env.PATH = `${system32};${actual}`;
  }
}

const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:4321";

// Modo remoto: BASE_URL apunta a un entorno ya desplegado (staging). Entonces
// no se arranca `astro dev` ni se tocan los globalSetup/globalTeardown, que
// conectan a la base local para limpiar límites y datos de prueba.
export const esRemoto = Boolean(process.env.BASE_URL);

export default defineConfig({
  testDir: "tests/e2e",
  // Los tests comparten la base de datos local: un solo worker y sin paralelismo.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  globalSetup: esRemoto ? undefined : "./tests/e2e/global-setup.js",
  globalTeardown: esRemoto ? undefined : "./tests/e2e/global-teardown.js",
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  // Si BASE_URL apunta a un servidor ya desplegado (staging), no se arranca
  // nada. En local se intenta reutilizar el 4321 o se arranca `astro dev`.
  webServer: esRemoto
    ? undefined
    : {
        // El binario se lanza con `node` (no `npm`/`npx`) para que Playwright
        // pueda parar el proceso y no quede un hijo huérfano. `--ignore-lock`
        // evita que un cierre forzado bloquee el siguiente arranque.
        command:
          "node node_modules/astro/bin/astro.mjs dev --host 127.0.0.1 --port 4321 --ignore-lock",
        url: BASE_URL,
        reuseExistingServer: true,
        timeout: 180_000,
      },
});
