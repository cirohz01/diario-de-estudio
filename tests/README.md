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

Contra staging (o cualquier servidor ya desplegado) se define `BASE_URL`; en ese
caso Playwright no arranca nada:

```bash
BASE_URL=https://staging.ejemplo.test npm run test:e2e
```

Artefactos: `test-results/` (traza e imagen solo si falla). No se versionan.
