# Diario de Estudio

Web personal para registrar sesiones de estudio y mantener la racha. Cada persona ve solo sus datos.

- **Producto:** `docs/product-brief.md`
- **Constitución:** `docs/constitution.md`
- **Spec activa:** `specs/001-mvp-multiusuario/spec.md`
- **Arquitectura:** `docs/adr/001-arquitectura.md`

La app estática original vive en `legacy/` (`index.html`, `styles.css`, `app.js`) y se conserva como referencia.

## Requisitos

- Node.js 24
- Docker (para Supabase local, a partir de T2)

## Arranque

```bash
npm install
cp .env.example .env   # rellena los valores en local
npm run dev
```

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo de Astro |
| `npm run build` | Compila el sitio |
| `npm run preview` | Sirve la compilación |
| `npm run check` | Comprueba tipos y plantillas |
| `npm test` | Tests del legado y unitarios (240) |
| `npm run test:legacy` | Tests de la lógica del legado |
| `npm run test:unit` | Validación de auth y rutas |
| `npm run test:api` | Esquema, RLS, límites y sesiones contra Supabase local (58) |
| `npm run test:e2e` | E2E con Playwright en local: Chromium + Firefox (11 + 1 skipped) |

## Supabase local

Requiere Docker Desktop y WSL 2.

```bash
npx supabase start      # arranca Postgres, Auth, API y Studio
npx supabase db reset   # aplica migraciones y seed desde cero
npx supabase stop       # para los contenedores
```

- Studio: <http://127.0.0.1:54323>
- Correos de prueba (Mailpit): <http://127.0.0.1:54324>
- Usuarios del seed: `ana@ejemplo.test` / `clave-de-ana-1` y `bruno@ejemplo.test` / `clave-de-bruno-1`.
- Plantillas de correo: `supabase/templates/`.

Tras cambiar `supabase/config.jsonc` (plantillas, caducidad), para y arranca:

```bash
npx supabase stop && npx supabase start
```

Los datos del seed son ficticios y no deben usarse en producción.

## Entornos y despliegue

- **Local:** `npm run dev` con Supabase local y datos del seed.
- **Staging:** preview de Cloudflare Workers (rama `staging`, Workers Builds) en `https://staging.estudiaza.win` con proyecto Supabase `staging` (`ejnvrfwhtewkfijveiap`, Fráncfort) y datos ficticios; nunca recibe una copia de producción.
- **Producción:** Cloudflare Workers (rama `main`, Workers Builds) en `https://estudiaza.win` con proyecto Supabase `prod` (`ohjchpjgjwphcqvfuyhc`, Fráncfort) y SMTP de Resend.
- **T10 completada (2026-12-25) y producción en uso (2026-12-26):** dominio `estudiaza.win` con 2 cuentas reales, alta verificada, DMARC publicado, copias diarias cifradas en R2 (`prod/AAAA-MM-DD.sql.age`), y monitorización con UptimeRobot (Heartbeat de 26 h y HTTP a `/api/salud` cada 5 min, notificaciones probadas). El contacto de privacidad es `privacidad@estudiaza.win`.

El humo E2E de solo lectura se apunta a staging sin arrancar servidor local:

```bash
BASE_URL=https://staging.estudiaza.win E2E_REMOTO=1 npx playwright test tests/e2e/remoto.spec.js
```

Requiere `E2E_ANA_PASSWORD` y `E2E_BRUNO_PASSWORD` en el entorno (ver
[`tests/README.md`](tests/README.md)).

Variables por entorno, migraciones, lista de comprobación y rollback en [`docs/runbooks/despliegue.md`](docs/runbooks/despliegue.md); copias en [`docs/runbooks/copias.md`](docs/runbooks/copias.md), restauración en [`docs/runbooks/restauracion.md`](docs/runbooks/restauracion.md) y pausa en [`docs/runbooks/pausa.md`](docs/runbooks/pausa.md).

## Estructura

```
src/pages/       páginas y endpoints
src/components/  componentes Astro
src/lib/         lógica pura, sin DOM ni red
src/styles/      estilos
supabase/        migraciones, plantillas de correo y datos de prueba
legacy/          app estática antigua, como referencia
scripts/         migración y export
tests/           unitarios, API, seguridad, E2E y legado
docs/runbooks/   procedimientos operativos
```

No se commitean secretos: solo existe `.env.example`, sin valores.
