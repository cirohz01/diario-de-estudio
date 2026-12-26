# Tareas 001 — MVP multiusuario

- **Spec:** `specs/001-mvp-multiusuario/spec.md` (aprobada el 2026-12-10)
- **Plan:** `specs/001-mvp-multiusuario/plan.md` (aprobado el 2026-12-10)
- **ADR:** `docs/adr/001-arquitectura.md` (aprobado el 2026-12-10)
- **Estado:** aprobado
- **Fecha:** 2026-12-10
- **Aprobado:** 2026-12-10

## Cómo se trabaja

- Una tarea a la vez, en orden. No se empieza T(n+1) sin cerrar T(n).
- Tests primero: cada tarea añade o adapta sus tests antes de la implementación.
- Después de cada tarea: `node --test` en verde y resumen de cambios.
- No se instala nada ni se crea ninguna cuenta sin aprobación explícita en esa tarea.
- Si una tarea revela que el plan no encaja, se para y se revisa el plan; no se improvisa.

## Progreso

| Tarea | Estado |
|---|---|
| T1 — Base, CI y entorno local | Hecha el 2026-12-10 |
| T2 — Esquema, RLS, límites y datos | Hecha el 2026-12-10 |
| T3 — Auth y sesión | Hecha el 2026-12-10 |
| T4 — Lógica pura | Hecha el 2026-12-11 |
| T5 — API del diario | Hecha el 2026-12-12 |
| T6 — Interfaz | Hecha el 2026-12-12 |
| T7 — Migración manual | Hecha el 2026-12-12 |
| T8 — Copias, monitorización y runbooks | Hecha el 2026-12-12 |
| T9 — Seguridad, accesibilidad y E2E | Hecha el 2026-12-13 |
| T9 — Correcciones tras la validación (tanda 2) | Hecha el 2026-12-13 |
| T9 — Correcciones tras la 2.ª validación (vuelta extra) | Hecha el 2026-12-14 |
| T10 — Despliegue y cierre | Hecha el 2026-12-25 |

## Resumen

| Tarea | Qué entrega | Depende de | RF/RNF |
|---|---|---|---|
| T1 | Base del proyecto, CI y entorno local | — | RNF-13 |
| T2 | Esquema, RLS, límites y datos de prueba | T1 | RF-6, RF-7, RF-10, RNF-4 |
| T3 | Auth, sesión de 30 días y cookies | T2 | RF-1 a RF-5 |
| T4 | Lógica pura portada y tests | T1 | RF-8, RF-9, RF-10 |
| T5 | API del diario | T2, T3 | RF-7, RF-11 |
| T6 | Interfaz del diario y estados | T4, T5 | RF-7 a RF-13 |
| T7 | Migración manual | T2, T3, T5 | RF-14 |
| T8 | Copias, monitorización y runbooks | T2 | RNF-6, RNF-5 |
| T9 | Seguridad, accesibilidad y E2E | T6, T7, T8 | RF-13, RNF-1 a RNF-15 |
| T10 | Despliegue y cierre | T9 | Criterios de finalización |

---

## T1 — Base del proyecto, CI y entorno local

**Objetivo:** que exista un proyecto Astro que arranca en local, con TypeScript, tests y CI, sin lógica de negocio todavía.

**Pasos**

1. Pedir aprobación para instalar dependencias de desarrollo: `astro`, `@astrojs/cloudflare`, `typescript`, `@supabase/supabase-js`, `@supabase/ssr` y `supabase` (CLI).
2. Crear `package.json` con scripts: `dev`, `build`, `preview`, `check`, `test` (`node --test tests/unit`), `test:api`, `test:e2e`.
3. Crear `astro.config.mjs` con el adaptador de Cloudflare y `output: 'server'` solo en las rutas que lo necesiten; el resto estático.
4. Crear `tsconfig.json` estricto y `src/env.d.ts`.
5. Crear `.env.example` con nombres vacíos: `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `APP_URL`, `R2_*`, `BACKUP_AGE_PUBLIC_KEY`. `.gitignore` incluye `.env`, `.env.*` (salvo `.env.example`), `node_modules`, `dist`, `.astro`.
6. Estructura mínima de carpetas: `src/pages`, `src/components`, `src/lib`, `src/styles`, `supabase/migrations`, `scripts`, `tests/unit`, `tests/api`, `tests/seguridad`, `tests/e2e`, `docs/runbooks`, `.github/workflows`.
7. `src/pages/index.astro` de prueba que solo dice «Diario de Estudio» y pasa `astro check`.
8. `.github/workflows/ci.yml`: `npm ci`, `node --test tests/unit`, `npx astro check`, `npm audit --omit=dev`.
9. `README` breve de arranque local (sin secretos).

**Tests / verificación**

- `npm run build` termina sin errores.
- `npx astro check` sin errores de tipos.
- CI en verde en un push de prueba.
- `node --test` sigue pasando los 90 tests del legado en `tests/legacy/heat-map.test.cjs`.

**Hecho cuando:** el proyecto arranca en local, compila, pasa tipos y CI, y no hay ninguna credencial en el repositorio.

**Pendiente de aprobación:** instalar dependencias y crear el repositorio remoto si aún no existe.

---

## T2 — Esquema, RLS, límites y datos de prueba

**Objetivo:** base de datos completa y probada, con aislamiento por usuario demostrado antes de escribir la API.

**Pasos**

1. `supabase/migrations/0001_esquema.sql`:
   - `usuarios` (`id uuid PK` → `auth.users(id) on delete cascade`, `email text unique not null`, `email_verificado boolean not null default false`, `creadoEn timestamptz not null default now()`).
   - `sesiones_estudio` (`id uuid PK`, `usuario_id uuid not null` → `usuarios(id) on delete cascade`, `fecha date not null`, `tema text not null` con `check (length(btrim(tema)) > 0)`, `minutos numeric not null` con `check (minutos > 0 and minutos <> 'NaN'::numeric)`, `creadoEn`, `actualizadoEn`, `origen_id text`).
   - `objetivos` (`usuario_id uuid PK` → `usuarios(id) on delete cascade`, `minutos integer not null` con `check (minutos between 1 and 10080)`, `actualizadoEn`).
   - Únicos e índices: `unique (usuario_id, origen_id)` parcial `where origen_id is not null`; `(usuario_id, creadoEn desc)`; `(usuario_id, fecha)`.
2. Triggers:
   - `set_actualizadoEn` en `sesiones_estudio` y `objetivos`.
   - `set_usuario_id` en `sesiones_estudio` y `objetivos`: en peticiones normales fuerza `usuario_id = auth.uid()` y rechaza un valor distinto; con `service_role` respeta el valor indicado (migración).
   - `sync_usuario` sobre `auth.users` (`after insert or update`): inserta o actualiza `usuarios`.
3. `supabase/migrations/0002_rls.sql`: `enable row level security` en las tres tablas y políticas `select/insert/update/delete` con `usuario_id = auth.uid()`; en `usuarios` solo `select` propio. Sin política para `anon`.
4. `supabase/migrations/0003_limites.sql`: tabla `limites (clave text PK, ventana_inicio timestamptz, contador int)` y función `consumir_limite(p_clave, p_maximo, p_ventana_segundos)` con `security definer`, `search_path = public, pg_temp`.
5. `supabase/seed.sql`: dos usuarios ficticios, sesiones repartidas en 60 días (incluidas futuras), un objetivo y un `origen_id` de ejemplo.
6. `tests/seguridad/autorizacion.test.js` (contra Supabase local): matriz completa con usuario A y B sobre las tres tablas; recurso ajeno = 0 filas o error, nunca datos.
7. `tests/api/esquema.test.js`: constraints (tema vacío, minutos ≤ 0, `NaN`, objetivo fuera de rango, `origen_id` duplicado por usuario), triggers y `on delete cascade`.

**Tests / verificación**

- `supabase db reset` aplica las migraciones y el seed sin errores.
- La matriz de autorización pasa en los cuatro verbos y las tres tablas.
- Borrar un usuario de `auth.users` borra sus sesiones y su objetivo.
- `creadoEn` y `actualizadoEn` los pone el servidor; un `insert` con valores del cliente no los respeta.

**Hecho cuando:** RLS está activo, probado con dos usuarios y no existe ninguna consulta sin política.

---

## T3 — Auth, sesión de 30 días y cookies

**Objetivo:** registro, verificación, login, recuperación, cierre y sesión deslizante de 30 días, con cookies HttpOnly.

**Pasos**

1. `src/lib/supabase/servidor.ts`: cliente con `@supabase/ssr`, lectura y escritura de cookies `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`.
2. `src/lib/auth.ts`: helpers de sesión, redirección a `/entrar`, mensajes en español y `requireUser()` para endpoints.
3. `src/middleware.ts`: refresco de sesión, `Max-Age` deslizante de 30 días, redirección si no hay sesión, cabeceras de seguridad y comprobación de `Origin` en métodos de escritura.
4. Endpoints:
   - `POST /api/auth/registro`: email, contraseña, casilla de edad y privacidad; alta genérica exista o no la cuenta; `emailRedirectTo` al dominio de la app.
   - `GET /api/auth/verificar`: valida `token_hash` y `type`, crea sesión y redirige al diario.
   - `POST /api/auth/reenviar`: reenvía verificación con límite.
   - `POST /api/auth/login`: credenciales, aviso si falta verificar.
   - `POST /api/auth/recuperar` y `POST /api/auth/restablecer`: enlace de 1 h; al cambiar contraseña se revocan las demás sesiones.
   - `POST /api/auth/logout`: borra cookies y revoca.
5. Aplicar límites de `consumir_limite`: alta 3/h por IP, login 5/15 min por email o IP, recuperación 3/h, reenvío 5/h.
6. Limpieza de sesiones inactivas durante 30 días: elegir `pg_cron` si el plan Free lo permite; si no, endpoint protegido invocado por el cron de GitHub Actions. Documentar la elección.
7. Páginas mínimas: `entrar.astro`, `crear-cuenta.astro`, `recuperar.astro`, `restablecer.astro`, `verificar.astro` con sus formularios y estados.
8. Tests de contrato de auth y de expiración: cookie con `Max-Age` correcto, 401 sin sesión, 429 al superar límites, sesión renovada al usarla.

**Tests / verificación**

- Alta → correo → verificación → login → diario, en local con Inbucket/Mailpit.
- Alta con email existente devuelve la misma respuesta y no revela nada.
- Enlace de verificación caducado y reutilizado fallan con mensaje claro.
- Recuperación con email inexistente devuelve la misma respuesta.
- Tras 30 días simulados sin uso, la sesión no vale; al usarla antes, se renueva.
- La cookie es `HttpOnly`; el token no está en `localStorage`.

**Hecho cuando:** los flujos RF-1 a RF-5 funcionan en local y los tests de sesión y límites pasan.

**Decisiones de ejecución (2026-12-10)**

- Limpieza con `pg_cron` a las 03:17 UTC; borra sesiones de más de 30 días, `limites` y `recuperaciones` antiguas.
- `astro:env` (`envField`) para las variables: Astro 7 ya no expone `locals.runtime.env`.
- La verificación es `GET /api/auth/verificar`; no hace falta una página `verificar.astro`.
- El plazo de 30 días se reescribe en cada visita, no solo al refrescar el token.
- `POST /api/auth/restablecer` exige la cookie `recuperacion` que pone el enlace del correo.
- El servidor local de correo es Mailpit (`http://127.0.0.1:54324`), no Inbucket.
- La app antigua se movió a `legacy/`: Vite servía su `index.html` en `/` durante el desarrollo.

---

## T4 — Lógica pura portada y tests

**Objetivo:** mover la lógica del legado a módulos ESM con `hoy` explícito, sin cambiar comportamiento.

**Pasos**

1. Crear `src/lib/fechas.js`, `src/lib/sesiones.js`, `src/lib/mapa.js`, `src/lib/objetivo.js`, `src/lib/validacion.js` con JSDoc y sin DOM ni red.
2. Portar las funciones del plan §3 desde `app.js`, sustituyendo `fechaDeHoy()` por el parámetro `hoy`.
3. Mantener el orden del mapa: validar → descartar futuras → deduplicar por `id`.
4. Portar los 90 tests de `tests/legacy/heat-map.test.cjs` a `tests/unit/`, divididos por módulo, con los mismos casos y los mismos resultados.
5. Añadir tests nuevos: cambio de mes y año, año bisiesto, DST, sesión futura que no reserva `id`, duplicados con distinto `id`, minutos `0`, negativos, `NaN` e infinitos, objetivo 1 y 10 080, porcentaje > 100.

**Tests / verificación**

- `node --test tests/unit` con ≥ 90 casos, todos en verde.
- Ningún uso de `toISOString()`, `new Date()` sin argumentos ni `new Date("AAAA-MM-DD")` en `src/lib`.
- Búsqueda de `Date` en los módulos puros: solo `parseFechaLocal` y `sumarDias` construyen fechas locales.

**Hecho cuando:** la lógica pura es independiente del DOM y reproduce exactamente el comportamiento del legado.

**Hecho (2026-12-11)**

- Archivos creados: `src/lib/fechas.js`, `src/lib/sesiones.js`, `src/lib/mapa.js`, `src/lib/objetivo.js`, `src/lib/validacion.js` (módulos ESM con JSDoc, sin DOM/red, con `hoy` explícito).
- Tests nuevos: `fechas.test.js` 19, `sesiones.test.js` 47, `mapa.test.js` 30, `objetivo.test.js` 13, `validacion.test.js` 10 (total 119).
- Verificación: `npm test` 218/218 en verde (legado + unitarios previos + nuevos); `npx astro check` 0 errores.
- Decisiones: no se portó el test de contraste que lee `legacy/styles.css` (no es lógica pura; se cubrirá en la tarea de interfaz) ni los tests de `cargarSesiones` con `localStorage` (T4 exige módulos sin DOM/almacenamiento).

---

## T5 — API del diario

**Objetivo:** endpoints de lectura y escritura de sesiones y objetivo, con validación, idempotencia y autorización.

**Pasos**

1. `GET /api/diario`: devuelve `{ sesiones, objetivo }` del usuario autenticado, sesiones ordenadas por `creadoEn` descendente, sin paginar.
2. `POST /api/sesiones`: valida con `validarSesionNueva`; el `id` lo manda el cliente (UUID v4); `insert ... on conflict (id) do nothing` + lectura; devuelve la sesión existente o creada; 201/200.
3. `PUT /api/objetivo`: `upsert` con validación 1–10 080; devuelve el objetivo.
4. `DELETE /api/objetivo`: borra la fila; 204.
5. `GET /api/salud`: `select 1`, sin PII, sin auth, respuesta mínima.
6. Errores homogéneos: 400 JSON inválido, 401 sin sesión, 404 recurso ajeno, 422 validación, 429 límite; mensajes en español, sin detalles técnicos.
7. Límite de escritura: máximo 60 sesiones/objetivos por minuto y usuario (trigger o comprobación en la función).
8. Tests de contrato por endpoint y de integración contra Supabase local, incluida la idempotencia y el aislamiento.

**Tests / verificación**

- El mismo `id` dos veces devuelve una sola fila.
- Un `id` de otro usuario no se revela ni se sobrescribe.
- `usuario_id`, `creadoEn` y `actualizadoEn` enviados por el cliente se ignoran.
- `/api/diario` sin cookie devuelve 401.
- `/api/salud` responde < 500 ms y no filtra datos.

**Hecho cuando:** la API cubre RF-7, RF-10 y RF-11 y ningún test puede leer datos de otro usuario.

**Hecho (2026-12-12)**

- Archivos: `src/pages/api/diario.ts`, `sesiones.ts`, `objetivo.ts`, `salud.ts`, `src/lib/diario.ts`, `tests/api/diario.test.js`.
- Verificación: `npm run test:api` 36/36 (0 fallos, ~48 s), `npm test` 218/218, `npx astro check` 0 errores, `build` correcto.
- Decisiones: idempotencia por conflicto de PK (`23505`) + lectura con RLS (200 si es del usuario, 404 genérico si es de otro); `usuario_id`/`creadoEn`/`actualizadoEn` del cliente ignorados; límite de escritura 60/min por usuario con `consumir_limite` (sin migración); `DELETE /api/objetivo` idempotente 204; `/api/salud` con `select 1` sin auth ni PII.
- Tests: el contrato arranca `astro dev` en el puerto 4323; el teardown en Windows lanza Astro con `node` (sin `npx.cmd`/`shell`) y mata el árbol con `taskkill /T /F`; `test:api` usa `--test-force-exit` como red de seguridad; la limpieza de límites de prueba usa `like 'login%'` para cubrir `login:<email>` y `login-ip:<ip>`.

---

## T6 — Interfaz del diario y estados

**Objetivo:** el diario completo, con el diseño actual y todos los estados, accesible y sin conexión controlada.

**Pasos**

1. Componentes Astro: formulario de sesión, resumen (racha, mejor racha, minutos, días), mapa de 52 semanas, objetivo y lista.
2. `src/pages/index.astro` protegido por middleware: carga `/api/diario`, calcula en cliente con la fecha local y renderiza.
3. Estilos «hoja de cuaderno» portados de `styles.css`, responsive a 320 px y zoom 200 %.
4. Estados: carga con `aria-busy`, vacío, error con `role="alert"`, éxito tras confirmar el servidor, aviso sin conexión.
5. Sin conexión: `navigator.onLine` + fallo de red; aviso persistente, escritura deshabilitada, datos marcados como no actualizados; al volver, revalidar. Sin service worker.
6. Sincronización: tras cada escritura se usa la respuesta; al recuperar foco y al volver la conexión, se pide `/api/diario`.
7. Accesibilidad: foco visible, orden de tabulación, etiquetas, contraste, mensajes anunciados, foco al primer error.
8. Página `privacidad.astro` con aviso legal, finalidad, base jurídica, conservación y contacto para derechos.

**Tests / verificación**

- Formulario: errores de fecha, tema vacío, minutos ≤ 0 y fecha futura aceptada con aviso de que no suma.
- Racha, mejor racha, semana, mes y mapa coinciden con los tests unitarios.
- Con `offline` en DevTools: aviso visible, botón deshabilitado, sin peticiones en cola.
- Al volver: los datos se revalidan y el aviso desaparece.
- Teclado completo, 375 px, 320 px, zoom 200 % y scroll del mapa.

**Hecho cuando:** la app se usa igual que la actual, con los estados y la accesibilidad de RF-12 y RF-13.

**Hecho (2026-12-12)**

- Archivos: `src/pages/index.astro`, `src/components/{Cabecera,Avisos,Rachas,Resumen,Objetivo,MapaCalor,FormularioSesion,ListaSesiones}.astro`, `src/scripts/diario.js`, `src/styles/global.css`, `src/pages/privacidad.astro`, `src/lib/contacto.ts`.
- Comportamiento: cálculo en cliente con fecha local (`hoy` explícito) y lógica pura reutilizada; estados de carga/vacío/error/éxito; sin conexión con aviso persistente y escritura deshabilitada, datos visibles sin cola ni `localStorage`/service worker y revalidación al volver `online`/foco; paridad funcional con el legado.
- Verificación: `npm test` 218/218, `npx astro check` 0 errores, `npm run build` correcto; navegador (alta/racha/objetivo, validación con foco, estado vacío, mapa con teclado, offline/online y red caída), 320 y 375 px sin desbordes y zoom 200 % equivalente; texto con contraste ≥ 4,5:1.
- Decisiones/correcciones: componentes Astro separados (sin cambiar ids/clases/ARIA); «Este mes» a un solo elemento (`textoDias`); el evento `offline` ya no duplica el mensaje en `#aviso-error`; `CORREO_CONTACTO` provisional en `src/lib/contacto.ts` (TODO T10; **resuelto 2026-12-25**: `privacidad@estudiaza.win`); la toolbar de Astro solo aparece en dev.

---

## T7 — Migración manual

**Objetivo:** importar los datos de la app antigua en la cuenta correcta, sin duplicados y sin filtrar datos personales.

**Pasos**

1. `scripts/exportar.js`: ejecutado en el navegador viejo (consola o marcador) genera el JSON versionado `diario-de-estudio/export` v1 con sesiones y objetivo.
2. `scripts/importar.js`:
   - Flags: `--email`, `--archivo`, `--dry-run`, `--objetivo=conservar|importar`.
   - Acepta el formato versionado, un array crudo y un objetivo suelto.
   - Valida cada sesión con las reglas de RF-7; las futuras se aceptan.
   - Comprueba cuenta existente y verificada; si no, aborta.
   - `origen_id` = `id` original; si falta, hash estable de los valores crudos.
   - Idempotente por `(usuario_id, origen_id)`.
   - Informe: total, importadas, omitidas, inválidas; sin contenido de sesiones.
   - `--dry-run` no escribe nada.
3. `docs/runbooks/migracion.md`: pasos previos, exportación, ejecución, comprobación, borrado del archivo.
4. Tests: dry-run, importación, reimportación, inválidos, cuenta inexistente, cuenta sin verificar, objetivo existente con cada opción.

**Tests / verificación**

- `--dry-run` deja la base exactamente igual.
- Importar dos veces el mismo archivo no duplica.
- El archivo no se registra en logs ni se sube al repositorio.
- Tras importar, el usuario ve su historial y su racha como en la app antigua.

**Hecho cuando:** RF-14 está cubierto, con runbook y pruebas de idempotencia.

**Hecho (2026-12-12)**

- Archivos: `scripts/importar.js` (ya existía; corregido para preservar `creadoEn`), `scripts/exportar.js` (ya existía), `docs/runbooks/migracion.md` (nuevo), `tests/api/importacion.test.js` (9 casos, ya existía).
- Comportamiento: `--dry-run` no escribe; importa sesiones válidas (futuras incluidas), omite inválidas, preserva `origen_id` (id original o `hash:` estable) y `creadoEn`; reimportar es idempotente por `(usuario_id, origen_id)`; con objetivo existente exige `--objetivo=conservar|importar` y sin flag aborta sin escribir; informe solo con recuentos.
- Verificación: `npm run test:api` 46/46, `npm test` 218/218, `npx astro check` 0 errores; prueba manual del CLI (aborto sin flag, dry-run sin cambios, importación real con `origen_id`/`creadoEn`, reimportación 0 nuevas) y limpieza dejando Ana 12 sesiones + objetivo 300 y Bruno 1 sesión; sin archivos de export en el repo.
- Decisiones: el CLI usa la conexión directa de Postgres (sin RLS); las inserciones van en una transacción y desactivan solo el trigger `preparar_sesion` para conservar el `creadoEn` original (el trigger se reactiva al terminar; si falla, `rollback to savepoint` lo restaura); se documenta `SUPABASE_DB_URL` para staging/producción y que la clave de servicio nunca va al navegador.

---

## T8 — Copias, monitorización y runbooks

**Objetivo:** cumplir RNF-6 y RNF-5 sin pagar, con avisos cuando algo falla.

**Pasos**

1. `.github/workflows/backup.yml`: cron 03:00 UTC y `workflow_dispatch`; `supabase db dump` o `pg_dump`; cifrado con `age`; subida a R2 con nombre `AAAA-MM-DD.sql.age`; borrado del temporal.
2. Ciclo de vida en R2: 90 días; bucket privado; credenciales solo en GitHub Secrets.
3. Alerta de copia ausente a las 26 h: dead-man's switch externo gratuito o Worker cron; elegir y documentar.
4. Monitor cada 5 minutos contra `/api/salud` con alerta por correo; petición diaria de keep-alive.
5. Runbooks: `copias.md`, `restauracion.md`, `pausa.md`, `despliegue.md`.
6. Ensayo de restauración completo en staging, con fecha y resultado anotados.
7. Export manual mensual: procedimiento y recordatorio.

**Tests / verificación**

- El workflow genera un archivo cifrado y lo sube; sin la clave no se puede leer.
- Restauración en staging desde la copia más reciente: tablas, filas y RLS correctos.
- Simular copia ausente dispara la alerta.
- `/api/salud` caído dispara la alerta.
- El proyecto sigue activo tras 8 días sin uso real.

**Hecho cuando:** hay una copia diaria restaurada con éxito y las alertas se han probado.

**Hecho (2026-12-12)**

- Archivos: `scripts/copia.js`, `tests/unit/copia.test.js`, `.github/workflows/backup.yml`, `.github/workflows/monitor.yml`, `docs/runbooks/copias.md`, `docs/runbooks/restauracion.md`, `docs/runbooks/pausa.md` y `docs/runbooks/despliegue.md`.
- Comportamiento: `copia.js` vuelca esquema de `public` + datos de `public` y `auth` con la CLI de Supabase (o `pg_dump` si no está) en un único `.sql`; usa la fecha local para el nombre, se niega a escribir dentro del repositorio, cifra con `age` y `AGE_RECIPIENT` cuando están disponibles y avisa sin fallar en silencio si faltan. Tests de nombre local, argumentos, decisión de cifrado, rutas y volcado válido.
- Workflows: `backup.yml` (03:00 UTC, `workflow_dispatch`, cifrado, R2, limpieza con `if: always()`, ping de éxito al monitor Heartbeat de UptimeRobot) y `monitor.yml` (03:30 UTC a `/api/salud`). Sin secretos en el YAML.
- Ensayo local: copia de 102 KB en Temp, restaurada en la base nueva `restauracion_t8`; recuentos original/restaurado 2/13/1 usuarios/sesiones/objetivos, 2 `auth.users`, 7 políticas RLS; aislamiento 12 vs 1 sesiones. Base temporal y archivos borrados. Sin `age` local; se usó Docker porque no hay `psql`/`pg_dump` en PATH.
- Pendiente para T10: crear repositorio/GitHub, R2 privado con ciclo de vida de 90 días, secretos (`SUPABASE_DB_URL`, `AGE_RECIPIENT`, R2, `UPTIMEROBOT_HEARTBEAT_URL`, `SALUD_URL`), monitor Heartbeat de UptimeRobot (26 h), UptimeRobot (5 min), activar workflows y ensayo de restauración en staging. El workflow no se ha ejecutado. *(Resuelto en T10; ver «Hecho (2026-12-25)» en T10: repo y workflows activos, bucket R2 con Bucket Lock, secretos, Heartbeat y monitor HTTP creados, ensayo de restauración local hecho.)*

---

## T9 — Seguridad, accesibilidad y E2E

**Objetivo:** validar el sistema completo antes de producción.

**Pasos**

1. Revisión de seguridad: RLS de cada tabla, cabeceras, CSRF, cookies, límites, errores sin filtraciones, secretos fuera del repositorio, dependencias auditadas.
2. E2E con Playwright en staging: registro → verificación → login → crear sesión → racha → mapa → objetivo → recargar → logout → recuperación.
3. E2E de dos usuarios en dos contextos: nunca se ven datos.
4. axe en las páginas principales; revisión manual de teclado, contraste, 320/375 px y zoom 200 %.
5. Pruebas de RNF-3: 10 000 sesiones, API < 500 ms y cálculos < 500 ms.
6. Pruebas de RNF-4: alta, login, recuperación, reenvío y escritura superan sus límites con 429.
7. Revisión de textos en español y mensajes de error.

**Tests / verificación**

- Todo el recorrido E2E en verde y repetible.
- Cero hallazgos críticos de seguridad abiertos.
- Cálculos y API dentro de los tiempos.
- Informe de accesibilidad con los problemas corregidos o justificados.

**Hecho cuando:** los criterios de finalización de la spec están verificados uno por uno, con evidencia.

**Parcial (2026-12-12) — Parte A**

- Dependencias: `@playwright/test` 1.66.0 y `@axe-core/playwright` 4.14.1 (dev) + Chromium. Script `test:e2e`.
- Archivos: `playwright.config.js`, `tests/e2e/ayuda.js`, `global-setup.js`, `global-teardown.js`, `recorrido-completo.spec.js`, `dos-usuarios.spec.js`, `accesibilidad.spec.js`, `responsive.spec.js` y `tests/README.md`; `.gitignore` añade `blob-report/`.
- Ejecución local contra `astro dev` en `127.0.0.1:4321`, Chromium, 1 worker: 5 tests en 2,3 min y 2,1 min en dos pasadas seguidas, en verde y sin restos.
- Cobertura: alta + verificación desde Mailpit + login + sesión + racha/mes + objetivo 300 + recarga + cierre + recuperación; aislamiento Ana/Bruno en interfaz, mapa y `/api/diario`; axe en `/`, `/entrar`, `/crear-cuenta`, `/recuperar` y `/privacidad` sin violaciones `serious`/`critical`, etiquetas de formulario y foco en el primer error; 375/320 px sin desbordes, mapa con scroll interno, 640×900 (aproximación a zoom 200 %) y flecha derecha del mapa con foco visible.
- Limpieza: `afterAll` borra por tema `E2E ` y por usuario `e2e-...@ejemplo.test`; `global-teardown` barre restos. Verificado: Ana 12 sesiones y objetivo 300, Bruno 1 sesión y sin objetivo, 2 `auth.users`, 0 filas `E2E `.
- `npm test` 232/232, `npm run test:api` 46/46, `npx astro check` 0 errores. El 4321 queda libre.
- Decisiones: el alta vive en `/crear-cuenta` (no `/registro`); los enlaces del correo se abren sobre `127.0.0.1` para no mezclar cookies con `localhost`; los límites se limpian al inicio de cada pasada (`login%`, `alta%`, `recuperar%`, `recuperacion%`, `reenvio%`, `escritura%`); `main h1` evita los `h1` que añade la toolbar de Astro en dev; la configuración añade `System32` al `PATH` porque Playwright cierra el servidor con `taskkill` y algunos entornos (Git Bash) no lo tienen, lo que colgaba el proceso.
- Pendiente para la parte B: revisión de seguridad, rendimiento con 10 000 sesiones, 429 de los límites, revisión de textos y marcar T9.

**Hecho (2026-12-13) — Parte B**

- Informe completo en `docs/seguridad/revision-t9.md` (checklist con estados OK / corregido / pendiente T10).
- Seguridad: RLS verificada en las cinco tablas (`limites` y `recuperaciones` internas incluidas) y `EXECUTE` de `consumir_limite()` y `limpiar_sesiones_inactivas()` solo para `service_role`. 7 tests nuevos (sin duplicar) en `tests/seguridad/autorizacion.test.js` y `tests/api/limites.test.js`: escritura anónima, objetivo a nombre ajeno, update/delete de `usuarios`, escritura en `limites`, lectura/escritura de `recuperaciones`, privilegios de las funciones y RLS en cinco tablas.
- **Hallazgo corregido (CSP):** con `script-src 'self'` los `<script type="module">` en línea de las páginas se habrían bloqueado en producción. Ahora `astro.config.mjs` activa `security.csp` (hashes por página) y el middleware solo añade `frame-ancestors 'none'` a la política existente; se quitó el único estilo en línea (`Cabecera.astro`). Verificado en el build servido con `wrangler dev`: CSP con hashes, `style-src 'self'`, sin errores en consola (Chrome) en `/entrar` y en el diario.
- CSRF (403 con `Origin` ajeno y sin cookies), cookies (`HttpOnly`, `SameSite=Lax`, `Path=/`, 30 días; `recuperacion` 900 s), errores genéricos sin trazas (404, 400, 413, 401) y `usuario_id`/`creadoEn` del cliente ignorados: comprobados por HTTP. Página 404 propia en español.
- Secretos: solo en `.env` (ignorado); `.env.example` sin valores; sin claves en código, tests ni docs. `npm audit`: 5 moderadas en `css-what` → `svgo` → `astro`, arreglo con ruptura; documentado sin actualizar.
- RNF-3 con usuario temporal y 10 000 sesiones (borrados después): cálculos 280 ms en total (`calcularRacha` 65, mejor racha 66, semana 46, mes 46, mapa 57) y `GET /api/diario` 581 ms de mediana (1,98 MB); con carga normal, mediana 85 ms y p95 111 ms. **Decisión (2026-12-13):** se acepta como excepción de v1 que `GET /api/diario` tarde ~581 ms con 10 000 sesiones, porque la paridad estricta exige devolver la lista completa sin paginación. Se mantiene el objetivo de < 500 ms para cálculos y para uso normal; para v1.1 se propone paginación o resumen en servidor. Test permanente ligero en `tests/unit/rendimiento.test.js` (10 000 sintéticas, tope 2 s).
- RNF-4 por HTTP: alta 3/h → 429 a la 4.ª; login 5/15 min → 429 a la 6.ª; recuperación 3/h → 429 a la 4.ª; reenvío 5/h → 429 a la 6.ª; escrituras 60/min → 429 a la 61.ª. Mismo mensaje con cuenta real e inventada; el 429 no bloquea el resto de peticiones ni la lectura. `public.limites` quedó vacía.
- Textos y ARIA: `aria-live` redundante fuera donde ya hay `role="alert"`, aviso de verificación/reenvío anunciado, foco al primer campo inválido en las cuatro pantallas, mensajes de privacidad corregidos, favicon en línea. **Decisión (2026-12-13) — RF-7:** se retirará en código el atributo `maxlength="200"` del tema por coherencia con RF-7, que no impone límite funcional de longitud; el texto de RF-7 no cambia.
- Verificación final: `npm test` 234/234, `npm run test:api` 53/53, `npm run test:e2e` 5/5 y `npx astro check` 0 errores. Semilla intacta (2 usuarios, 13 sesiones, objetivo 300) y puertos 4321–4323 libres.
- Pendiente T10: CSP/HSTS/`Secure` reales en HTTPS, `npm audit` tras actualizar Astro, origen no expuesto (fiabilidad de `CF-Connecting-IP`), restauración trimestral y despliegue. *(Resuelto 2026-12-25: HTTPS/CSP/HSTS/CSRF verificados en prod y staging, `npm audit` 0 con overrides, sin origen propio fuera de Cloudflare; ver «Cierre de T10 (2026-12-25)» en `docs/seguridad/revision-t9.md` y el bloque de T10.)*

**Correcciones tras la validación — tanda 2 (2026-12-13)**

- **RF-9 (scroll y día activo):** la primera carga coloca `#mapa-scroll` en el extremo derecho (semana actual, respetando RTL) cuando el contenedor ya es visible; al repintar (guardar, revalidar, foco) se conservan el día activo y `scrollLeft`, y si el día ya no está en el mapa se vuelve a hoy y al extremo derecho. Las flechas usan `focus({ preventScroll: true })` + `scrollIntoView({ block: "nearest", inline: "nearest" })`. La elección del día activo es la función pura `elegirDiaActivo()` de `src/lib/mapa.js`, con 3 tests unitarios.
- **RF-10 (barra de progreso):** `#objetivo-barra` (`role="progressbar"`, `aria-valuemin/max/now` y `aria-label` en español) con relleno limitado al 100 % y estilos de regla de cuaderno; oculta cuando no hay objetivo, junto con el porcentaje.
- **RF-5 (sesión caducada):** el middleware redirige a `/entrar?sesion=caducada&volver=…` solo en páginas protegidas (las APIs siguen con 401 JSON) y `/entrar` muestra «Tu sesión ha caducado. Vuelve a iniciar sesión.». `volver` sigue pasando por `destinoInterno`; `sesion` se compara con un valor fijo y no se refleja. Los 401 del cliente redirigen también con el aviso.
- **RF-13 (ARIA de errores):** los errores de campo del formulario de sesión y del objetivo pasan a `role="alert"`; `#aviso-error` sigue reservado a fallos de red/servidor, sin anuncios duplicados.
- **RF-1 (alta):** la casilla acepta «política de privacidad y términos del servicio» (ambos enlazan a `/privacidad`, sin página nueva) y cualquier error de validación vacía los campos de contraseña sin borrar email ni casillas.
- **Tests:** 3 unitarios nuevos (`elegirDiaActivo`) y 3 E2E nuevos (`tests/e2e/mapa-y-objetivo.spec.js`) para scroll inicial/día activo, barra de objetivo y aviso de caducidad. `npm test` 237/237, `npm run test:api` 57/57, `npm run test:e2e` 8/8 en dos pasadas seguidas y `npx astro check` 0 errores. La suite E2E limpia solo los contadores de login antes de cada entrada porque ya hace más de 5 logins por IP en una pasada (el límite se prueba en `tests/api`).

**Correcciones tras la 2.ª validación — vuelta extra (2026-12-14)**

- **RNF-1 / redirección abierta:** `destinoInterno()` rechaza caracteres de control C0 y DEL, rutas que no empiezan por una sola barra (`//`, `/\`) y cualquier destino cuyo origen resuelto con el parser WHATWG no coincida con la base; devuelve `/`. Test con `"/\t/evil.com"`, `"/\n/evil.com"`, `"/\r\n/evil.com"`, `"/\\evil.com"`, `"//evil.com"`, `"https://evil.com"` y rutas válidas con query y hash.
- **T9 E2E determinista:** `dos-usuarios.spec.js` crea la sesión de 45 min en un día vacío a 60 días (la semilla usa hoy, los 31 días anteriores y hoy + 3), dentro del rango del mapa y con nivel 3 esperado según `src/lib/mapa.js`; ya no depende de la fecha del seed. Comprueba que la celda está a nivel 0 antes y mantiene el aislamiento de Ana/Bruno (lista, mapa, totales y `/api/diario`).
- **RF-5:** el aviso de sesión caducada usa el texto exacto del Anexo B: «Tu sesión ha caducado. Vuelve a iniciar sesión.».
- **Limpieza y documentación:** `global-teardown.js` borra los contadores técnicos de `public.limites`; `docs/seguridad/revision-t9.md` actualizado (maxlength retirado, recuentos y correcciones de la tanda 2).
- **Tests:** 238 unitarios, 57 API, 8 E2E (dos pasadas seguidas) y `npx astro check` 0 errores.

---

## T10 — Despliegue y cierre

**Objetivo:** producción funcionando en el dominio propio, con documentación y memoria al día.

**Pasos**

1. Crear cuentas gratuitas (con aprobación): Supabase, Cloudflare y Resend. Configurar dominio y `auth.<dominio>`.
2. Proyecto `staging` y `prod` en Supabase, región UE; migraciones aplicadas; RLS verificada en ambos.
3. Cloudflare Workers con Workers Builds (integración Git) conectado al repositorio: build `npm run build` (el adaptador genera `dist/client`, `dist/server/entry.mjs` y `dist/server/wrangler.json`; deploy con `wrangler deploy` o desde el propio build); variables y secretos por entorno; rama `staging` para staging (URL de preview) y rama `main` para producción con aprobación manual.
4. SMTP de Resend en Supabase, SPF/DKIM/DMARC y prueba real en Gmail y Outlook.
5. Desplegar, ejecutar la lista de validación del ADR §10 y la de la spec §8.
6. Actualizar `AGENTS.md`, `MEMORY.md`, `README` y `docs/runbooks`.
7. Revisión de coste: confirmar 0 €/mes y anotar la fecha de la próxima revisión trimestral.

**Tests / verificación**

- Producción responde en el dominio propio con HTTPS.
- Dos usuarios reales de prueba no se ven entre sí.
- Correos llegan a bandeja de entrada.
- Copia diaria activa y primera restauración programada.
- Coste real del mes: 0 € además del dominio.

**Hecho cuando:** producción está en uso, documentada y con copias y alertas funcionando.

**En curso (2026-12-14) — staging: migraciones y verificaciones**

- **Decisión (2026-12-14) — hosting:** se cambia el destino de Cloudflare Pages a **Cloudflare Workers con integración Git (Workers Builds / Workers CI)**, aprobado por el usuario. Motivo: `@astrojs/cloudflare` 14 (Astro 7, ya instalado) ya no soporta Pages; el build genera `dist/client` + `dist/server/entry.mjs` + `dist/server/wrangler.json` (Worker con assets), sin `_worker.js` ni `_routes.json`. Mismo plan gratuito (100 000 peticiones/día), misma cuenta de Cloudflare, preview por rama (`staging`) y producción en `main` con dominio `estudiaza.win`. Sin cambios de código ni de proveedores (Supabase, Resend, R2 siguen igual). En local se probó el runtime con `wrangler dev` sobre `dist/server`: `/api/salud` 200 y CSP con hashes OK. Enmienda en `docs/adr/001-arquitectura.md`; `spec.md` y `plan.md` actualizados.
- Hecho:
  - Repositorio git en `main` con push correcto a `origin` (`https://github.com/cirohz01/diario-de-estudio.git`, privado): `main...origin/main` sincronizado y `HEAD` = `origin/main` = `632df49`. Rama `staging` creada y subida a `origin`.
  - `.gitignore` revisado: ignora `.env`, `.env.*` (salvo `.env.example`), `.dev.vars`, `.astro/`, `dist/`, `.wrangler/`, `node_modules/`, `test-results/`, `playwright-report/`, `blob-report/`, `*.age`, `*.sql.age`, `diario-de-estudio-export*.json`, `*.log`, `.DS_Store`, `Thumbs.db`, `.vs/`, `.vscode/` y `.idea/`; no ignora `supabase/seed.sql`, `supabase/migrations/` ni `tests/`.
  - Dominio: `estudiaza.win` comprado en Cloudflare. Región Supabase: Fráncfort (UE).
  - Proyecto Supabase staging `ejnvrfwhtewkfijveiap` (`diario-de-estudio-staging`, `eu-central-1`, `ACTIVE_HEALTHY`, Postgres 17.12) enlazado con `npx supabase link`.
  - Migraciones aplicadas en staging con CLI 3.6.0 (`npx supabase db push --remote --yes`): `0001_esquema`, `0002_rls`, `0003_limites`, `0004_sesiones`. En CLI 3.6 `db push` apunta por defecto a **local**; hay que pasar `--remote` (la CLI etiqueta el proyecto enlazado como «production» porque no hay ramas; es staging). `seed.sql` no se aplicó.
  - Verificado por SQL en staging: 5 tablas en `public` (`usuarios`, `sesiones_estudio`, `objetivos`, `limites`, `recuperaciones`) con RLS activo; 7 políticas RLS (todas para `authenticated`, ninguna para `anon`); triggers `preparar_sesion`, `preparar_objetivo` y `sincronizar_usuario` (en `auth.users`); `EXECUTE` de `consumir_limite` y `limpiar_sesiones_inactivas` solo para `service_role` (rechazado a `anon` y `authenticated`); `anon` sin privilegios de tabla; `authenticated` sin acceso a `limites` ni `recuperaciones`.
  - `pg_cron` 1.6.4 disponible en el plan Free: extensión instalada y trabajo `limpiar-sesiones` (`17 3 * * *`) activo. `cron.job_run_details` aún vacío (primera ejecución a las 03:17 UTC). No hace falta adaptar migraciones.
  - RLS real con dos usuarios verificada en staging dentro de una transacción revertida (Ana y Bruno temporales con `set local role authenticated` y `request.jwt.claims`): Ana ve 1 sesión propia, 0 de Bruno, 1 objetivo y 1 usuario; un `insert` con `usuario_id` de Bruno se rechaza con `42501`; un `update` de sesión se rechaza con `42501`; Bruno ve 1 sesión propia, 0 objetivos y 1 usuario. Tras el rollback, `auth.users`, `usuarios`, `sesiones_estudio`, `objetivos`, `limites` y `recuperaciones` quedan a 0.
  - Configuración remota: `supabase/config.jsonc` es solo local (no se aplica en remoto). `npx supabase config diff --remote` muestra 17 diferencias; relevantes: `api.max_rows` remoto 1000 frente a 100000 local; `auth.site_url` remoto `http://localhost:3000`; `additional_redirect_urls` vacío; asuntos y plantillas de correo en inglés por defecto; `otp_expiry` 3600 frente a 86400; `otp_length` 8 frente a 6; `max_frequency` 1m frente a 1s; MFA TOTP activo en remoto. La CLI 3.6 tiene `config push --remote` (previa con `config diff`), pero no se ejecutó.
  - README con sección «Entornos y despliegue».

**Verificación del despliegue (2026-12-16)**

- **Workers desplegados:** staging `diario-de-estudio-staging` en `https://diario-de-estudio-staging.cirohz01.workers.dev`; producción `diario-de-estudio` en `https://diario-de-estudio.cirohz01.workers.dev`.
- **Staging (workers.dev) — correcto:** `/` → 302 `/entrar?sesion=caducada&volver=%2F`; `/entrar`, `/privacidad`, `/crear-cuenta` y `/recuperar` → 200; CSP con hashes en `/entrar` y cabeceras HSTS, `X-Request-Id`, `Cache-Control: private, no-store`, `x-content-type-options: nosniff` y `referrer-policy: strict-origin-when-cross-origin`. `POST /api/auth/login` con `Origin` del Worker y credenciales inventadas → 401 genérico; con `Origin: https://evil.example` → 403 «Origen no permitido.»; `GET /api/diario` sin cookie → 401. `Origin: https://staging.estudiaza.win` se acepta y `Origin: https://estudiaza.win` se rechaza (403): el `APP_URL` del Worker de staging es el correcto.
- **Seed y prueba autenticada:** `supabase/seed.sql` aplicado en staging con `npx supabase db query --remote --yes --file supabase/seed.sql` (2 usuarios, 13 sesiones, 1 objetivo). Login de Ana → 200; `GET /api/diario` con la cookie → 200 con 12 sesiones y objetivo de 300 min.
- **`/api/salud` en staging → 503 `{"ok":false,"mensaje":"No disponible."}`.** Causa: en staging `service_role` no tiene privilegios de tabla sobre `public.*` (`has_table_privilege` = false en las 5 tablas; REST con la clave de servicio → 403 `42501`). Las migraciones `0002`–`0004` solo conceden permisos a `authenticated`/`anon` y `execute` a `service_role` sobre las funciones `security definer`; no hay `select`/`insert`/`update`/`delete` para `service_role` sobre las tablas. El diario funciona porque usa `authenticated` + RLS; `/api/salud` falla porque consulta `public.usuarios` con la clave de servicio. Pendiente de corregir en migraciones antes de producción (corregido el 2026-12-16 con `0005`, ver abajo). Los límites de login funcionan porque `consumir_limite` es `security definer`.
- **Producción (workers.dev) → 500:** los assets (`/_astro/*.css` y `*.js`) responden 200, pero `/`, `/entrar`, `/privacidad`, `/crear-cuenta`, `/recuperar`, `/api/salud`, `/favicon.ico` y `/no-existe` devuelven 500 con cuerpo vacío y sin cabeceras de la app. Compatible con un fallo al cargar el módulo del Worker por faltar algún secreto `SUPABASE_*` en el Worker de producción (Astro valida los secretos al importar; no se pudo confirmar sin sesión de `wrangler`). No sirve todavía.
- **DNS:** `estudiaza.win` está en los nameservers de Cloudflare (`leo`/`zita`), pero no hay registros A/AAAA/CNAME para el apex ni `www`; `staging.estudiaza.win` y `auth.estudiaza.win` dan NXDOMAIN. Los dominios propios no responden aún; solo `*.cirohz01.workers.dev`.
- **Config remota de Supabase staging:** sin cambios (`npx supabase config diff --remote`): `api.max_rows` 1000 frente a 100000 local, `auth.site_url` `http://localhost:3000`, `additional_redirect_urls` vacío, plantillas en inglés, `otp_expiry` 3600, `otp_length` 8 y MFA TOTP activo.

**Permisos de `service_role` y config remota (2026-12-16)**

- **Migración `0005_permisos_service_role.sql`:** `grant usage on schema public`, `select/insert/update/delete` en todas las tablas de `public`, `usage/select` en secuencias y `alter default privileges` del propietario (`postgres`) para tablas y secuencias futuras. Sin privilegios nuevos para `anon` ni `authenticated`. Test de regresión en `tests/seguridad/autorizacion.test.js`: `service_role` tiene los cuatro privilegios en las 5 tablas y `usage` en el esquema.
- **Local:** `npx supabase db reset` aplica `0001`–`0005` y el seed sin errores; `npm run test:api` en verde; `/api/salud` sigue en 200 (lo cubre `tests/api/diario.test.js`).
- **Staging:** `npx supabase db push --remote --yes` aplica solo `0005`. Verificado por SQL: `has_table_privilege('service_role', 'public.<tabla>', ...)` = true en `select`, `insert`, `update` y `delete` para las 5 tablas. `GET https://diario-de-estudio-staging.cirohz01.workers.dev/api/salud` → **200** `{"ok":true}`; `/` 302, `/entrar` y `/privacidad` 200 y `POST /api/auth/login` con credenciales inventadas → 401 genérico.
- **Config remota de staging:** aplicada con `npx supabase config push --remote=<ref> --workdir <temp>` usando un config temporal (sin modificar `supabase/config.jsonc`): `api.max_rows = 100000`; en Auth `site_url = https://staging.estudiaza.win`, `additional_redirect_urls = ["https://staging.estudiaza.win/**"]`, `email.otp_expiry = 86400`, `otp_length = 6` y `max_frequency = "1s"`. El primer intento incluyó las plantillas (`template.confirmation`/`recovery` con `content_path`): Auth lo rechazó entero con 400 `entitlement_required` («Email template modification is not available for free tier projects using the default email provider... configure a custom SMTP provider») y la API sí quedó actualizada; el segundo push sin plantillas actualizó Auth. `config diff` tras el push: 0 `update` y 7 propiedades `remote_only` que no se tocaron (`enable_confirmations`, MFA TOTP, pooler, `storage.vector`).
- **Plantillas de correo en español:** siguen pendientes en staging; en plan Free con proveedor de correo por defecto no se pueden modificar por API. Cuando se configure SMTP propio (Resend), se podrán empujar con `config push` desde un config temporal (las plantillas están en `supabase/templates/`) o pegarlas en el dashboard. *(Resuelto: plantillas aplicadas en staging el 2026-12-19 y en prod el 2026-12-22.)*

**Staging verificado en dominio propio (2026-12-16)**

- **HTTPS forzado:** con *Always Use HTTPS* activo en Cloudflare (zona `estudiaza.win`), `http://staging.estudiaza.win/` → **301** `Location: https://staging.estudiaza.win/` y `http://staging.estudiaza.win/api/salud` → **301** `Location: https://staging.estudiaza.win/api/salud` (no responde 200 en claro). `https://staging.estudiaza.win/api/salud` → **200** `{"ok":true}` con HSTS, CSP `frame-ancestors 'none'`, `Cache-Control: private, no-store`, `X-Request-Id` y cabeceras de seguridad.
- **Estado de staging:** desplegado y verificado en `https://staging.estudiaza.win` — Worker `diario-de-estudio-staging` (Cloudflare Workers con Workers Builds, rama `staging`), Supabase staging `ejnvrfwhtewkfijveiap` en Fráncfort con migraciones `0001`–`0005` (incluida `0005_permisos_service_role.sql`), config remota aplicada (`api.max_rows = 100000`, `site_url`/redirecciones de staging, `otp_expiry = 86400`, `otp_length = 6`, `max_frequency = 1s`), `seed.sql` ficticio aplicado (2 usuarios, 13 sesiones, 1 objetivo), login de Ana 200, `/api/diario` 12 sesiones / 300 min, CSRF 403 con origen ajeno, `/` → 302 `/entrar?sesion=caducada`, páginas públicas 200 y `/api/salud` 200.

**SMTP propio y plantillas en español en staging (2026-12-19)**

- **SMTP de Resend configurado en Supabase staging** por el usuario (`no-reply@auth.estudiaza.win`, `smtp.resend.com:465`, usuario `resend`, remitente «Diario de Estudio»); `config diff --remote` lo muestra como 6 propiedades `remote_only` (credencial no comparada). SPF/DKIM/DMARC del dominio y prueba real en Gmail/Outlook siguen pendientes de comprobar con un buzón propio. *(Resuelto en parte el 2026-12-25: correo real de verificación/recuperación probado en staging el 2026-12-19; SPF vía CNAME `send.auth.estudiaza.win` y DKIM `resend._domainkey.auth.estudiaza.win` comprobados por DoH. Resuelto el 2026-12-26: DMARC `_dmarc.estudiaza.win` TXT `v=DMARC1; p=none; rua=mailto:privacidad@estudiaza.win` publicado y verificado por DoH; prueba en Outlook no consta.)*
- **Plantillas en español aplicadas en staging** con `npx supabase config push --remote=ejnvrfwhtewkfijveiap --workdir <temp> --yes` desde un config temporal fuera del repo (copia del local con los valores remotos de staging y las plantillas `supabase/templates/`): Auth actualizó asuntos y contenido de `confirmation` y `recovery` (5 propiedades, incluida `password_requirements = ""`); API y Storage ya estaban al día. Con SMTP propio ya no aparece el `400 entitlement_required`. Workdir temporal borrado.
- **Ajustes Auth intactos tras el push** (`config diff --remote`): `site_url = https://staging.estudiaza.win`, `additional_redirect_urls = ["https://staging.estudiaza.win/**"]`, `max_rows = 100000`, `otp_expiry = 86400`, `otp_length = 6`, `max_frequency = 1s` y MFA TOTP remoto sin cambios; no quedan diferencias en las plantillas.
- **Prueba de recuperación:** `GET /api/salud` → 200 `{"ok":true}`, `/entrar` → 200 y `POST /api/auth/recuperar` con `ana@ejemplo.test`, `Origin: https://staging.estudiaza.win` → **200** `{"ok":true,"mensaje":"Si el email está registrado, te hemos enviado un enlace para elegir una contraseña nueva."}` (sin error de configuración; el buzón ficticio puede rebotar en Resend). Contadores `recuperar%` y `login%` de `public.limites` en staging borrados (0 restantes).

**Correo real, R2/age y limpieza de staging (2026-12-19)**

- **Prueba real de correo en staging:** el usuario creó una cuenta con su correo real en `https://staging.estudiaza.win`, recibió el correo de verificación en español, verificó, entró, creó una sesión de prueba y probó `/recuperar`. Los flujos reales de verificación y recuperación funcionaron con SMTP de Resend y plantillas en español.
- **Limpieza de la cuenta de prueba:** se localizó exactamente 1 usuario no seed en staging (`183b3073-5d96-4cb6-be40-88fc98d2d9dc`, sin sesiones ni objetivos). En una transacción se borraron sus filas de `sesiones_estudio` y `objetivos`, se purgaron `recuperaciones` y los contadores de `public.limites`, y después se borró `auth.users` (con `on delete cascade` hacia `public.usuarios`, verificado en la definición de la FK). Recuento final verificado: 2 usuarios (`ana@ejemplo.test` y `bruno@ejemplo.test`), 13 sesiones (12 de Ana + 1 de Bruno), 1 objetivo (300 min), 2 `auth.users`/2 `auth.identities`, 0 `recuperaciones` y 0 `limites`. Ana y Bruno intactos.
- **R2 y `age`:** el usuario creó el bucket privado de R2 y el par de claves `age` (la clave privada no se guarda en el repositorio).
- **Monitorización:** el usuario indica que ha creado los monitores de UptimeRobot (Heartbeat de 26 h y HTTP cada 5 min a `/api/salud`); pendiente comprobar que están activos y que `UPTIMEROBOT_HEARTBEAT_URL` coincide con el secret de GitHub. *(Resuelto el 2026-12-25: Heartbeat con ping del workflow y monitor HTTP de producción a `https://estudiaza.win/api/salud` creados por el usuario; no consta la fecha de creación. Prueba de notificación resuelta el 2026-12-26: *Send Test Notification* en ambos monitores con correo recibido.)*
- **Verificación (2026-12-19):** `GET https://staging.estudiaza.win/api/salud` → 200 `{"ok":true}`, login de Ana → 200 con el seed, `npm test` 238/238 y `npx astro check` 0 errores. Contadores de login generados en la comprobación borrados (`limites` = 0).

**Diagnóstico de la copia diaria (2026-12-21)**

- **Síntoma:** las ejecuciones programadas de `backup.yml` (evento `schedule`) fallan en «Crear el volcado» con `FATAL: password authentication failed for user "postgres"` contra `aws-0-eu-central-1.pooler.supabase.com:5432`. El usuario había actualizado `SUPABASE_DB_URL` (Session pooler de staging) después; no consta ninguna ejecución `workflow_dispatch` posterior, así que las fallidas son las antiguas.
- **Reproducción local sin credenciales reales:** contra el pooler, con usuario `postgres.ejnvrfwhtewkfijveiap` y contraseña inventada, el servidor responde literalmente `password authentication failed for user "postgres"`: Supavisor nombra así al usuario interno aunque la cadena lleve el ref. Si el usuario fuera solo `postgres`, el error es otro (`(ENOIDENTIFIER) no tenant identifier provided`). En este equipo `npx supabase db dump` no puede ejecutarse (Docker Desktop parado); el parseo se comprobó con `new URL`, `pg-connection-string` y `pg` (dependencia de desarrollo).
- **URL mal formada:** `pa@ss` y `pa:ss` sin percent-encode se parsean igual en Node y libpq (funcionan); `pa/ss` y `pa#ss` dan `Invalid URL`; un `%` sin dos dígitos hexadecimales es percent-encoding inválido; un espacio o salto de línea al copiar también rompe la URL (y `new URL` los elimina o codifica, por eso se revisan antes). Hay que percent-encodear `@ : / ? # [ ] % &` y espacios, o usar una contraseña solo de letras y números.
- **Workflow:** nuevo paso previo «Comprobar la URL de conexión (sin mostrar secretos)» (valida con `new URL` y muestra protocolo, usuario, host, puerto, base de datos y longitud de la contraseña; falla con mensaje claro si falta algo, si el host no es de Supabase, si el usuario del pooler no es `postgres.<ref>` o si es el puerto 6543), `actions/checkout@v4` → `v5` y nota en comentarios de lanzar *Run workflow* (`workflow_dispatch`) tras cambiar un secret. Runbook `copias.md` con la sección «Si falla la autenticación del volcado». Se integran los 4 commits «Update backup.yml» que el usuario hizo en GitHub: el paso `psql ... SELECT 1` que había quedado pegado dentro de «Instalar la CLI de Supabase» (YAML válido pero una sola orden inválida) pasa a ser un paso propio «Probar la conexión a la base con psql» con `env: SUPABASE_DB_URL` y `set -euo pipefail`.
- **CLI de Supabase (2026-12-21):** la ejecución manual (`workflow_dispatch`) pasó «Comprobar la URL de conexión» y «Probar la conexión a la base con psql» (`SELECT 1`), pero falló en «Crear el volcado» con `supabase: command not found` (exit 127): `sudo npm install --global supabase` termina sin dejar el comando en el PATH (npm global ya no es la vía soportada). Se sustituye por la acción oficial `supabase/setup-cli@v3` con `version: "^3.6"` (CLI 3.x, porque en v4 `db dump --db-url` cambia a `--remote`) y se añade el paso «Comprobar la CLI de Supabase» (`supabase --version`). YAML validado con `yaml`, `npm test` 238/238 y `npx astro check` 0. Runbook `copias.md` actualizado.
- **age 1.4.0 y claves post-cuánticas (2026-12-21):** con la CLI arreglada, la ejecución manual pasó el volcado y llegó a «Cifrar con age», donde falló con `age: error: failed to wrap key for recipient #0: pq plugin: couldn't start plugin: exec: "age-plugin-pq": executable file not found in $PATH`. Causa: la clave `AGE_RECIPIENT` se generó con **age 1.4.0** en Windows (claves post-cuánticas `age1pq…` por defecto) y el paquete `age` de `apt` en Ubuntu es anterior y trata esas claves como un plugin `pq`. Arreglo: el paso `apt` instala **solo** `postgresql-client` («Instalar el cliente de PostgreSQL»); paso nuevo «Instalar age 1.4.0» descarga `age-v1.4.0-linux-amd64.tar.gz` del release oficial con `curl -fsSL`, verifica `sha256` `63d2f666efd5456eff86c956449ecb322f2b6eb6c5a5af4714ebb318650867cd`, lo extrae en `$RUNNER_TEMP/age` (`--strip-components=1`: `age`, `age-keygen` y `age-plugin-pq` en la raíz) y añade ese directorio entero a `GITHUB_PATH` (hace falta para que `age` encuentre `age-plugin-pq`); paso «Comprobar age» con `age --version`, `command -v age`, `command -v age-keygen` y `command -v age-plugin-pq`. Sin cambios en el paso de cifrado ni en secretos. Tarball descargado en local para comprobar tamaño (19 429 511 bytes), `sha256` y estructura interna; borrado después. YAML validado con `yaml` (14 pasos en el orden esperado), `npm test` 238/238 y `npx astro check` 0. Runbooks `copias.md` y `restauracion.md` actualizados (age ≥ 1.4 para descifrar).
- **R2_ENDPOINT y secretos de R2 (2026-12-21):** con age arreglado, la ejecución manual llegó a «Subir a R2» y falló con `aws: [ERROR]: Invalid endpoint` (exit 255): el secret `R2_ENDPOINT` no tiene el formato exacto. Paso nuevo «Comprobar la configuración de R2 (sin mostrar secretos)» antes de «Subir a R2» (Node, `env:` con los 4 secretos R2): valida `R2_ENDPOINT` sin espacios/controles, sin comillas ni `<`/`>`, `new URL`, protocolo `https:`, host `/^[0-9a-f]{32}\.r2\.cloudflarestorage\.com$/i`, sin barra final, sin ruta y sin query/hash (muestra solo el host); `R2_BUCKET` no vacío, sin espacios, sin `s3://` ni `/` (solo longitud); `R2_ACCESS_KEY_ID` y `R2_SECRET_ACCESS_KEY` no vacíos (solo longitud); si algo falla, sale con 1 e indica Cloudflare → R2 → Overview → S3 API (`https://<account_id>.r2.cloudflarestorage.com`, sin barra final). YAML validado con `yaml` (15 pasos), `npm test` 238/238 y `npx astro check` 0. Runbook `copias.md` actualizado.
- **Credenciales de R2 (2026-12-22):** la ejecución manual pasó la validación de R2, el volcado y el cifrado, pero «Subir a R2» falló con `AWS_ERROR_HTTP_INVALID_HEADER_VALUE: Invalid header value` (exit 1): el `Authorization` de `aws s3 cp` es inválido, casi siempre porque `R2_ACCESS_KEY_ID` o `R2_SECRET_ACCESS_KEY` llevan un espacio, un salto de línea o caracteres no hexadecimales al pegarse. «Comprobar la configuración de R2» rechaza ahora espacios/controles (`/[\s\u0000-\u001f\u007f]/`) en ambas credenciales con el mensaje «contiene espacios o saltos de línea; vuelve a copiarlo del panel de R2 sin espacios», exige hexadecimal puro de longitud 32 o 64 (si no, falla indicando solo la longitud), y para `R2_BUCKET` exige `[a-z0-9.-]` y 3–63 caracteres. Sin mostrar valores. YAML validado con `yaml` (15 pasos), script probado en local (salto de línea, espacio, no hex, longitudes y buckets inválidos fallan; 32/64 hex pasa), `npm test` 238/238 y `npx astro check` 0. Runbook `copias.md` con el diagnóstico y cómo recrear el token.
- **Endpoint R2 con jurisdicción EU y `AccessDenied` (2026-12-22):** la ejecución manual pasó la validación R2, el volcado y el cifrado, y falló en «Subir a R2» con `An error occurred (AccessDenied) when calling the PutObject operation: Access Denied`. El token `diario-de-estudio-copias-backup` es *Account API Token* con **Object Read & Write**, aplicado a `diario-de-estudio-copias` y el bucket tiene **jurisdicción EU**: en R2, los buckets con jurisdicción usan endpoint S3 con el segmento de jurisdicción (`https://<32-hex>.eu.r2.cloudflarestorage.com`, o `.fedramp.`); sin `.eu.` se apunta a la jurisdicción por defecto y el `PutObject` da `AccessDenied`. Cambio en «Comprobar la configuración de R2 (sin mostrar secretos)»: el host admite `^[0-9a-f]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com$` (sin otros segmentos; sigue exigiendo https, sin espacios, comillas, plantilla, barra final, ruta, query ni hash), imprime la jurisdicción detectada y el mensaje de error remite a Cloudflare → R2 → bucket → Settings → S3 API e indica el `.eu.`. YAML validado con `yaml` (15 pasos), script probado en local (normal, `.eu.`, `.EU.` y `.fedramp.` pasan; `abc`, `.xx.`, doble segmento, barra final, ruta, http, query, hash y bucket con espacio fallan), `npm test` 238/238 y `npx astro check` 0. Runbook `copias.md` con el formato con jurisdicción y diagnóstico de `AccessDenied` (endpoint del bucket con `.eu.` si es EU, `R2_BUCKET` exacto y token con Object Read & Write aplicado a ese bucket).
- **Bucket Lock e idempotencia diaria (2026-12-22):** la ejecución manual en verde subió la copia `2026-12-22.sql.age`; al relanzarla el mismo día, «Subir a R2» falló con `ObjectLockedByBucketPolicy` (`The object is locked by the bucket policy`) porque Bucket Lock impide sobrescribir la copia existente. Configuración real del bucket (EU): Object Lifecycle Rule `eliminar-copias-90-dias` (Delete objects, Enabled, 90 días), Bucket Lock Rule `eliminar-copias-90-dias` (All objects, Lock Duration 89 días, Enabled) y Default Multipart Abort Rule activada; el bloqueo de 89 días protege la copia y deja que el borrado de los 90 días pueda ocurrir. Paso nuevo «Comprobar si la copia de hoy ya existe» (`id: copia_hoy`) antes de «Subir a R2»: calcula `FECHA="$(date -u +%F)"`, escribe `fecha=$FECHA` y `existe=true|false` en `$GITHUB_OUTPUT`, y consulta con `aws s3api head-object --bucket "$R2_BUCKET" --key "$FECHA.sql.age" --endpoint-url "$R2_ENDPOINT" >/dev/null 2>&1` (logs «La copia de hoy ya existe en R2 (protegida por Bucket Lock); no se sobrescribe.» o «No hay copia de hoy en R2; se subirá.»). «Subir a R2» añade `if: steps.copia_hoy.outputs.existe != 'true'` y usa `${{ steps.copia_hoy.outputs.fecha }}` en la clave; el ping sigue con `if: success()` (relanzar el mismo día termina en verde y hace ping), «Borrar temporales» con `if: always()` y el aviso con `if: failure()`. La carrera entre comprobación y subida (`ObjectLockedByBucketPolicy`) se deja fallar con su mensaje (rara) y el runbook explica que relanzar es seguro. Validación: YAML con `yaml` (16 pasos; `id`/outputs de `copia_hoy`, `if` de subida y fecha), sintaxis bash con `bash -n`, lógica del paso probada con un `aws` simulado (existe/no existe), `npm test` 238/238 y `npx astro check` 0. Runbooks `copias.md` (idempotencia diaria, Bucket Lock 89 d / lifecycle 90 d, diagnóstico de `ObjectLockedByBucketPolicy`, no borrar antes de 90 días) y `despliegue.md` (reglas del bucket) actualizados.
- **Ensayo de restauración local (2026-12-22):** copia `2026-12-22.sql.age` de staging descargada de R2, descifrada con `age` 1.4.0 (29 341 bytes, 5 `CREATE TABLE`, 31 `COPY`) y restaurada en la base temporal Docker `diario-restauracion-t10` (imagen `public.ecr.aws/supabase/postgres:17.12.0.009`, puerto 54400 → 5432). La imagen trae un esquema `auth` antiguo; sin prepararlo fallan 25 `COPY` de `auth.*` (`email_confirmed_at`, `identities`, etc.) y `auth.users` queda a 0. Preparando `auth` con las migraciones de GoTrue v2.199.0 (`auth migrate`, 78 migraciones) y restaurando como `supabase_admin`: **0 errores y 0 avisos**. Verificado: `auth.users` 2, `public.usuarios` 2, `sesiones_estudio` 13 (Ana 12, Bruno 1; fechas 2026-11-16 a 2026-12-20, 12 días distintos, sin nulos ni minutos ≤ 0), `objetivos` 1 (300 min de Ana), `auth.identities` 2, `limites` 0, `recuperaciones` 0; 7 políticas RLS en `public` (4/2/1) y `relrowsecurity` activo en las 5 tablas; `consumir_limite` y `limpiar_sesiones_inactivas` presentes; FK `usuarios_id_fkey` → `auth.users` validada; aislamiento en transacción revertida (Ana 12/1/1, Bruno 1/1/0); trigger `sincronizar_usuario` recreado. Limpieza: contenedor eliminado y `.sql`/`.age` borrados de Temp; `public.schema_migrations` (andamiaje de GoTrue local) borrado para dejar las 5 tablas del volcado. Limitación: la copia es de staging con seed ficticio; el ensayo con copia de producción queda pendiente tras crear `prod`. Comandos y registro en `docs/runbooks/restauracion.md`.
- **Pendiente:** ensayo de restauración con una copia de producción tras crear `prod`; comprobar los monitores de UptimeRobot (Heartbeat 26 h y HTTP cada 5 min) y `monitor.yml`; producción y cierre de T10. *(Resuelto el 2026-12-25 salvo el ensayo con copia de producción, programado para el 2027-03-22: `prod` creado, `monitor.yml` en verde, monitores creados y producción desplegada; ver «Hecho (2026-12-25)».)*

**Supabase producción (2026-12-22)**

- **Proyecto:** `diario-de-estudio-prod` (`ohjchpjgjwphcqvfuyhc`, Fráncfort/`eu-central-1`, plan Free) enlazado con `npx supabase link --project-ref ohjchpjgjwphcqvfuyhc`; `supabase/.temp/project-ref` apunta a prod. `projects list`: prod y staging `ACTIVE_HEALTHY`.
- **Migraciones:** `npx supabase db push --remote --yes` aplicó `0001_esquema.sql`, `0002_rls.sql`, `0003_limites.sql`, `0004_sesiones.sql` y `0005_permisos_service_role.sql` (sin `seed.sql`: producción sin usuarios ficticios).
- **Comprobado por SQL remoto** (`db query --remote --yes`): 5 tablas en `public` (`usuarios`, `sesiones_estudio`, `objetivos`, `limites`, `recuperaciones`) con `relrowsecurity = true`; 7 políticas RLS (4 de `objetivos`, 2 de `sesiones_estudio`, 1 de `usuarios`, todas `authenticated`); triggers `sincronizar_usuario` (`auth.users` INSERT/UPDATE), `preparar_sesion` y `preparar_objetivo` (BEFORE INSERT/UPDATE); `consumir_limite` y `limpiar_sesiones_inactivas` `security definer` con `EXECUTE` solo para `service_role` (`anon` y `authenticated` false; llamadas reales en transacción rechazadas con `42501 permission denied for function`); `service_role` con `select/insert/update/delete` en las 5 tablas (`0005`), `anon` sin `select` en ninguna y `authenticated` sin `select` en `limites` ni `recuperaciones`; trabajo `pg_cron` `limpiar-sesiones` (`17 3 * * *`, `select public.limpiar_sesiones_inactivas()`) activo; tablas vacías: 0 usuarios, 0 sesiones, 0 objetivos, 0 `limites`, 0 `recuperaciones`, 0 `auth.users`. Migraciones `0001`–`0005` en `supabase_migrations.schema_migrations`.
- **Config remota:** `config diff --remote` inicial con 17 diferencias y 0 `remote_only` (sin SMTP en prod). Push desde config temporal fuera del repo (`--remote=ohjchpjgjwphcqvfuyhc --workdir <temp>`, sin tocar `supabase/config.jsonc`) **sin plantillas** para API/Auth: `api.max_rows = 100000`; `auth.site_url = https://estudiaza.win`, `additional_redirect_urls = ["https://estudiaza.win/**"]`, `otp_expiry = 86400`, `otp_length = 6`, `max_frequency = "1s"` (13 propiedades: API, Auth y `storage.vector`; MFA TOTP desactivado como en staging; `db.pooler.*` no soportadas por la Management API y se cambian en el panel). El push **con plantillas** en español (`supabase/templates/`) falla con 400 `entitlement_required` (`Email template modification is not available for free tier projects using the default email provider. Please upgrade your plan or configure a custom SMTP provider`): en prod no hay SMTP configurado. `config diff` final con config de prod: 0 diferencias en API/Auth salvo las plantillas (asuntos y contenido en inglés por defecto) y las 2 de pooler; `remote_only` 0. Pendiente para el usuario: configurar SMTP de Resend en prod (`no-reply@auth.estudiaza.win`, `smtp.resend.com:465`) y repetir el push con plantillas (workdir temporal). Workdir temporal borrado.

**Plantillas en español en prod y verificación del dominio (2026-12-22)**

- **SMTP de Resend configurado en prod** por el usuario (`no-reply@auth.estudiaza.win`, `smtp.resend.com:465`, usuario `resend`, remitente «Diario de Estudio»): `config diff --remote` lo muestra como 6 propiedades `remote_only`; las plantillas seguían en inglés y la push con plantillas ya no da `entitlement_required`.
- **Plantillas en español aplicadas en prod** con `npx supabase config push --remote=ohjchpjgjwphcqvfuyhc --workdir <temp> --yes` desde un config temporal fuera del repo (copia del local con `site_url=https://estudiaza.win`, `additional_redirect_urls=["https://estudiaza.win/**"]`, pooler y `storage.vector.enabled=false` como en prod y las plantillas `supabase/templates/`): Auth actualizó 4 propiedades (`confirmation` y `recovery`, asunto y contenido). Diff con el config temporal: solo los 6 `remote_only` de SMTP (credencial no comparada); `config diff --remote` base ya no muestra diferencias de plantillas y conserva `site_url`, redirecciones y el resto de ajustes. Workdir temporal borrado.
- **DNS de `estudiaza.win`: no resuelve.** Consulta DoH a 1.1.1.1: apex `estudiaza.win` sin A/AAAA/CNAME/TXT/MX (NODATA; solo NS `leo`/`zita`), `www.estudiaza.win` NXDOMAIN, `auth.estudiaza.win` sin A/AAAA/CNAME (solo TXT DKIM `resend._domainkey.auth.estudiaza.win`), `_dmarc.estudiaza.win` NXDOMAIN; `staging.estudiaza.win` sí resuelve (172.67.150.20 / 104.21.29.248). `curl -sS -i https://estudiaza.win/api/salud` → `curl: (6) Could not resolve host: estudiaza.win`. No se pudo verificar `estudiaza.win` (rutas, cabeceras, HTTPS forzado, CSRF): no se tocó Cloudflare. Falta añadir el Custom Domain `estudiaza.win` al Worker de producción (o el registro DNS que lo enlace).
- **Worker prod en workers.dev (diagnóstico, sin tocar Cloudflare):** `https://diario-de-estudio.cirohz01.workers.dev` ya responde (secretos `SUPABASE_*` puestos). `/api/salud` → **200** `{"ok":true}` con HSTS `max-age=15552000; includeSubDomains`, CSP `frame-ancestors 'none'`, `x-content-type-options: nosniff`, `referrer-policy: strict-origin-when-cross-origin`, `permissions-policy: camera=(), microphone=(), geolocation=()`, `cache-control: private, no-store` y dos `x-request-id` distintos en dos peticiones; `/` → 302 `/entrar?sesion=caducada&volver=%2F`; `/entrar` → 200 con CSP de hashes; `/privacidad` → 200; `/no-existe` sin sesión → 302 a `/entrar?sesion=caducada&volver=%2Fno-existe`; `GET /api/diario` sin cookie → 401 `{"ok":false,"mensaje":"Necesitas iniciar sesión."}`.
- **CSRF y `APP_URL` en prod:** `POST /api/auth/login` con credenciales inventadas y `Origin: https://diario-de-estudio.cirohz01.workers.dev` → **401** genérico `{"ok":false,"mensaje":"El email o la contraseña no son correctos."}`; `Origin: https://evil.example` → **403** «Origen no permitido.»; **pero `Origin: https://estudiaza.win` → 403 «Origen no permitido.»** (debería aceptarse con `APP_URL=https://estudiaza.win`, que es lo declarado en `wrangler.jsonc`). Revisar la variable `APP_URL` del Worker `diario-de-estudio` en Cloudflare (no se tocó). `POST /api/auth/recuperar` con `{"email":"nadie@ejemplo.test"}` y `Origin` del Worker → **200** genérico «Si el email está registrado, te hemos enviado un enlace para elegir una contraseña nueva.» (con `Origin: https://estudiaza.win` da 403 por lo anterior).
- **Tablas de prod:** tras las pruebas siguen vacías (0 `auth.users`, 0 `usuarios`, 0 `sesiones_estudio`, 0 `objetivos`, 0 `limites`, 0 `recuperaciones`); contadores `login%`/`recuperar%` de `public.limites` y la fila de `public.recuperaciones` creadas por la prueba, borrados. `npm test` 238/238 y `npx astro check` 0 errores.

- **Clave `prod/` para las copias de producción (2026-12-22):** en R2 ya existía `2026-12-22.sql.age` en la raíz, subida cuando los secrets apuntaban a **staging** (protegida por Bucket Lock 89 d): con la clave antigua, la copia de producción de hoy habría visto un objeto existente y no se habría subido nada, y no se distinguía staging de prod. Decisión: las copias de **producción** van a `prod/AAAA-MM-DD.sql.age`; el objeto de staging en la raíz (`2026-12-22.sql.age`) es histórico y se queda hasta que lo borre el ciclo de vida de 90 días (no tocarlo antes por Bucket Lock). `backup.yml`: «Comprobar si la copia de hoy ya existe» consulta `head-object --key "prod/$FECHA.sql.age"` y registra «La copia de hoy de producción ya existe en R2 (prod/AAAA-MM-DD.sql.age, protegida por Bucket Lock); no se sobrescribe.» o «No hay copia de hoy de producción en R2 (prod/…); se subirá.»; «Subir a R2» sube a `"s3://$R2_BUCKET/prod/$FECHA.sql.age"` con la misma fecha; se mantienen `if` de subida (`existe != 'true'`), ping `if: success()`, borrado `if: always()` y aviso `if: failure()`. Validación: `yaml` 16 pasos con la clave `prod/$FECHA.sql.age` en comprobación y subida, `bash -n` de ambos pasos, `npm test` 238/238 y `npx astro check` 0. Runbooks `copias.md` (clave en R2, líneas de log, idempotencia diaria por clave, nota del objeto de staging en la raíz, descarga con `prod/`, diagnóstico `ObjectLockedByBucketPolicy`) y `restauracion.md` (descarga `s3://<bucket>/prod/AAAA-MM-DD.sql.age` y nota del objeto histórico de staging) actualizados.

- Pendiente *(resuelto el 2026-12-25 salvo lo indicado; ver «Hecho (2026-12-25)»)*:
  - **Copia y monitor de producción:** cambiar en GitHub Secrets `SUPABASE_DB_URL` (Session pooler de prod) y `SALUD_URL` (`https://estudiaza.win/api/salud`), y lanzar `backup.yml`/`monitor.yml` con `workflow_dispatch`. *(Hecho el 2026-12-22: secrets a prod, copia `prod/2026-12-22.sql.age` subida y ambos workflows en verde.)*
  - **Monitor HTTP de UptimeRobot** apuntando a `https://estudiaza.win/api/salud` cada 5 min (el Heartbeat de 26 h sigue igual). *(Creado por el usuario; prueba de notificación confirmada el 2026-12-26: correo recibido tras *Send Test Notification* en Heartbeat y HTTP.)*
  - Ensayo de restauración con una copia de producción (la de staging ya se ensayó en local el 2026-12-22; la restauración real irá a un proyecto staging vacío). *(Programado para el 2027-03-22; sigue pendiente aceptado.)*
  - E2E contra staging con `BASE_URL` (hecho el 2026-12-22: humo de solo lectura), export manual mensual (procedimiento y recordatorio), revisión de coste (0 €/mes además del dominio) y sustituir el correo provisional de `src/lib/contacto.ts`. *(Todo hecho: primer export 2027-01-01 y revisión de coste 2027-03-22 anotados; contacto real `privacidad@estudiaza.win`.)*
  - Validación del ADR §10 / spec §8 en `https://estudiaza.win` con dos usuarios reales (no se crean cuentas en esta verificación). *(Resuelto el 2026-12-26: el usuario creó 2 cuentas reales en producción y comprobó login real y aislamiento entre ambas; ver «Producción en uso y cierre documental (2026-12-26)».)*

**Producción live en `https://estudiaza.win` (2026-12-22)**

- **DNS (DoH 1.1.1.1):** `estudiaza.win` A `104.21.29.248` y `172.67.150.20`, AAAA `2606:4700:3036::6815:1df8` y `2606:4700:3037::ac43:9614`; `www.estudiaza.win` A/AAAA NXDOMAIN (informativo). El usuario añadió el Custom Domain y corrigió `APP_URL` del Worker `diario-de-estudio`; redeploy aplicado.
- **`/api/salud` → 200 `{"ok":true}`** en dos peticiones con `X-Request-Id` distintos (`e3410b04-…`, `a6da6477-…`); cabeceras: `Strict-Transport-Security: max-age=15552000; includeSubDomains`, `content-security-policy: frame-ancestors 'none'`, `x-content-type-options: nosniff`, `x-frame-options: DENY`, `referrer-policy: strict-origin-when-cross-origin`, `permissions-policy: camera=(), microphone=(), geolocation=()`, `cache-control: private, no-store`, `cross-origin-opener-policy: same-origin`.
- **Rutas (HTTPS):** `/` → 302 `/entrar?sesion=caducada&volver=%2F`; `/entrar`, `/privacidad`, `/crear-cuenta`, `/recuperar` → 200 con CSP de hashes (`script-src 'self' 'sha256-…'`, `frame-ancestors 'none'`), HSTS, `Cache-Control: private, no-store`, `X-Request-Id`; `/no-existe` sin sesión → 302 `/entrar?sesion=caducada&volver=%2Fno-existe`. **HTTP en claro:** `http://estudiaza.win/`, `/api/salud` y `/api/diario` → 301 a `https://estudiaza.win/…` (no 200).
- **CSRF/`APP_URL`:** `POST /api/auth/login` con `Origin: https://estudiaza.win` y `nadie@ejemplo.test`/`no-existe-1` → **401** `{"ok":false,"mensaje":"El email o la contraseña no son correctos."}`; con `Origin: https://evil.example` → **403** «Origen no permitido.»; `GET /api/diario` sin cookie → **401** «Necesitas iniciar sesión.»; `POST /api/auth/recuperar` con `{"email":"nadie@ejemplo.test"}` y `Origin: https://estudiaza.win` → **200** genérico; con origen ajeno → 403.
- **Limpieza en Supabase prod (`ohjchpjgjwphcqvfuyhc`):** borrados los contadores `login%` (incluida `login-ip:…`), `recuperar%` y la fila de `public.recuperaciones` de `nadie@ejemplo.test`; quedan 0 `auth.users`, 0 `usuarios`, 0 `sesiones_estudio`, 0 `objetivos`, 0 `recuperaciones` y 0 `limites`.
- **Tests:** `npm test` 238/238 y `npx astro check` 0 errores, 0 avisos, 0 pistas.

**E2E local y humo remoto en staging (2026-12-22)**

- **Modo remoto en Playwright:** `playwright.config.js` expone `esRemoto = Boolean(process.env.BASE_URL)`: con `BASE_URL` definido no arranca `webServer` y deja `globalSetup`/`globalTeardown` sin cargar (no tocan la base local). En `tests/e2e/ayuda.js`, `ES_REMOTO` hace que `entrar()` no llame a `limpiarLimitesLogin()`. Los 5 specs locales (escritura, Mailpit) se saltan con `test.skip(ES_REMOTO, ...)`; `remoto.spec.js` solo corre con `E2E_REMOTO=1`.
- **`tests/e2e/remoto.spec.js` (solo lectura):** un único test con dos contextos (Ana y Bruno) y **2 logins** (≤ 3, límite de staging 5/15 min por email e IP; no se limpian `public.limites` de staging). Comprueba: Ana en `/` con `#contenido-diario`, sesiones visibles (> 0; la semilla da 12), sin el tema de Bruno, objetivo con `#objetivo-porcentaje` (`\d+ %`), `#objetivo-detalle` «de 300 min» y `[role="progressbar"]` visible con `aria-valuemin/max/now` válidos; `/api/diario` coherente (mismo número de sesiones, sin tema de Bruno, objetivo no nulo); mapa visible y accesible por teclado (foco en la penúltima celda y `ArrowRight` activa `hoyLocal()` con `#mapa-franja` no vacío); axe en `/` sin violaciones `serious`/`critical`; responsive a 375 y 320 px sin desbordes horizontales y con scroll interno del mapa; cierre de sesión. Bruno: 1 sesión («Fundamentos de redes»), ningún tema de Ana, `#dias-mes` «1 día» (semilla del 17-dic: su sesión es del 16-dic), «Sin objetivo» y barra oculta, `/api/diario` con 1 sesión y `objetivo: null`, responsive a 375/320 y cierre de sesión. No crea sesiones, cuentas ni objetivos; no usa Mailpit. Los flujos de correo (alta/verificación/recuperación) siguen automatizados solo en local con Mailpit y se probaron a mano en staging con buzón real.
- **Ejecución en staging:** `BASE_URL=https://staging.estudiaza.win E2E_REMOTO=1 npx playwright test tests/e2e/remoto.spec.js` → **1 passed** (~52 s; 2 logins, sin 429). Datos del seed vistos hoy: 12 sesiones de Ana (coincide con la copia del 2026-12-22), 1 de Bruno; fechas relativas al 17-dic, sin futuras ya. No se modificó staging (solo logins y lecturas; los 2 contadores de login se quedan como los gestiona el límite de 5/15 min).
- **Suite local:** `npm run test:e2e` → **8 passed + 1 skipped** (`remoto.spec.js` se salta sin `E2E_REMOTO`), 2.9 min; servidor de `astro dev` parado, puerto 4321 libre. `npm test` 238/238 y `npx astro check` 0 errores, 0 avisos, 0 pistas.
- **Documentación:** `tests/README.md` (modo remoto y comando del humo; correo solo en local con Mailpit) y `docs/runbooks/despliegue.md` (sección «E2E local y remoto» y lista de comprobación).

**Cierre de flecos T10 (2026-12-22)**

- **Estado:** T10 **en curso**, no marcada como hecha hasta la validación final RF por RF. *(Cerrado: T10 hecha el 2026-12-25; ver «Hecho (2026-12-25)».)* Producción live en `https://estudiaza.win` (Worker `diario-de-estudio`, Supabase `prod` `ohjchpjgjwphcqvfuyhc`, migraciones `0001`–`0005`, SMTP Resend y plantillas en español, DNS A/AAAA, HTTPS forzado, CSP con hashes, CSRF y `APP_URL`); staging live en `https://staging.estudiaza.win` con seed ficticio. Copia diaria de producción en R2 en verde (`prod/AAAA-MM-DD.sql.age`) y monitor diario `monitor.yml` en verde; Heartbeat de UptimeRobot con ping.
- **E2E:** `npm run test:e2e` local → 8 passed + 1 skipped (modo remoto); humo remoto de staging (`BASE_URL=https://staging.estudiaza.win E2E_REMOTO=1`, 2 logins de solo lectura) → 1 passed.
- **Contacto real:** `CORREO_CONTACTO` en `src/lib/contacto.ts` pasa a `privacidad@estudiaza.win` (sin TODO ni el correo provisional anterior); `/privacidad` actualizada (última actualización 22-dic-2026, Cloudflare incluye copias cifradas); test unitario nuevo `tests/unit/contacto.test.js`; `docs/runbooks/despliegue.md` y `README.md` al día.
- **Export manual y recordatorio:** `docs/runbooks/copias.md` documenta la copia completa mensual, el export de datos de un usuario (`public.usuarios`, `sesiones_estudio`, `objetivos`; sin contraseñas, tokens, `auth`, `limites` ni `recuperaciones`) con SQL reproducible, entrega segura (adjunto verificado o `age -p`), borrado tras entregar y registro sin datos personales; `derechos.md` §5 enlaza el procedimiento. Recordatorio elegido: calendario de la persona responsable el día 1 de cada mes; próximo y primer export **2027-01-01**; a 2026-12-22 no consta ningún export mensual.
- **Coste:** revisión 2026-12-22 en `docs/runbooks/despliegue.md` («Revisión de coste»): Supabase Free x2, Cloudflare Workers Free, R2 Free, Resend Free, UptimeRobot Free y GitHub Actions Free; único gasto el dominio `estudiaza.win` (importe no consta); 0 €/mes; próxima revisión trimestral y siguiente ensayo de restauración con copia de producción el **2027-03-22**.
- **Verificación:** `npm test` 240/240, `npm run test:api` 58/58 (Supabase local), `npm run test:e2e` 8 passed + 1 skipped y `npx astro check` 0 errores/avisos/pistas; sin restos del correo provisional en el código.
- **Contacto verificado en producción y staging (2026-12-22):** tras desplegar `9d14902` en `main` y `staging`, `https://estudiaza.win/privacidad` y `https://staging.estudiaza.win/privacidad` devuelven 200 con `privacidad@estudiaza.win`, sin `diariodeestudio.test`, y «Última actualización: 22 de diciembre de 2026»; `/api/salud` 200 `{"ok":true}`, `/entrar` 200 y `/` 302 en ambos.
- **Pendientes:** confirmar que el reenvío de `privacidad@estudiaza.win` funciona (persona responsable), monitor HTTP de UptimeRobot de producción a `https://estudiaza.win/api/salud`, ensayo de restauración con copia de producción, validación final RF por RF del reviewer y cierre de T10. *(Resuelto el 2026-12-25: reenvío de Cloudflare Email Routing confirmado por el usuario; monitor HTTP de producción creado; validación final y cierre hechos; el ensayo con copia de producción queda en 2027-03-22.)*

**Correcciones de la validación final — auditoría npm y Firefox (2026-12-25)**

- **Auditoría npm a 0 con overrides (aprobado):** `npm audit --omit=dev --audit-level=high` fallaba con 6 vulnerabilidades (4 moderadas, 2 altas) por la cadena `astro@7.5.0 → svgo@4.1.0 → css-select@6.0.0 → domutils@3.2.2` y `css-what@7.0.0`, sin Astro 7.x ni `svgo` parcheados. Se aplicó la opción B1 en `package.json` (`overrides`: `svgo → css-select@7.0.0` y `css-what@8.1.0`), que arrastra `domutils@4.1.2` y 6 transitivas más (`boolbase@2.0.0`, `dom-serializer@3.2.0`, `domelementtype@3.0.0`, `domhandler@6.0.1`, `entities@9.0.0`, `nth-check@3.0.1`); solo cambian `package.json` y `package-lock.json`. Validado: `npm ls` coherente sin `invalid`, `npm audit --omit=dev --audit-level=high` y `npm audit` → **0**, humo de `svgo.optimize()` con SVG mínimo correcto, `npm test` 240/240, `astro check` 0, `npm run build` OK y E2E local en verde. Riesgo práctico bajo (la app no procesa SVG de terceros ni usa `astro:assets`). Nota en `docs/seguridad/revision-t9.md` («Actualización 2026-12-25»). Commit `8ec9593` en `main` y `staging`.
- **Cobertura Firefox en E2E (RNF-11, aprobado):** `npx playwright install firefox` (Firefox 162.0 / build 1586). `playwright.config.js` define dos proyectos en local, con `workers: 1`, `webServer` compartido y el resto de opciones: `chromium` (todos los tests) y `firefox` (`testMatch`: `accesibilidad.spec.js` y `responsive.spec.js`, `devices["Desktop Firefox"]`); en remoto (`BASE_URL`) solo `chromium`. No hizo falta tocar `src/` ni adaptar los tests. Resultado local: **11 passed + 1 skipped** (~4,2 min): Chromium 8 + `remoto.spec.js` saltado, Firefox 3 (accesibilidad 2, responsive 1); antes 8 + 1. Edge comparte motor con Chromium; Safari/WebKit e iOS no cubiertos (pendiente/prueba manual). Documentado en `tests/README.md` y `docs/runbooks/despliegue.md`.
- **Verificación final:** `npm test` 240/240, `npm run test:api` 58/58 (Supabase local), `npm run test:e2e` 11 passed + 1 skipped, `npx astro check` 0 errores/avisos/pistas y `npm audit --omit=dev --audit-level=high` 0 (exit 0). T10 sigue **en curso** hasta la validación final RF por RF y el cierre; pendientes sin cambios (reenvío de `privacidad@estudiaza.win`, monitor HTTP de producción, ensayo con copia de producción, validación del reviewer y cierre). *(Cerrado el 2026-12-25: ver «Hecho (2026-12-25)».)*

**Hecho (2026-12-25)**

- **Hitos principales:**
  - Workers `diario-de-estudio` (rama `main`, `https://estudiaza.win`) y `diario-de-estudio-staging` (rama `staging`, `https://staging.estudiaza.win`) con Workers Builds, secretos Supabase por Worker y `APP_URL` en `wrangler.jsonc`; dominio `estudiaza.win` en Cloudflare con HTTPS forzado.
  - Supabase `staging` `ejnvrfwhtewkfijveiap` (seed ficticio Ana/Bruno) y `prod` `ohjchpjgjwphcqvfuyhc` (tablas vacías el 2026-12-25; en uso con 2 cuentas reales desde el 2026-12-26) en Fráncfort, migraciones `0001`–`0005`, RLS/permisos y `pg_cron` verificados, config remota `max_rows=100000`, `site_url`/redirecciones, `otp_expiry=86400`, `otp_length=6`, `max_frequency=1s`, SMTP de Resend (`no-reply@auth.estudiaza.win`) y plantillas en español.
  - R2 `diario-de-estudio-copias` (EU, Bucket Lock 89 días, lifecycle 90 días) con `prod/2026-12-22.sql.age`; `backup.yml` (age 1.4.0 con `sha256`, `supabase/setup-cli@v3`, idempotente por día) y `monitor.yml` en verde; `SUPABASE_DB_URL`/`SALUD_URL` de GitHub Secrets apuntando a prod.
  - Resend: SPF (`send.auth.estudiaza.win` → `send.forge.rmta.net`) y DKIM (`resend._domainkey.auth.estudiaza.win`) publicados, comprobados por DoH el 2026-12-25; DMARC `_dmarc.estudiaza.win` no existía aún en DNS (publicado el 2026-12-26: TXT `v=DMARC1; p=none; rua=mailto:privacidad@estudiaza.win`).
  - UptimeRobot: Heartbeat de 26 h y monitor HTTP de `https://estudiaza.win/api/salud` cada 5 min (creados por el usuario; fecha no consta; notificaciones probadas el 2026-12-26 con *Send Test Notification* y correo recibido).
  - Contacto real `privacidad@estudiaza.win` (código y `/privacidad`, reenvío confirmado); ensayo de restauración local en Docker con copia de staging (2026-12-22); export mensual/recordatorio (primer export 2027-01-01); revisión de coste 2026-12-22 (0 €/mes + dominio).
- **Verificación:** `npm test` 240/240, `npm run test:api` 58/58 (Supabase local), `npm run test:e2e` 11 passed + 1 skipped (Chromium + Firefox), humo remoto en staging 1 passed, `npx astro check` 0, `npm audit` 0 (overrides `svgo` → `css-select@7.0.0`, `css-what@8.1.0`); HTTP prod/staging (HTTPS 301, CSP con hashes, HSTS, CSRF, `/api/salud` 200); copia `prod/2026-12-22.sql.age`; ensayo local con 0 errores tras preparar `auth`.
- **Decisiones:** Cloudflare Workers con Workers Builds en lugar de Pages (enmienda ADR 001); overrides de npm bajo `svgo` para `npm audit` a 0 (revisar al actualizar Astro); Firefox en E2E solo para accesibilidad y responsive (Edge = Chromium; Safari/WebKit no cubierto); contacto real `privacidad@estudiaza.win`; ruta `prod/` para las copias y objeto de staging en la raíz histórico; export/recordatorio mensual en calendario y revisión de coste trimestral.
- **Pendientes aceptados:**
  - Ensayo de restauración con copia de producción (y en proyecto Supabase alojado, propuesto): **2027-03-22**.
  - Primer export manual mensual: **2027-01-01**.
  - Próxima revisión de coste: **2027-03-22**.
  - Prueba de correo en Outlook y cobertura Safari/WebKit/iOS.
  - DPA de proveedores: pendiente de archivar/aceptar por el responsable.
  - *(Resueltos el 2026-12-26: cuentas reales en producción / «producción en uso», prueba de alertas de UptimeRobot y DMARC; ver «Producción en uso y cierre documental (2026-12-26)».)*

**Diagnóstico del alta real en producción (2026-12-25)**

- **Síntoma:** `POST /api/auth/registro` en `https://estudiaza.win` con datos válidos responde **400** `{"ok":false,"mensaje":"No se ha podido completar la operación. Inténtalo de nuevo."}` (código de GoTrue `unexpected_failure` mapeado por `mensajeDeAuth`); tras 3 intentos, el 4.º es **429** «Demasiadas altas desde esta conexión. Inténtalo más tarde.» (límite `alta:<ip>` 3/h, que se consume aunque el alta falle). No queda ningún usuario en `auth.users` ni `public.usuarios`: GoTrue revierte el usuario si no puede enviar el correo.
- **Causa:** llamada directa a `POST https://ohjchpjgjwphcqvfuyhc.supabase.co/auth/v1/signup?redirect_to=…/api/auth/verificar` → **500** `{"code":500,"error_code":"unexpected_failure","msg":"Error sending confirmation email"}`. En `npx supabase logs --remote --service auth` (03:43–04:02 UTC, intentos del usuario y de la prueba): `error: 535 "Authentication credentials invalid"` en `user_confirmation_requested`. El host `smtp.resend.com:465`, el usuario `resend` y el remitente `no-reply@auth.estudiaza.win` son correctos; la **contraseña SMTP** configurada en Supabase prod (API key de Resend) no es válida. Config de Auth (plantillas en español, `site_url`, `additional_redirect_urls`, `APP_URL`) y código de la app correctos; staging no afectado.
- **Corrección pendiente (configuración, no aplicada):** en Supabase prod → Authentication → SMTP Settings, sustituir la contraseña por una API key válida de Resend (sin espacios/saltos de línea, con permiso de envío) y reintentar un alta real; si sigue, revisar que `auth.estudiaza.win` siga verificado en Resend.
- **Limpieza:** contadores de prueba borrados (fila `alta:<IPv4>` eliminada; `alta:<IPv6>` reducida en 1 para conservar solo los intentos del usuario, contador 4 en ventana 03:43:27–04:43:27 UTC, así que conviene reintentar después de 04:43:27 UTC). Recuentos finales en prod: 0 `auth.users`, 0 `identities`, 0 `usuarios`, 0 `sesiones_estudio`, 0 `objetivos`, 0 `recuperaciones`, 1 fila en `limites`. Sin cambios de código.

**SMTP de producción corregido y alta verificada (2026-12-26)**

- **Corrección:** el usuario sustituyó la contraseña SMTP de Supabase prod (Authentication → SMTP Settings) por una API key nueva de Resend, con el mismo host/puerto/usuario/remitente.
- **Limpieza previa:** en `public.limites` de prod se borró la única fila `alta%` (la del contador 4 de la ventana anterior; 1 fila). `limites` quedó vacía antes de la prueba.
- **Prueba de alta:** `POST /api/auth/registro` en `https://estudiaza.win` con `Origin: https://estudiaza.win` y un correo de prueba `@ejemplo.test` (contraseña válida, edad y privacidad aceptadas) → **200** `{"ok":true,"mensaje":"Si el email es válido, te hemos enviado un correo para confirmar la cuenta."}`.
- **Estado intermedio:** 1 `auth.users` con `email_confirmed_at` nulo, 1 `public.usuarios` (trigger `sincronizar_usuario` OK), 0 `recuperaciones`.
- **Logs de Auth (sin correos):** `user_confirmation_requested` con `status: 200` a las 04:46:42 UTC y sin `error`; los únicos `535 "Authentication credentials invalid"` de los logs son de los intentos previos (03:58–04:02 UTC). El correo de confirmación se envió sin error.
- **Limpieza posterior:** borrado el usuario de prueba de `auth.users` (1; la FK en cascada borró su fila en `public.usuarios`) y los contadores `alta%`/`reenvio%`/`login%` (1 fila). Recuentos finales tras la prueba: 0 `auth.users`, 0 `auth.identities`, 0 `usuarios`, 0 `sesiones_estudio`, 0 `objetivos`, 0 `recuperaciones`, 0 `limites`. Producción quedó vacía y el usuario ya podía reintentar el alta real. *(Después creó 2 cuentas reales; ver el bloque siguiente.)*

**Producción en uso y cierre documental (2026-12-26)**

- **DMARC publicado:** `_dmarc.estudiaza.win` TXT `v=DMARC1; p=none; rua=mailto:privacidad@estudiaza.win`, verificado por DoH; SPF y DKIM siguen correctos.
- **Alertas probadas:** el usuario probó las notificaciones de UptimeRobot (Heartbeat y monitor HTTP de producción) con *Send Test Notification*; correo recibido.
- **Cuentas reales en producción:** 2 usuarios reales en `auth.users`/`public.usuarios`, con 1 sesión y 1 objetivo creados por el usuario; login real y aislamiento entre ambas cuentas comprobados por el usuario. Quedan 3 filas técnicas en `public.limites`. Sin datos personales en la documentación.
- **Estado:** staging conserva el seed ficticio (2 usuarios, 13 sesiones, 1 objetivo de 300 min); `npm test` 240/240, `npm run test:api` 58/58, E2E local 11 passed + 1 skipped (Chromium + Firefox), humo remoto staging 1 passed, `astro check` 0 y `npm audit` 0. Sin cambios de código en este cierre documental.
- **Pendientes aceptados que siguen:** ensayo de restauración con copia de producción y en proyecto alojado (2027-03-22), primer export mensual (2027-01-01), revisión de coste (2027-03-22), DPA de proveedores, prueba de correo en Outlook y cobertura Safari/WebKit/iOS.

---

## Riesgos de la ejecución

| Riesgo | Cuándo se ve | Qué se hace |
|---|---|---|
| El plan Free no permite `pg_cron`. | T3 | Limpieza por endpoint protegido + cron de GitHub Actions. |
| Cloudflare Workers no admite el tamaño del bundle. | T1/T6 | Dividir islas y mover lógica al cliente. |
| RLS y triggers chocan en el alta. | T2/T3 | Probar el trigger de `auth.users` con alta real en local. |
| Límites bloquean pruebas E2E. | T9 | Claves de prueba y ventanas ampliadas solo en staging. |
| La restauración no es trivial. | T8 | Ensayo completo, no solo comprobar que el archivo existe. |
| El coste se dispara. | T10 | Parar y revisar el ADR antes de activar nada de pago. |

## Dudas abiertas

*(Todas resueltas al cerrar T10 el 2026-12-25.)*

- Dominio exacto y región (Frankfurt o París): antes de T1/T10. → `estudiaza.win`; Fráncfort (`eu-central-1`).
- `pg_cron` frente a cron externo: T3. → `pg_cron` (`limpiar-sesiones`, 03:17 UTC).
- Dead-man's switch: T8. → Heartbeat de UptimeRobot (26 h) + monitor HTTP cada 5 min; no healthchecks.io.
- Aprobación para instalar dependencias y crear cuentas: T1 y T10. → aprobadas en su momento (cuentas: Cloudflare, Supabase, Resend, R2, UptimeRobot).
