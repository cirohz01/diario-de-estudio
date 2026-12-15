# MEMORY.md — Diario de Estudio

## Estado
- Legado (referencia): app estática en `legacy/` con formulario, rachas, semana, mes, mapa de 52 semanas y objetivo. Datos en localStorage (`diarioDeEstudio.sesiones`, `diarioDeEstudio.objetivoSemanal`).
- MVP multiusuario (spec/plan/tasks 001 aprobados): T1–T9 hechas; **siguiente: T10 (despliegue y cierre)**. Sin cuentas en proveedores.
- **T1–T3 (2026-12-10):** Astro 7 + Cloudflare + TS 6 + Supabase JS/SSR + CI; migraciones `0001`–`0004`, RLS, límites, seed (2 usuarios, 13 sesiones: Bruno con `current_date - 1` y 55 min, sin fecha fija) y 26 tests API/RLS; auth completa (registro, verificación, login, recuperación, cierre) con cookie HttpOnly deslizante (30 días) y limpieza diaria `pg_cron`.
- **T4 (2026-12-11):** lógica pura portada a `src/lib/fechas.js`, `sesiones.js`, `mapa.js`, `objetivo.js`, `validacion.js` (ESM + JSDoc, `hoy` explícito, sin DOM/red). 119 tests nuevos; `npm test` 218/218; `astro check` 0 errores.
- **T5 (2026-12-12):** API del diario (`/api/diario` GET, `/api/sesiones` POST, `/api/objetivo` PUT/DELETE, `/api/salud` GET) + `src/lib/diario.ts`. `npm run test:api` 36/36, `npm test` 218/218, `astro check` 0 errores, build correcto.
- **T6 (2026-12-12):** interfaz en `src/pages/index.astro` + componentes `src/components/*` + `src/scripts/diario.js` + `src/styles/global.css`; privacidad en `src/pages/privacidad.astro`. Cálculo en cliente (fecha local), estados carga/vacío/error/éxito, offline con aviso persistente y revalidación (sin cola). 218/218, check/build OK y verificación en navegador.
- **T7 (2026-12-12):** migración manual con `scripts/exportar.js` (consola del navegador viejo) y `scripts/importar.js` (`--email`, `--archivo`, `--dry-run`, `--objetivo=conservar|importar`) + `docs/runbooks/migracion.md`. Idempotente por `(usuario_id, origen_id)`; `--dry-run` no escribe. `npm run test:api` 46/46, `npm test` 218/218, `astro check` 0 errores y prueba manual del CLI con limpieza.
- **T8 (2026-12-12):** `scripts/copia.js` (volcado + cifrado `age` + rechazo de rutas del repo), `.github/workflows/backup.yml` y `monitor.yml`, runbooks `copias.md`, `restauracion.md`, `pausa.md` y `despliegue.md`. Ensayo local en `restauracion_t8` con recuentos y RLS correctos; base y archivos borrados. Pendiente T10: repo, R2, secretos, healthchecks y UptimeRobot.
- **T9 parte A (2026-12-12):** Playwright 1.66 + axe 4.14 (dev) y Chromium; `npm run test:e2e` con 5 tests (recorrido, dos usuarios, axe, responsive) en verde dos pasadas. Limpieza por tema `E2E ` y correo `e2e-...@ejemplo.test`; antes de cada pasada se limpian los límites `login%`, `alta%`, `recuperar%`, `reenvio%` y `escritura%`.
- **T9 parte B (2026-12-12):** informe `docs/seguridad/revision-t9.md`. RLS de las 5 tablas y funciones solo `service_role` con 7 tests nuevos; CSP corregida (Astro `security.csp` con hashes + `frame-ancestors` en el middleware; antes los scripts en línea se habrían bloqueado); CSRF/cookies/errores/secretos OK. Límites 429 verificados por HTTP. RNF-3: cálculos 280 ms con 10 000 sesiones; `GET /api/diario` 581 ms a 10 000 (lista de 2 MB) y p95 111 ms con carga normal. Tests: 234 unitarios, 53 API, 5 E2E; check 0 errores. **2026-12-13:** se retiró `maxlength="200"` del tema (RF-7 solo exige no vacío) y la excepción de RNF-3 (581 ms con 10 000 sesiones) quedó documentada en la spec.
- **Correcciones tras la validación, tanda 2 (2026-12-13):** mapa con scroll inicial a la derecha y día activo/scroll conservados al repintar (función pura `elegirDiaActivo`); barra de objetivo con `role="progressbar"` limitada al 100 % y oculta sin objetivo; `/entrar?sesion=caducada` desde el middleware con aviso en español; errores de campo con `role="alert"` y `#aviso-error` solo para red/servidor; alta con términos y contraseña vaciada tras un error. 237 unitarios, 57 API, 8 E2E (dos pasadas) y check 0 errores.
- **Vuelta extra (2026-12-14):** `destinoInterno` rechaza controles C0/DEL, `//`, `/\` y cambios de origen (`new URL`); E2E de aislamiento sobre día vacío a 60 días en vez de hoy (nivel 3 con 45 min); aviso de caducidad con el texto exacto del Anexo B; `global-teardown` limpia `public.limites`; informe `revision-t9.md` actualizado. 238 unitarios, 57 API, 8 E2E (dos pasadas) y check 0 errores.
- **T10 en curso (2026-12-14):** repo `main` con push hecho a `origin` (`https://github.com/cirohz01/diario-de-estudio.git`, privado; `HEAD` = `origin/main` = `632df49`). Dominio `estudiaza.win` en Cloudflare; Supabase `staging` en Fráncfort (UE), ref `ejnvrfwhtewkfijveiap`, enlazado. Migraciones `0001`–`0004` aplicadas con `npx supabase db push --remote --yes` (CLI 3.6: sin `--remote` apunta a local). Verificado en staging: 5 tablas con RLS, 7 políticas `authenticated`, triggers, `consumir_limite`/`limpiar_sesiones_inactivas` solo `service_role`, `pg_cron` 1.6.4 con trabajo `limpiar-sesiones` activo (primera ejecución 03:17 UTC), RLS real con dos usuarios en transacción revertida. `seed.sql` NO aplicado. `config.jsonc` es solo local: `config diff --remote` da `api.max_rows` 1000 (poner 100000), auth con `site_url` localhost, plantillas en inglés y `otp_expiry` 3600 (local 86400); falta configurar dashboard/auth y decidir seed + clave anon para E2E. Pendiente: DNS, `prod`, Pages, Resend, R2, healthchecks.io, UptimeRobot, restauración y validación.

## Fase 0 — Multiusuario (2026-12-10)
- Docs: `docs/constitution.md` (v2), `docs/product-brief.md`, `specs/001-mvp-multiusuario/spec.md`; legado en `specs/900-heat-map/` y `specs/901-objetivo-semanal/`.
- Decisiones: paridad estricta por usuario; migración manual asistida (script + runbook) y autoimport en v1.1; sin sociales/offline; auth de proveedor; última escritura gana; copia diaria cifrada + export mensual + restauración trimestral; 0 €/mes + dominio. Derechos por correo en ≤ 30 días.
- ADR 001 (Opción A): Supabase (Postgres+Auth+RLS) + Astro en Cloudflare Pages + Resend + copia diaria cifrada en R2. Pausa/copia/sesión del plan Free mitigadas con ping, dump diario y cookie 30 días. Por ESM raíz, el test del legado está en `tests/legacy/heat-map.test.cjs` (`require`), 90/90. App antigua en `legacy/`.
- Fechas: reglas locales de AGENTS; el servidor no infiere «hoy».

## Decisiones
- El subrayado de la racha solo se muestra con racha mayor que 0; `renderizar()` alterna `racha-cifra--vacia`.
- Sin tarjetas repetidas, mayúsculas ni degradados: el único gesto llamativo es el rotulador. Estilos en `styles.css` con variables en `:root`; sin fuentes ni imágenes externas (funciona sin conexión).
- La mejor racha se calcula con `calcularMejorRacha()` en cada render y no se guarda; incluye la racha en curso e ignora fechas futuras.
- Los minutos de la semana usan `calcularMinutosSemana(sesiones, today)`: lunes a domingo local, desde el lunes hasta `today`, sumando sesiones válidas; `id` duplicados suman todos.
- Objetivo semanal: entero 1–10 080, recurrente, sin historial. `parseObjetivo()` valida y `calcularPorcentaje()` redondea a 6 decimales antes de truncar (87/300 → 29 %, no 28) con tope 100; `objetivoCumplido()` compara con tolerancia 1e-9 y `aria-valuenow` se redondea a 2 decimales.
- Un objetivo guardado inválido se trata como ausente pero no se borra. `guardarObjetivo`/`quitarObjetivo` dejan propagar el error y el formulario muestra el mensaje sin perder el objetivo anterior.
- El campo del objetivo solo se sincroniza al arrancar y tras guardar o quitar, no en cada render, para no pisar lo que escribe el usuario.
- «Esta semana» y el progreso comparten `formatMinutes()` (coma decimal, «<0,01»).
- Los días del mes usan `calcularDiasDelMes()`: del día 1 a hoy, fechas únicas con `Set`, sin futuras. `textoDias()` resuelve el singular.
- `docs/constitution.md` v2 recoge las reglas permanentes: seguridad, privacidad, datos y fechas locales, tests, despliegue, copias, accesibilidad y coste. La v1 estática queda como referencia.
- `opencode.json` define el MCP `chrome-devtools`; Context7 sigue desactivado por una clave de marcador de posición.
- **Flujo SDD (2026-12-05):** agentes `coordinator` (primary), `planner`, `implementer` y `reviewer` en `.opencode/agents/`; skill `sdd` en `.agents/skills/sdd/`. OpenCode debe abrirse desde `diario-de-estudio/` para descubrirlos.
- **Mapa de calor (spec 900, implementado el 2026-12-04):** 52 semanas naturales, del lunes de la semana actual menos 51 hasta hoy; columnas lunes-domingo; última semana parcial.
- Tramos fijos: nivel 0 sin sesión; 1–14, 15–29, 30–59 y 60+. Un total 0 < x < 1 es nivel 1. Lógica pura en `app.js` con `today` explícito; tests en `tests/legacy/heat-map.test.cjs` con `node:vm`, sin cuarto archivo de producción.
- Sesión válida: objeto con fecha real y minutos numéricos finitos > 0. Orden: validar → descartar futuras → deduplicar por `id` utilizable (gana la primera válida no futura).
- «Ignorar» una entrada nunca la borra ni reescribe el almacenamiento. `hasAnyValidSession` decide el mensaje de vacío; `hasDataInRange` no.
- Interfaz: franja fija (no tooltip), un solo día activo, `#mapa-scroll` como único `tabindex="0"`, flechas ±1/±7, `aria-activedescendant`, celdas de 24 px y eje de días fuera del scroll.
- Escala de color: `#f0f2ea`, `#b2d4a6`, `#7ab56d`, `#478b40`, `#295f31`. El contraste mínimo entre pasos consecutivos es 1,45:1 (antes 1,14:1); un test lee `styles.css` y exige luminancia decreciente y ≥ 1,4:1 (RNF-5).
- Primera carga del mapa a la derecha; guardar conserva la posición. Etiqueta de mes en la primera columna y, si choca con un día 1, se desplaza a la siguiente. `monthLabels` acepta fechas o celdas. `cargarSesiones()` captura errores de `localStorage.getItem`: un almacenamiento ilegible deja la app operativa.

## Errores a evitar
- No usar `toISOString()`, `Date.UTC` ni `new Date("AAAA-MM-DD")`: interpretan UTC y desplazan el día.
- En auth, la cookie `recuperacion` necesita `Path=/` para llegar a `/api/auth/restablecer`; con `Path=/restablecer` el navegador no la envía a la API.
- La toolbar de Astro solo aparece en `astro dev` (no en build/prod); el aviso offline no debe duplicarse (`#aviso-conexion` persistente vs `#aviso-error` con `role="alert"`). El correo de privacidad es provisional hasta T10 (`src/lib/contacto.ts`).
- No volver a `script-src 'self'` con Astro: las páginas llevan su JS en un `<script type="module">` en línea y la CSP con hashes (`security.csp`) es la única que lo permite sin `unsafe-inline`. En el build SSR, el middleware debe añadir `frame-ancestors` a la cabecera existente, no reemplazarla.
- Para servir el build con `wrangler dev`, el `.wrangler/deploy` que genera el build choca con `dist/server/wrangler.json`: renómbralo antes y restáuralo después. Ese `dist/server/.dev.vars` lleva secretos: bórralo al terminar.
- No confiar en que `db reset` recarga la config de Auth: tras cambiar plantillas o `otp_expiry`, `supabase stop` + `start`.
- En Windows, los tests que arrancan `astro dev` no deben usar `npx.cmd` + `shell: true` (el `taskkill /T /F` deja huérfano el servidor); lanzar el binario con `node` y, en entornos como Git Bash sin `System32` en el `PATH`, añadirlo o el cierre de Playwright se cuelga (config de E2E lo hace).
- El límite de login usa dos claves, `login:<email>` y `login-ip:<ip>`: al limpiar en tests, `like 'login%'`, no `like 'login:%'`.
- La suite E2E hace más de 5 logins por IP en una pasada: `entrar()` en `tests/e2e/ayuda.js` borra solo `login%` antes de cada entrada (el límite real se prueba en `tests/api`).
- `scripts/importar.js` usa la conexión directa de Postgres (sin RLS), no la API; es idempotente por `(usuario_id, origen_id)` y valida la cuenta destino. Reimportar el mismo archivo da 0 nuevas.
- `preparar_sesion` fuerza `"creadoEn" = now()` en cada INSERT: la migración desactiva ese trigger solo dentro de una transacción/savepoint para conservar el `creadoEn` original y lo reactiva al terminar.
- Un volcado contiene datos personales: `scripts/copia.js` guarda en `%TEMP%\diario-copias` por defecto y se niega a escribir dentro del repo; nunca commitear `.sql`/`.age`.
- En este equipo no hay `age`, `psql` ni `pg_dump` en PATH: el ensayo usó Docker y el workflow instala `age`; `supabase db dump --db-url` funciona pero avisa de deprecación en CLI 3.6.
- No cambiar la clave ni la forma de las sesiones sin migrar lo guardado.
- No deduplicar por día al sumar minutos: la racha y los días del mes cuentan días, pero los minutos suman todas las sesiones.
- `renderMap` pasa a `monthLabels` celdas `{ fecha, minutos, nivel }`: hay que leer `fecha`, no comparar el objeto. Hay test de regresión.
- No añadir temporizadores: el mapa se recalcula al guardar y al recargar; la medianoche con la pestaña abierta es una limitación aceptada.

## Verificación (app estática)
- `node --test`: 90 tests en verde. Mapa y objetivo verificados en Chrome a 375/320 px y zoom 200 %, sin errores en consola; 20 000 sesiones ~145 ms.
- Casos base: sin sesiones, solo ayer, récord con racha actual, futuras ignoradas, varias el mismo día, objetivo ausente/en curso/cumplido/superado/corrupto.
- Empezar de cero: borrar `diarioDeEstudio.sesiones` y `diarioDeEstudio.objetivoSemanal` en Local Storage.
