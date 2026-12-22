# Tests del Diario de Estudio

## Lógica y API

```bash
npm test          # lógica pura y unitarios (node --test)
npm run test:api  # API, RLS y sesiones (Supabase local arrancado)
```

## E2E con Playwright

Requisitos: Supabase local arrancado (`npx supabase start`) y la base con el
seed (`npx supabase db reset` si hace falta). Los tests hablan con Mailpit en
`http://127.0.0.1:54324` y limpian lo que crean.

```bash
npm run test:e2e
```

Por defecto apunta a `http://127.0.0.1:4321`. Si el puerto está libre,
Playwright arranca `astro dev` y lo para al terminar; si ya hay uno corriendo,
lo reutiliza. Para arrancarlo a mano:

```bash
npm run dev
# y después, en otra terminal:
npm run test:e2e
```

Eso vale para el humo de solo lectura (`E2E_REMOTO=1`), porque el resto de
tests escribe en la base y usa Mailpit. Con `BASE_URL` definido se considera
modo remoto: Playwright no arranca nada, no ejecuta `globalSetup`/`globalTeardown`
y `entrar()` no limpia los límites en PostgreSQL local. Además, los tests de
escritura se saltan.

### Humo remoto (solo lectura)

```bash
BASE_URL=https://staging.estudiaza.win E2E_REMOTO=1 npx playwright test tests/e2e/remoto.spec.js
```

`remoto.spec.js` no crea sesiones ni cuentas y hace como máximo 2 inicios de
sesión (límite de staging: 5/15 min por email e IP): comprueba el diario de
Ana con objetivo y barra, el aislamiento con Bruno, el mapa por teclado, axe
en `/`, «Este mes» y responsive a 375 y 320 px. Los flujos de correo con enlace
(alta y recuperación) solo se automatizan en local con Mailpit; en staging se
probaron manualmente con un buzón real.

Artefactos: `test-results/` (traza e imagen solo si falla). No se versionan.
