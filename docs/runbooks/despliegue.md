# Runbook — Despliegue (entornos reales)

> **Estado (2026-12-26): T10 ejecutada y cerrada; este es el runbook operativo
> de los entornos reales.**
> Producción live en `https://estudiaza.win` (Worker `diario-de-estudio`,
> Supabase `prod` `ohjchpjgjwphcqvfuyhc`, migraciones `0001`–`0005`, SMTP de
> Resend y plantillas en español, DNS A/AAAA, HTTPS forzado y `APP_URL`
> correcto, **en uso con 2 cuentas reales y alta verificada**); staging en
> `https://staging.estudiaza.win` (Worker `diario-de-estudio-staging`, Supabase
> `staging` `ejnvrfwhtewkfijveiap`, seed ficticio Ana/Bruno). Copias diarias
> cifradas en R2 (`prod/AAAA-MM-DD.sql.age`, Bucket Lock 89 días, lifecycle 90
> días) en verde; monitor diario en verde; UptimeRobot con Heartbeat de 26 h y
> monitor HTTP de producción a `https://estudiaza.win/api/salud` cada 5
> minutos, con notificaciones probadas (2026-12-26). SPF, DKIM y DMARC
> (`_dmarc.estudiaza.win`, `v=DMARC1; p=none; rua=mailto:privacidad@estudiaza.win`,
> 2026-12-26) publicados. E2E local 11 passed + 1 skipped (Chromium + Firefox)
> y humo E2E remoto en staging 1 passed. Contacto de privacidad real
> (`privacidad@estudiaza.win`), export mensual documentado (primer export
> 2027-01-01) y revisión de coste hecha (ver «Revisión de coste»). Pendientes
> aceptados y fechas en «Cierre de T10 (2026-12-25)» y
> `specs/001-mvp-multiusuario/tasks.md`.

Objetivo: producción en el dominio propio, con staging separado, copias
activas y alertas probadas, sin pagar nada aparte del dominio (RNF-13).

---

## Entornos

| Entorno | App | Base | Datos |
|---|---|---|---|
| Local | `astro dev` | Supabase CLI + Docker | Ficticios (`seed.sql`) |
| Staging | Preview de Cloudflare Workers (rama `staging`, Workers Builds) | Proyecto Supabase `staging` (`ejnvrfwhtewkfijveiap`, Fráncfort) | Ficticios |
| Producción | Cloudflare Workers (rama `main`, `estudiaza.win`) | Proyecto Supabase `prod` (`ohjchpjgjwphcqvfuyhc`, Fráncfort) | Reales |

- Staging **nunca** recibe una copia de producción.
- Producción se despliega tras aprobación manual: solo se hace push/merge a
  `main` después de validar en staging.
- Región de Supabase: **Fráncfort (`eu-central-1`)**, decidida y usada en los
  dos proyectos.
- Dominios: `https://estudiaza.win` (producción), `https://staging.estudiaza.win`
  (staging) y `auth.estudiaza.win` (remitente de Resend).

---

## Orden del despliegue

1. **Crear cuentas** gratuitas con aprobación: Supabase, Cloudflare, Resend.
   *(Hecho; se añadieron R2 y UptimeRobot, ambos gratuitos.)*
2. **Dominio y DNS** en Cloudflare: `estudiaza.win` para la app y
   `auth.estudiaza.win` para el remitente de Resend.
3. **Proyecto Supabase staging** (UE, `ejnvrfwhtewkfijveiap`):
   - Aplicar migraciones `0001`–`0005` (la `0005` da permisos a `service_role`).
   - Verificar RLS y la matriz de dos usuarios.
   - Configurar `api.max_rows = 100000` y el resto de la config remota.
4. **Proyecto Supabase prod** (UE, `ohjchpjgjwphcqvfuyhc`): mismas migraciones y
   verificaciones (sin `seed.sql`).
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
       **Nota 2026-12-30:** `wrangler.jsonc` lleva `workers_dev: false` y
       `preview_urls: false` en ambos entornos; la alternativa anterior exige
       reactivar `workers_dev`.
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
   - Configurar SMTP en Supabase Auth (staging y prod). *(Hecho.)*
   - Remitente `no-reply@auth.estudiaza.win`. *(Hecho.)*
   - SPF, DKIM y DMARC en Cloudflare DNS. *(SPF vía CNAME `send.auth.estudiaza.win`
     y DKIM `resend._domainkey.auth.estudiaza.win` publicados y comprobados por
     DoH el 2026-12-25; **DMARC publicado el 2026-12-26**: TXT
     `_dmarc.estudiaza.win` con `v=DMARC1; p=none; rua=mailto:privacidad@estudiaza.win`,
     verificado por DoH.)*
   - Probar verificación y recuperación en Gmail y Outlook. *(Verificación y
     recuperación probadas con correo real en staging el 2026-12-19; alta real
     en producción verificada el 2026-12-26 tras corregir el SMTP de Resend;
     prueba en Outlook no consta.)*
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
   - Crear los secretos de `backup.yml` y `monitor.yml` (ver `copias.md`);
     `SUPABASE_DB_URL` y `SALUD_URL` apuntan a producción.
   - En UptimeRobot (hecho): **Heartbeat** de la copia diaria (intervalo
     1 día, alerta pasadas 26 h, URL de ping en el secret
     `UPTIMEROBOT_HEARTBEAT_URL`) y **HTTP** cada 5 minutos apuntando a
     `https://estudiaza.win/api/salud`. Comprobado que llega el correo de
     alerta en ambos el **2026-12-26** con *Send Test Notification* (registro
     en `copias.md`).
   - Lanzar el workflow a mano y comprobar que sube la copia del día
     (primera copia de producción: `prod/2026-12-22.sql.age`).
8. **Ensayo de restauración** y registro trimestral (ver `restauracion.md`).
   El ensayo local en Docker con copia de staging se hizo el 2026-12-22; el
   ensayo con copia de producción y en un proyecto Supabase alojado queda para
   el **2027-03-22**.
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
- **Nota 2026-12-30:** las contraseñas del seed son públicas (repositorio
  público). Las cuentas de staging llevan otras, guardadas en el gestor de
  contraseñas; si se vuelve a cargar el seed en staging, cambiarlas de nuevo en
  el SQL Editor del proyecto `staging` y borrar la consulta guardada:

  ```sql
  update auth.users
     set encrypted_password = extensions.crypt('CONTRASEÑA_NUEVA', extensions.gen_salt('bf'))
   where email = 'ana@ejemplo.test'; -- repetir con bruno@ejemplo.test

  delete from auth.sessions
   where user_id in (select id from auth.users
                      where email in ('ana@ejemplo.test', 'bruno@ejemplo.test'));
  ```

## Configuración remota (no viaja con las migraciones)

`supabase/config.jsonc` es solo para local: `db push` no aplica ninguna de sus
opciones en remoto. En la CLI 3.6 existen `npx supabase config diff --remote`
(no escribe) y `npx supabase config push --remote` (previsualiza y pide
confirmación), pero no hay que empujar la config local tal cual porque tiene
`site_url` y redirecciones de `localhost`.

Valores aplicados en **staging y producción** (hecho; ya no están en los
valores por defecto):

- API: `max_rows = 100000`.
- Auth: `site_url` y URLs de redirección del dominio (`https://estudiaza.win`
  y `https://estudiaza.win/**` en prod; `https://staging.estudiaza.win` y
  `https://staging.estudiaza.win/**` en staging); plantillas de correo en
  español (`confirmation` y `recovery`, en `supabase/templates/`);
  `otp_expiry = 86400`, `otp_length = 6`, `max_frequency = 1s`; SMTP de
  Resend (`no-reply@auth.estudiaza.win`, `smtp.resend.com:465`).
- No hay que tocar `pg_cron`: la migración `0004` lo instala y programa
  `limpiar-sesiones` a las 03:17 UTC; verificado en staging y en prod con el
  plan Free.
- La config remota se empuja con un config temporal fuera del repo y
  `--remote=<ref>` (ver `tasks.md`, T10); no empujar nunca el config local tal
  cual.
- **Nota 2026-12-30 (ajustes manuales en el panel, staging y producción):**
  longitud mínima de contraseña 8. En Authentication → Sign In / Providers →
  Email, activadas «Require reauthentication when changing password» y
  «Require current password when changing password». El usuario probó la
  recuperación con correo real en ambos entornos con los dos ajustes activos.
  Si la recuperación empieza a fallar al guardar, revisar primero el segundo.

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

- [x] Staging y prod en la UE (Fráncfort), con RLS verificada en ambos
      (2026-12-16 staging, 2026-12-22 prod).
- [x] Migraciones `0001`–`0005` aplicadas y `api.max_rows = 100000` en ambos
      (2026-12-16 staging, 2026-12-22 prod).
- [x] Workers Builds conectados: `diario-de-estudio` (rama `main`) y
      `diario-de-estudio-staging` (rama `staging`, build variable
      `CLOUDFLARE_ENV=staging`), con dominios `estudiaza.win` y
      `staging.estudiaza.win` (2026-12-16 / 2026-12-22).
- [x] `APP_URL` correcto en `wrangler.jsonc` y secretos de Supabase
      (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`)
      creados como Secret en cada Worker; nada de secretos en el repositorio.
- [x] Bucket R2 privado (EU), ciclo de vida de 90 días, Bucket Lock de 89
      días y copia diaria de producción subida (`prod/2026-12-22.sql.age`,
      2026-12-22). `SUPABASE_DB_URL` y `SALUD_URL` de GitHub Secrets apuntan a
      producción; `backup.yml` y `monitor.yml` en verde (2026-12-22).
- [x] Monitores de UptimeRobot creados (confirmado por el usuario): Heartbeat
      de la copia diaria (26 h, en verde con el ping del workflow) y monitor
      HTTP de producción a `https://estudiaza.win/api/salud` cada 5 min.
      Secret `UPTIMEROBOT_HEARTBEAT_URL` configurado.
- [x] Probar que llegan los avisos de UptimeRobot (Heartbeat y HTTP): probado
      el 2026-12-26 con *Send Test Notification* en ambos monitores; correo
      recibido (ver `copias.md`).
- [x] `/api/salud` responde 200 en staging y producción (2026-12-16 y
      2026-12-22).
- [x] HTTPS forzado, CSP con hashes, HSTS, CSRF y `APP_URL` correctos en
      producción (2026-12-22; `http://estudiaza.win/...` → 301 a HTTPS).
- [ ] Restauración: ensayo **local en Docker** con la copia de staging hecho
      el 2026-12-22 (no en un proyecto Supabase alojado). Falta el ensayo con
      una **copia de producción** en un proyecto alojado, programado para el
      **2027-03-22**.
- [x] E2E, accesibilidad y límites en verde: en local `npm run test:e2e` con
      Chromium (8 tests + 1 saltado) y Firefox (accesibilidad y responsive,
      3 tests) → 11 passed + 1 skipped (2026-12-25); en staging, humo de solo
      lectura con `BASE_URL=https://staging.estudiaza.win E2E_REMOTO=1 npx playwright test tests/e2e/remoto.spec.js`
      → 1 passed (2026-12-22; no arranca servidor ni toca la base local; los
      flujos de correo con enlace solo se automatizan en local con Mailpit y
      en staging se probaron a mano con un buzón real).
- [x] SPF (CNAME `send.auth.estudiaza.win` → `send.forge.rmta.net`, SPF vía
      `include:_spf.forge.rmta.net`) y DKIM (`resend._domainkey.auth.estudiaza.win`)
      publicados; comprobado por DoH el 2026-12-25. Correo real de
      verificación y recuperación probado en staging (2026-12-19) y reenvío
      de `privacidad@estudiaza.win` confirmado por el usuario (2026-12-22).
- [x] DMARC: `_dmarc.estudiaza.win` TXT
      `v=DMARC1; p=none; rua=mailto:privacidad@estudiaza.win` publicado el
      2026-12-26 (verificado por DoH; no existía el 2026-12-25, NXDOMAIN).
- [ ] Correos probados en Gmail **y Outlook**: no consta prueba en Outlook
      (solo prueba real en staging con el buzón del usuario).
- [x] Export manual mensual documentado y recordatorio anotado en `copias.md`
      (calendario el día 1 de cada mes; primer export 2027-01-01; aún sin
      registro).
- [x] Export de datos de usuario y `derechos.md` §5 enlazados (2026-12-22).
- [ ] DPA de proveedores (Supabase, Cloudflare, Resend): pendiente de que el
      responsable los archive/acepte (ver `derechos.md`).
- [x] Producción desplegada en `https://estudiaza.win` (2026-12-22) y T10
      cerrada el 2026-12-25.
- [x] Producción en uso con cuentas reales (2026-12-26): 2 usuarios reales en
      `auth.users`/`public.usuarios`, login real y aislamiento entre ambas
      cuentas comprobados por el usuario (hasta el 2026-12-22 estaba vacía).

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
  con una **copia de producción** (y en un proyecto alojado, propuesto para esa
  fecha; ver `restauracion.md`). Se registran con fecha y resultado, sin datos
  personales.
- Si algún servicio deja de ser gratuito o el coste supera lo previsto (solo
  el dominio), se para y se revisa antes de activar nada de pago (RNF-13).

---

## Cierre de T10 (2026-12-25)

**Hecho:**

- Dominio `estudiaza.win` en Cloudflare con HTTPS forzado; staging y producción
  desplegados en Workers (Workers Builds) con Supabase en Fráncfort, migraciones
  `0001`–`0005` y config remota aplicada (`max_rows 100000`, `otp_expiry 86400`,
  `otp_length 6`, `max_frequency 1s`, `site_url` y redirecciones).
- Resend (SMTP de Auth) y plantillas en español en staging y prod; SPF
  (`send.auth.estudiaza.win`) y DKIM (`resend._domainkey.auth.estudiaza.win`)
  publicados, comprobados por DoH el 2026-12-25.
- Copias diarias cifradas en R2 (`prod/AAAA-MM-DD.sql.age`, bucket EU, Bucket
  Lock 89 días, lifecycle 90 días), `backup.yml` y `monitor.yml` en verde,
  `SUPABASE_DB_URL`/`SALUD_URL` apuntando a producción y copia
  `prod/2026-12-22.sql.age` subida.
- UptimeRobot: Heartbeat de 26 h y monitor HTTP de
  `https://estudiaza.win/api/salud` cada 5 min (creados por el usuario; la
  fecha de creación no consta, confirmados el 2026-12-25).
- Ensayo de restauración **local en Docker** con la copia de staging
  (2026-12-22; ver `restauracion.md`).
- E2E local 11 passed + 1 skipped (Chromium + Firefox) y humo remoto en staging
  1 passed; `npm test` 240/240, `npm run test:api` 58/58, `npx astro check` 0 y
  `npm audit` 0 (overrides de `svgo`; ver `docs/seguridad/revision-t9.md`).
- Contacto real `privacidad@estudiaza.win` (reenvío de Cloudflare Email Routing
  confirmado por el usuario), export mensual/recordatorio, revisión de coste
  (0 €/mes + dominio) y runbooks al día.

**Pendiente aceptado:**

- Ensayo de restauración con copia de **producción** y en un proyecto Supabase
  alojado (propuesto para esa fecha): **2027-03-22**.
- Primer export manual mensual: **2027-01-01**.
- Próxima revisión de coste: **2027-03-22**.
- DPA de proveedores: pendiente de que el responsable los archive/acepte.
- Prueba en Outlook y cobertura Safari/WebKit/iOS: no cubiertas (prueba manual).

**Actualización (2026-12-26):**

- **DMARC publicado:** `_dmarc.estudiaza.win` TXT
  `v=DMARC1; p=none; rua=mailto:privacidad@estudiaza.win`, verificado por DoH
  (SPF y DKIM seguían correctos).
- **Alertas probadas:** el usuario probó las notificaciones de UptimeRobot
  (Heartbeat y HTTP de producción) con *Send Test Notification*; correo
  recibido.
- **Alta en producción verificada:** corregido el SMTP de Resend en Supabase
  prod (API key nueva) y `POST /api/auth/registro` → 200 con
  `user_confirmation_requested` 200 sin error; usuario de prueba borrado.
- **Producción en uso:** 2 cuentas reales (2 `auth.users`/`public.usuarios`,
  1 sesión y 1 objetivo creados por el usuario), login real y aislamiento
  entre ambas comprobados por el usuario; quedan 3 filas técnicas en
  `public.limites`. Sin datos personales en la documentación.

---

## Enlaces

- Copias: [`copias.md`](copias.md)
- Restauración: [`restauracion.md`](restauracion.md)
- Pausa: [`pausa.md`](pausa.md)
- Migración: [`migracion.md`](migracion.md)
