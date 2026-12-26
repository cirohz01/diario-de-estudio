# Runbook — Despliegue (T10)

> **Estado (2026-12-22): T10 en curso, pendiente de validación final.**
> Producción **live** en `https://estudiaza.win` (Worker `diario-de-estudio`,
> Supabase `prod` `ohjchpjgjwphcqvfuyhc`, migraciones `0001`–`0005`, SMTP de
> Resend y plantillas en español, DNS A/AAAA, HTTPS forzado y `APP_URL`
> correcto); staging en `https://staging.estudiaza.win` con seed ficticio.
> Copia diaria de producción en R2 en verde (`prod/AAAA-MM-DD.sql.age`),
> monitor diario en verde y ensayo local de restauración con copia de staging
> hecho; E2E local (8/8) y humo E2E remoto en staging en verde. Contacto de
> privacidad real (`privacidad@estudiaza.win`), export mensual documentado
> (primer export 2027-01-01) y revisión de coste hecha (ver «Revisión de
> coste»). **Pendientes:** confirmar que el reenvío de
> `privacidad@estudiaza.win` funciona (persona responsable), monitor HTTP de
> UptimeRobot apuntando a `https://estudiaza.win/api/salud`, ensayo con copia
> de producción, validación final RF por RF y cierre. Lo pendiente se anota en
> `specs/001-mvp-multiusuario/tasks.md`.

Objetivo: producción en el dominio propio, con staging separado, copias
activas y alertas probadas, sin pagar nada aparte del dominio (RNF-13).

---

## Entornos

| Entorno | App | Base | Datos |
|---|---|---|---|
| Local | `astro dev` | Supabase CLI + Docker | Ficticios (`seed.sql`) |
| Staging | Preview de Cloudflare Workers (rama `staging`, Workers Builds) | Proyecto Supabase `staging` (UE) | Ficticios |
| Producción | Cloudflare Workers (rama `main`, `estudiaza.win`) | Proyecto Supabase `prod` (UE) | Reales |

- Staging **nunca** recibe una copia de producción.
- Producción se despliega tras aprobación manual: solo se hace push/merge a
  `main` después de validar en staging.
- Región de Supabase: UE (Frankfurt o París; se decide en T10).

---

## Orden del despliegue

1. **Crear cuentas** gratuitas con aprobación: Supabase, Cloudflare, Resend.
2. **Dominio y DNS** en Cloudflare: `<dominio>` para la app y
   `auth.<dominio>` para el remitente de Resend.
3. **Proyecto Supabase staging** (UE):
   - Aplicar migraciones `0001`–`0004`.
   - Verificar RLS y la matriz de dos usuarios.
   - Configurar `api.max_rows = 100000`.
4. **Proyecto Supabase prod** (UE): mismas migraciones y verificaciones.
5. **Cloudflare Workers (Workers Builds)** — dos Workers con el mismo repo:
   - **En el repositorio (ya versionado, sin secretos):** `wrangler.jsonc`
     define `name: "diario-de-estudio"`, `compatibility_date`,
     `assets.binding: "ASSETS"` y `vars.APP_URL = "https://estudiaza.win"`;
     el entorno `staging` define `name: "diario-de-estudio-staging"` y
     `vars.APP_URL = "https://staging.estudiaza.win"`. El adaptador
     `@astrojs/cloudflare` 14 genera en cada build `dist/client`,
     `dist/server/entry.mjs` y `dist/server/wrangler.json`, y
     `.wrangler/deploy/config.json` redirige `wrangler deploy` a ese
     `wrangler.json` generado.
   - **Crear los dos Workers:** Cloudflare → Workers & Pages → Create →
     Import a repository → repo `cirohz01/diario-de-estudio` (GitHub):

     | Ajuste | Producción | Staging |
     |---|---|---|
     | Nombre del Worker | `diario-de-estudio` | `diario-de-estudio-staging` |
     | Production branch (Branch control) | `main` | `staging` |
     | Root directory | `/` | `/` |
     | Build command | `npm run build` | `npm run build` |
     | Deploy command | `npx wrangler deploy` | `npx wrangler deploy` |
     | Build variable | ninguna | `CLOUDFLARE_ENV=staging` |

     - En Settings → Build → Branch control, poner la rama de producción
       (`main` o `staging`) y desactivar los builds de ramas no productivas
       (o no conectar otras ramas), para que cada push despliegue solo su
       Worker. `CLOUDFLARE_ENV=staging` es una variable de **build** (no de
       runtime): hace que el build lea `env.staging` de `wrangler.jsonc` y
       genere el Worker con nombre `diario-de-estudio-staging` y su `APP_URL`.
     - En Settings → Domains & Routes → Add → Custom domain: `estudiaza.win`
       en `diario-de-estudio` y `staging.estudiaza.win` en
       `diario-de-estudio-staging` (la zona ya está en Cloudflare; el DNS y el
       certificado se crean solos). Alternativa para staging: activar
       `workers.dev` y usar
       `https://diario-de-estudio-staging.<subdominio>.workers.dev`, cambiando
       antes `APP_URL` en `env.staging.vars` de `wrangler.jsonc`.
   - **Variables y secretos por entorno:** en cada Worker, Settings →
     Variables and Secrets, añadir como tipo **Secret** (se conservan entre
     despliegues; nunca en el repositorio):

     | Secret | Worker staging | Worker producción |
     |---|---|---|
     | `SUPABASE_URL` | URL del proyecto Supabase staging (`ejnvrfwhtewkfijveiap`) | URL del proyecto Supabase `prod` |
     | `SUPABASE_ANON_KEY` | clave anon/publishable de staging | clave anon/publishable de `prod` |
     | `SUPABASE_SERVICE_ROLE_KEY` | clave service_role/secret de staging | clave service_role/secret de `prod` |

     - De dónde se sacan: en el panel de Supabase del proyecto correspondiente
       → Project Settings → Data API (URL del proyecto,
       `https://<ref>.supabase.co`) y API Keys (`anon`/publishable y
       `service_role`/secret). No pegar valores en el repo ni en la
       documentación.
     - No poner estas claves como tipo Text: `npx wrangler deploy` sustituye
       las variables de texto por las del `wrangler.json` generado; las
       Secret no se borran.
     - `APP_URL` no se pone en el panel: se define por entorno en
       `wrangler.jsonc` (`https://estudiaza.win` y
       `https://staging.estudiaza.win`). `RESEND_API_KEY` no la usa la app.
     - Al primer deploy, Wrangler aprovisiona solo el KV `SESSION` que declara
       el adaptador (gratuito; la app no usa sesiones de Astro) y adjunta la
       binding `IMAGES` (la app no usa imágenes de Astro); no hay que crear
       ningún recurso a mano.
   - **Primer despliegue y aprobación manual:** hacer push a `staging`,
     añadir los secretos del Worker de staging y relanzar el build (o
     desplegar de nuevo) si aún no estaban; comprobar
     `https://staging.estudiaza.win/api/salud`. Solo tras validar staging se
     hace push/merge a `main` (producción con aprobación manual; si se quiere
     una puerta dura, proteger `main` en GitHub para exigir PR revisada) y se
     añaden los secretos del Worker de producción.
6. **Resend**:
   - Configurar SMTP en Supabase Auth (staging y prod).
   - Remitente `no-reply@auth.<dominio>`.
   - SPF, DKIM y DMARC en Cloudflare DNS.
   - Probar verificación y recuperación en Gmail y Outlook.
7. **Copias y alertas**:
   - Crear bucket privado en R2 (**jurisdicción EU**) con estas reglas
     habilitadas:
     - **Object Lifecycle Rule** `eliminar-copias-90-dias`: *Delete objects*,
       90 días.
     - **Bucket Lock Rule** `eliminar-copias-90-dias`: *All objects*, *Lock
       Duration* 89 días (uno menos que el ciclo de vida, para que el borrado
       de los 90 días pueda ocurrir).
     - **Default Multipart Abort Rule** activada.
     El workflow es idempotente por día: si la copia de hoy ya existe, no la
     sobrescribe (Bucket Lock) y termina en verde (ver `copias.md`).
   - Crear los secretos de `backup.yml` y `monitor.yml` (ver `copias.md`).
   - En UptimeRobot, crear dos monitores: el **Heartbeat** de la copia diaria
     (intervalo 1 día, alerta pasadas 26 h, URL de ping en el secret
     `UPTIMEROBOT_HEARTBEAT_URL`) y el **HTTP** cada 5 minutos apuntando a
     `/api/salud`. Comprobar que llega el correo de alerta en ambos.
   - Lanzar el workflow a mano y comprobar que sube la copia del día.
8. **Ensayo de restauración en staging** y registro trimestral
   (ver `restauracion.md`). Sin este paso, T10 no se cierra.
9. **Pruebas finales**: E2E de T9 en local y humo de solo lectura en staging
   (`tests/e2e/remoto.spec.js`), accesibilidad, límites y `/api/salud` caído →
   alerta.
10. **Paso a producción** con la lista de comprobación.

---

## Variables y secretos

### Cloudflare Workers (por entorno)

| Variable | Uso | Dónde se define |
|---|---|---|
| `APP_URL` | URL pública, sin barra final (`https://estudiaza.win` en producción y `https://staging.estudiaza.win` en staging). | `vars` de `wrangler.jsonc` (por entorno). |
| `SUPABASE_URL` | URL del proyecto Supabase. | Secret del Worker en el panel de Cloudflare. |
| `SUPABASE_ANON_KEY` | Clave pública para el navegador. | Secret del Worker en el panel de Cloudflare. |
| `SUPABASE_SERVICE_ROLE_KEY` | Solo servidor: límites y migración. | Secret del Worker en el panel de Cloudflare. |
| `RESEND_API_KEY` | Solo si la app la usa; el correo de Auth va por SMTP (hoy no se lee en `src/`). | — |

Las variables se declaran con `envField` en `astro.config.mjs` y se leen desde
`astro:env/server`; en Cloudflare Workers el runtime las toma de las variables
y secretos del Worker. `APP_URL` viaja en `wrangler.jsonc` (entorno base para
producción y `env.staging` para staging, activado con la variable de build
`CLOUDFLARE_ENV=staging`); las tres claves de Supabase van como Secret en
Settings → Variables and Secrets de cada Worker.

### GitHub Actions

`SUPABASE_DB_URL`, `AGE_RECIPIENT`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`,
`R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `UPTIMEROBOT_HEARTBEAT_URL` y `SALUD_URL`.
Ninguno se escribe en el YAML ni en la documentación.

### Resend / Supabase Auth

Host, puerto, usuario y contraseña SMTP se guardan en el panel de Supabase, no
en el repositorio. La clave privada de `age` se guarda fuera del repositorio,
en el equipo de la persona responsable.

---

## Migraciones

En la CLI 3.6, `supabase db push` apunta por defecto a la base **local**; hay
que pasar `--remote` para el proyecto enlazado.

```bash
# Staging (con el proyecto enlazado)
npx supabase link --project-ref <ref-staging>
npx supabase db push --remote --dry-run
npx supabase db push --remote --yes

# Producción, solo tras aprobación y con copia reciente verificada
npx supabase link --project-ref <ref-prod>
npx supabase db push --remote --dry-run
npx supabase db push --remote --yes
```

- Las migraciones deben ser compatibles hacia delante: primero se aplican en
  staging y se prueba.
- Antes de tocar producción, comprobar que la copia del día existe y se
  descifra.
- No se edita una migración ya aplicada; se añade una nueva.
- `supabase/seed.sql` solo va a local (o a staging si se decide para E2E);
  nunca a producción.

## Configuración remota (no viaja con las migraciones)

`supabase/config.jsonc` es solo para local: `db push` no aplica ninguna de sus
opciones en remoto. En la CLI 3.6 existen `npx supabase config diff --remote`
(no escribe) y `npx supabase config push --remote` (previsualiza y pide
confirmación), pero no hay que empujar la config local tal cual porque tiene
`site_url` y redirecciones de `localhost`.

Valores que hay que ajustar en staging y en producción (dashboard o config por
entorno):

- API: `max_rows = 100000` (en staging está en 1000).
- Auth: `site_url` y URLs de redirección del dominio; plantillas de correo en
  español; `otp_expiry`, `otp_length` y `max_frequency` (en staging están con
  los valores por defecto: 3600 s, 8 y 1 min); SMTP de Resend.
- No hay que tocar `pg_cron`: la migración `0004` lo instala y programa
  `limpiar-sesiones` a las 03:17 UTC; verificado en staging con el plan Free.

---

## E2E local y remoto

- **Local (suite completa):** `npm run test:e2e` con Supabase local arrancado y
  la base con el seed. Incluye alta, verificación y recuperación con Mailpit
  (`http://127.0.0.1:54324`), aislamiento de dos usuarios, accesibilidad y
  responsive. Playwright arranca `astro dev` si no hay nada en el 4321 y lo para
  al terminar; `globalSetup`/`globalTeardown` limpian los límites y los datos
  de prueba de la base local. En local hay dos proyectos: **Chromium** (toda la
  suite: 8 tests) y **Firefox** (solo lectura: `accesibilidad.spec.js` y
  `responsive.spec.js`, 3 tests); total **11 passed + 1 skipped** (~4,2 min).
  Firefox se instala una vez con `npx playwright install firefox`. Edge comparte
  motor con Chromium (no se ejecuta aparte); Safari/WebKit e iOS no están
  cubiertos (decisión pendiente / prueba manual en dispositivo real).
- **Staging (humo de solo lectura):**

  ```bash
  BASE_URL=https://staging.estudiaza.win E2E_REMOTO=1 npx playwright test tests/e2e/remoto.spec.js
  ```

  Con `BASE_URL` definido no se arranca servidor ni se ejecutan los global
  setup/teardown, y `entrar()` no conecta a PostgreSQL local. En modo remoto
  solo hay proyecto `chromium` (no se duplican logins ni ejecuciones en
  staging). `remoto.spec.js`
  no crea sesiones ni cuentas: comprueba login de Ana y Bruno (2 logins, dentro
  del límite de 5/15 min por email e IP), diario y objetivo con barra,
  aislamiento entre usuarios, mapa por teclado, axe, «Este mes» y responsive a
  375/320 px. Los flujos con enlace por correo (alta y recuperación) **solo** se
  automatizan en local con Mailpit; en staging se probaron manualmente con un
  buzón real.
- **Límites de staging:** no se limpian los contadores `public.limites` de
  staging desde el test (requeriría SQL remoto); si una ejecución diera 429 por
  el límite de login, esperar 15 min y no repetir el login en bucle.

---

## Lista de comprobación antes de producción

- [x] Staging y prod en la UE, con RLS verificada en ambos.
- [x] Migraciones aplicadas y `api.max_rows = 100000`.
- [x] Workers Builds conectados: `diario-de-estudio` (rama `main`) y
      `diario-de-estudio-staging` (rama `staging`, build variable
      `CLOUDFLARE_ENV=staging`), con dominios `estudiaza.win` y
      `staging.estudiaza.win`.
- [x] `APP_URL` correcto en `wrangler.jsonc` y secretos de Supabase
      (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`)
      creados como Secret en cada Worker; nada de secretos en el repositorio.
- [x] Bucket R2 privado (EU), ciclo de vida de 90 días, Bucket Lock de 89
      días y copia diaria de producción subida (`prod/AAAA-MM-DD.sql.age`).
- [ ] Monitores de UptimeRobot: Heartbeat de la copia diaria en verde;
      **falta** el monitor HTTP de producción apuntando a
      `https://estudiaza.win/api/salud` cada 5 min y probar la alerta de caída.
      Secret `UPTIMEROBOT_HEARTBEAT_URL` configurado.
- [x] `/api/salud` responde 200 en staging y producción.
- [ ] Restauración: ensayo local con copia de staging hecho (2026-12-22); falta
      el ensayo con una **copia de producción** y la restauración en un
      proyecto staging vacío. Próximo ensayo trimestral: 2027-03-22.
- [x] E2E, accesibilidad y límites en verde (T9): en local `npm run test:e2e`
      con Chromium (8 tests + 1 saltado) y Firefox (accesibilidad y responsive,
      3 tests) → 11 passed + 1 skipped; en staging, humo de solo lectura con
      `BASE_URL=https://staging.estudiaza.win E2E_REMOTO=1 npx playwright test tests/e2e/remoto.spec.js`
      (no arranca servidor ni toca la base local; los flujos de correo con
      enlace solo se automatizan en local con Mailpit y en staging se probaron
      a mano con un buzón real).
- [ ] SPF, DKIM y DMARC correctos; correos probados en Gmail y Outlook.
- [x] Export manual mensual documentado y recordatorio anotado en `copias.md`
      (calendario el día 1 de cada mes; primer export 2027-01-01; aún sin
      registro).
- [x] Producción desplegada en `https://estudiaza.win` (2026-12-22).

---

## Rollback

1. **App:** en Cloudflare Workers (`diario-de-estudio` o
   `diario-de-estudio-staging`), volver a la versión anterior desde
   Deployments → Rollback en el historial del Worker. No requiere tocar la
   base.
2. **Base de datos:** si una migración rompe producción, se restaura la copia
   anterior en un proyecto nuevo y se repunta la app, o se aplica una
   migración correctiva. **No** se restaura una copia encima de producción sin
   aprobación y sin haber probado antes en staging.
3. **Auth/correo:** si Resend falla, revisar DNS y el SMTP de Supabase; los
   enlaces de verificación y recuperación caducan, así que se reenvían.
4. **Incidencias:** anotar fecha, causa, duración y datos afectados. Si hay
   pérdida de datos, seguir `restauracion.md`.

---

## Revisión de coste

Revisión hecha el **2026-12-22**. Todos los servicios usados están en plan
gratuito:

| Servicio | Plan | Uso |
|---|---|---|
| Supabase | Free (x2) | `staging` (`ejnvrfwhtewkfijveiap`) y `prod` (`ohjchpjgjwphcqvfuyhc`), UE |
| Cloudflare Workers | Free | Worker de producción y de staging (Workers Builds) |
| Cloudflare R2 | Free | Copias cifradas, lifecycle 90 días y Bucket Lock 89 días |
| Resend | Free | SMTP de Auth (verificación y recuperación) |
| UptimeRobot | Free | Heartbeat de la copia diaria y monitor HTTP de `/api/salud` |
| GitHub Actions | Free | `backup.yml`, `monitor.yml` y CI del repositorio privado |

- **Coste real:** 0 €/mes además del dominio. El único gasto es el dominio
  `estudiaza.win`, comprado por la persona responsable; en esta revisión no
  consta el importe exacto y no se anota.
- **Próxima revisión trimestral:** **2027-03-22** (comprobar que ningún
  servicio ha pasado a pago, que el uso sigue dentro de los planes gratuitos y
  anotar el coste real).
- **Hitos anotados:** primer export manual mensual el **2027-01-01**
  (recordatorio recurrente en el calendario el día 1 de cada mes; ver
  `copias.md`) y siguiente ensayo de restauración trimestral el **2027-03-22**
  con una **copia de producción** (ver `restauracion.md`). Se registran con
  fecha y resultado, sin datos personales.
- Si algún servicio deja de ser gratuito o el coste supera lo previsto (solo
  el dominio), se para y se revisa antes de activar nada de pago (RNF-13).

---

## Enlaces

- Copias: [`copias.md`](copias.md)
- Restauración: [`restauracion.md`](restauracion.md)
- Pausa: [`pausa.md`](pausa.md)
- Migración: [`migracion.md`](migracion.md)
