# Plan 001 — MVP multiusuario

- **Spec:** `specs/001-mvp-multiusuario/spec.md` (aprobada el 2026-12-10)
- **ADR:** `docs/adr/001-arquitectura.md` (aprobado el 2026-12-10)
- **Estado:** aprobado
- **Fecha:** 2026-12-10
- **Aprobado:** 2026-12-10
- **Enmienda:** 2026-12-14 — hosting en Cloudflare Workers con Workers Builds (integración Git) en lugar de Cloudflare Pages (ver ADR 001)

## 1. Resumen de la solución

Se construye una app web con Astro y TypeScript desplegada en Cloudflare Workers (Workers Builds, integración Git). Astro sirve las páginas y unos endpoints finos que actúan de BFF: guardan la sesión en cookies HttpOnly y hablan con Supabase. Supabase aporta Postgres, Auth y RLS. Resend envía los correos de verificación y recuperación. Un trabajo diario de GitHub Actions cifra un volcado de la base y lo guarda en R2.

La app no calcula nada en el servidor: descarga las sesiones y el objetivo, y calcula racha, semana, mes y mapa en el cliente con la fecha local del dispositivo, reutilizando la lógica pura actual. El servidor solo guarda, valida y autoriza.

```
Astro/Cloudflare Workers (Workers Builds)
  ├─ páginas y formularios
  ├─ endpoints /api/*  ──► Supabase Auth + Postgres (RLS)
  ├─ cookies HttpOnly
  └─ /api/salud ──► monitor + keep-alive

GitHub Actions ──► pg_dump cifrado ──► R2
Resend ◄── SMTP de Supabase Auth
```

## 2. Archivos y carpetas

La app estática actual (`index.html`, `styles.css`, `app.js`) **no se toca**: queda como referencia y legado. Los tests de `tests/legacy/heat-map.test.cjs` siguen siendo la red de seguridad de la lógica antigua.

| Ruta | Qué contiene |
|---|---|
| `package.json`, `astro.config.mjs`, `tsconfig.json` | Astro, adaptador de Cloudflare, TypeScript y scripts. |
| `.env.example`, `.gitignore` | Nombres de variables, nunca valores reales. |
| `src/pages/index.astro` | Diario: formulario, resumen, mapa, objetivo y lista. |
| `src/pages/entrar.astro`, `crear-cuenta.astro` | Login y registro. |
| `src/pages/recuperar.astro`, `restablecer.astro` | Recuperación de contraseña. |
| `src/pages/verificar.astro` | Confirmación del email con `token_hash`. |
| `src/pages/privacidad.astro` | Aviso legal y privacidad. |
| `src/pages/api/auth/*.ts` | Registro, login, logout, recuperar, restablecer, verificar y reenviar. |
| `src/pages/api/diario.ts` | Carga inicial: sesiones + objetivo. |
| `src/pages/api/sesiones.ts` | Alta idempotente de sesiones. |
| `src/pages/api/objetivo.ts` | Fijar, cambiar y quitar el objetivo. |
| `src/pages/api/salud.ts` | Salud sin PII para el monitor. |
| `src/lib/fechas.js` | Fechas locales, suma de días y semanas. |
| `src/lib/sesiones.js` | Validación, racha, mejor racha, semana y mes. |
| `src/lib/mapa.js` | Mapa de 52 semanas, niveles y etiquetas. |
| `src/lib/objetivo.js` | Validación, porcentaje y cumplimiento. |
| `src/lib/validacion.js` | Reglas compartidas de sesión y email. |
| `src/lib/supabase/servidor.ts` | Cliente Supabase con cookies HttpOnly y renovación del plazo. |
| `src/lib/auth/sesion.ts` | `exigirUsuario()` para los endpoints. |
| `src/lib/auth/validacion.ts` | Validación de email y contraseña y mensajes de Auth. |
| `src/lib/limites.ts` | Límites de peticiones y clave de IP. |
| `src/middleware.ts` | Refresco de sesión, cabeceras y comprobación de origen. |
| `src/components/*.astro` | Formulario, resumen, mapa, objetivo, lista y avisos. |
| `src/styles/*.css` | Diseño «hoja de cuaderno» y responsive. |
| `supabase/migrations/0001_esquema.sql` | Tablas, constraints, índices y triggers. |
| `supabase/migrations/0002_rls.sql` | Políticas RLS y privilegios. |
| `supabase/migrations/0003_limites.sql` | Tabla y función de límites. |
| `supabase/migrations/0004_sesiones.sql` | Caducidad de sesiones, recuperaciones y cron. |
| `supabase/templates/*.html` | Plantillas de los correos de confirmación y recuperación. |
| `supabase/seed.sql` | Datos ficticios para local y staging. |
| `legacy/` | App estática antigua, como referencia (no se despliega). |
| `scripts/importar.js` | Migración manual con `--dry-run`. |
| `scripts/exportar.js` | Export auxiliar de la app antigua. |
| `tests/unit/*.test.js` | Lógica pura con `node --test`. |
| `tests/api/*.test.js` | Contrato e integración con Supabase local. |
| `tests/seguridad/autorizacion.test.js` | Matriz de dos usuarios. |
| `tests/e2e/*.spec.ts` | Recorrido E2E con Playwright. |
| `.github/workflows/ci.yml` | Tests, tipos y auditoría. |
| `.github/workflows/backup.yml` | Copia diaria cifrada a R2. |
| `docs/runbooks/*.md` | Copias, restauración, pausa, migración y despliegue. |

## 3. Lógica pura

Se porta la lógica actual a módulos ESM con JSDoc, sin DOM ni red. Todas las funciones que dependen del día reciben `hoy` como parámetro; nunca usan `new Date()` sin argumentos, `toISOString()` ni `new Date("AAAA-MM-DD")`.

| Función | Firma | Qué hace |
|---|---|---|
| `esFechaValida` | `(texto) => boolean` | Fecha real `AAAA-MM-DD`. |
| `parseFechaLocal` | `(texto) => Date \| null` | Fecha local a medianoche, sin UTC. |
| `sumarDias` | `(fecha, dias) => string` | Suma días cruzando mes, año y DST. |
| `diaAnterior` | `(fecha) => string` | Atajo de `sumarDias(fecha, -1)`. |
| `inicioSemana` | `(hoy) => string` | Lunes de la semana local. |
| `construirSemanas` | `(hoy) => Semana[]` | 52 semanas de lunes a domingo, última hasta hoy. |
| `sesionValida` | `(sesion) => boolean` | Fecha real y minutos finitos > 0. |
| `minutosPorDia` | `(sesiones, hoy) => Map` | Valida, descarta futuras y deduplica por `id`. |
| `nivelPorMinutos` | `(minutos) => 0..4` | Tramos 0, 1–14, 15–29, 30–59 y 60+. |
| `construirMapa` | `(sesiones, hoy) => Semana[]` | Mapa con niveles y totales. |
| `etiquetasMes` | `(semanas) => string[]` | Etiqueta de mes por columna. |
| `calcularRacha` | `(sesiones, hoy) => number` | Racha actual, viva desde ayer si hoy no hay sesión. |
| `calcularMejorRacha` | `(sesiones, hoy) => number` | Serie consecutiva más larga, sin futuras. |
| `calcularMinutosSemana` | `(sesiones, hoy) => number` | Lunes a hoy, sumando todas las sesiones. |
| `calcularDiasMes` | `(sesiones, hoy) => number` | Días únicos del 1 a hoy, sin futuras. |
| `objetivoValido` | `(valor) => boolean` | Entero entre 1 y 10 080. |
| `parsearObjetivo` | `(texto) => number \| null` | Texto a objetivo válido. |
| `calcularPorcentaje` | `(minutos, objetivo) => number` | Entero hacia abajo, máximo 100. |
| `objetivoCumplido` | `(minutos, objetivo) => boolean` | Comparación con tolerancia. |
| `validarSesionNueva` | `(datos) => Errores` | Reglas de RF-7 en cliente y servidor. |
| `formatearMinutos` | `(minutos) => string` | Coma decimal y «<0,01». |
| `textoDias` | `(dias) => string` | Singular y plural. |

Regla de orden en el mapa: **validar la sesión → descartar fechas futuras → deduplicar por `id`**. Una entrada inválida o futura no reserva el `id`.

## 4. Datos y autorización

### 4.1 Esquema

| Tabla | Campos | Reglas |
|---|---|---|
| `usuarios` | `id uuid PK`, `email text`, `email_verificado boolean`, `creadoEn timestamptz` | `id` referencia `auth.users(id)` con `on delete cascade`; email único; se sincroniza con un trigger desde `auth.users`. |
| `sesiones_estudio` | `id uuid PK`, `usuario_id uuid`, `fecha date`, `tema text`, `minutos numeric`, `creadoEn timestamptz`, `actualizadoEn timestamptz`, `origen_id text` | `usuario_id` obligatorio; `fecha` sin zona; `tema` no vacío; `minutos` > 0, finito y distinto de `NaN`; `origen_id` nullable y único por usuario. |
| `objetivos` | `usuario_id uuid PK`, `minutos integer`, `actualizadoEn timestamptz` | Una fila por usuario; entero 1–10 080. |

- `id` de sesión lo genera el cliente (UUID). `insert ... on conflict (id) do nothing` y lectura posterior hacen la operación idempotente.
- `creadoEn` y `actualizadoEn` los pone el servidor con `now()` y un trigger; el cliente no puede fijarlos.
- `usuario_id` lo pone el trigger desde `auth.uid()` en peticiones normales; el script de migración usa la clave de servicio y lo indica explícitamente.
- `fecha` es `date` local; puede ser futura y se guarda, pero no suma.
- Índices: `(usuario_id, creadoEn desc)` para la lista y `(usuario_id, fecha)` para cálculos.
- El objetivo se elimina con un `delete`, no se guarda un cero.

### 4.2 RLS

- RLS activo en `usuarios`, `sesiones_estudio` y `objetivos`.
- Política base de sesiones y objetivos: `usuario_id = auth.uid()` en `select`, `insert`, `update` y `delete`.
- `usuarios`: solo `select` de la fila propia. La fila la crea el trigger de `auth.users`; el usuario no la inserta ni la borra.
- Un recurso de otro usuario responde como no encontrado. El cliente nunca envía `usuario_id`.
- El rol `service_role` solo se usa en local para migración y en el trabajo de copia; nunca en el navegador.
- La matriz de autorización con dos usuarios es una puerta de CI, no una comprobación manual.

### 4.3 Límites de peticiones

- Tabla `limites` con `clave`, `ventana_inicio` y `contador`.
- Función `consumir_limite(clave, maximo, ventana_segundos)` con `security definer`, `search_path` fijo y limpieza de filas antiguas.
- Claves: `alta:<ip>`, `login:<email>`, `login:<ip>`, `recuperar:<email>`, `reenviar:<cuenta>`.
- Límites: alta 3/h por IP; login 5/15 min por email o IP; recuperación 3/h por email; reenvío 5/h por cuenta.
- Escrituras: trigger que cuenta las sesiones y objetivos del usuario en el último minuto; a partir de 60 devuelve un error controlado.
- Supabase Auth mantiene además sus propios límites como segunda capa.
- `consumir_limite` solo la puede ejecutar `service_role`: si estuviera abierta a `anon`, cualquiera podría consumir el límite de otra persona. La clave de servicio se usa únicamente en el servidor (Astro), nunca en el navegador.
- La tabla `limites` tiene RLS y no es visible para `anon` ni `authenticated`.
- IP desde `CF-Connecting-IP`; si falta, primer valor de `X-Forwarded-For`. Se valida el formato.

## 5. API y auth

### 5.1 Endpoints

| Método | Ruta | Entrada | Salida | Auth |
|---|---|---|---|---|
| `POST` | `/api/auth/registro` | email, contraseña, edad, privacidad | mensaje genérico | No |
| `POST` | `/api/auth/login` | email, contraseña | usuario o aviso de verificación | No |
| `POST` | `/api/auth/logout` | — | 204 y cookies borradas | Sí |
| `POST` | `/api/auth/recuperar` | email | mensaje genérico | No |
| `POST` | `/api/auth/restablecer` | contraseña nueva | sesión nueva | Sesión de recuperación |
| `GET` | `/api/auth/verificar` | `token_hash`, `type` | redirección al diario | No |
| `POST` | `/api/auth/reenviar` | email | mensaje genérico | No |
| `GET` | `/api/diario` | — | `{ sesiones, objetivo }` | Sí |
| `POST` | `/api/sesiones` | `id`, `fecha`, `tema`, `minutos` | `{ sesion }` | Sí |
| `PUT` | `/api/objetivo` | `minutos` | `{ objetivo }` | Sí |
| `DELETE` | `/api/objetivo` | — | 204 | Sí |
| `GET` | `/api/salud` | — | `{ ok: true }` | No |

- Las escrituras devuelven el recurso afectado; el cliente actualiza su estado con esa respuesta. Al recuperar el foco se vuelve a pedir `/api/diario`.
- `GET /api/diario` no pagina: devuelve todas las sesiones ordenadas por `creadoEn` descendente, como la app actual. PostgREST corta por defecto a 1000 filas; el límite local está en 100 000 (`api.max_rows`) y el proyecto alojado debe configurarse igual. Si algún día se supera, el servidor pagina por dentro sin cambiar el contrato.
- Errores en español y sin detalles técnicos. 401 para sesión ausente o caducada; 404 para recurso ajeno; 422 para validación; 429 para límite.
- `POST /api/sesiones` con un `id` ya existente del mismo usuario devuelve la sesión existente, no un duplicado. Si el `id` pertenece a otro usuario, no se revela: 404/409 genérico.
- El objetivo se guarda con `upsert` y `usuario_id = auth.uid()`; quitarlo borra la fila.

### 5.2 Sesión y cookies

- `@supabase/ssr` con PKCE en el servidor.
- Cookies `HttpOnly`, `Secure` y `SameSite=Lax`; `Max-Age` deslizante de 30 días.
- El middleware refresca la sesión y redirige a `/entrar` cuando no hay sesión válida.
- El plazo de 30 días se renueva en cada visita, no solo cuando caduca el token: así una persona que entra a diario no pierde la sesión al mes de haber entrado por primera vez.
- El token nunca se guarda en `localStorage` ni se expone al JavaScript del cliente.
- Limpieza nocturna con `pg_cron` (03:17 UTC): borra sesiones de Auth sin uso durante 30 días y las filas antiguas de `limites` y `recuperaciones`. Si el plan dejara de ofrecer `pg_cron`, la misma función se invoca desde un endpoint protegido con el cron de GitHub Actions.
- Al cambiar la contraseña se revocan las demás sesiones. El cambio solo se acepta si la sesión se abrió con un enlace de recuperación: el servidor pone una cookie `recuperacion` de 15 minutos al verificar el enlace y la exige en `POST /api/auth/restablecer`.
- CSRF: `SameSite=Lax`, comprobación de `Origin` en métodos de escritura (se rechaza si está presente y no coincide) y cookies HttpOnly.
- Cabeceras: CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy` y `Permissions-Policy`.

### 5.3 Correos

- Resend como SMTP propio de Supabase Auth.
- Remitente `no-reply@auth.<dominio>`; SPF, DKIM y DMARC configurados en Cloudflare DNS.
- Verificación con enlace de 24 h; recuperación con enlace de 1 h. GoTrue permite 24 h para ambos; la recuperación se comprueba contra `recuperaciones` y se rechaza a partir de 1 h.
- Plantillas propias en `supabase/templates/confirmacion.html` y `recuperacion.html`, servidas por la CLI de Supabase; apuntan a `/api/auth/verificar` con `token_hash`.
- Los enlaces usan el dominio de la app y `token_hash`; no se compra el dominio de auth de Supabase.
- Mensajes en español y con la misma respuesta exista o no la cuenta.

## 6. Interfaz

- Se conserva el diseño «hoja de cuaderno»: papel claro, línea de margen, serif para cifras y subrayado de rotulador.
- Páginas: diario, entrar, crear cuenta, recuperar, restablecer y privacidad. La verificación del correo es una ruta de API que redirige, sin página propia.
- El diario muestra: formulario, racha actual, mejor racha, minutos de la semana, días del mes, mapa de 52 semanas, objetivo y lista.
- Estados: carga con `aria-busy`, vacío, error con `role="alert"`, éxito solo tras confirmación del servidor.
- Sin conexión: aviso persistente, controles de escritura deshabilitados, lectura de lo ya cargado marcada como no actualizada; al volver, revalidar. Sin service worker.
- Accesibilidad: teclado, foco visible, contraste, nombres accesibles, mensajes anunciados, 320 px y zoom 200 %.
- El foco se mueve al primer campo con error.
- La lista se renderiza completa, sin paginación; con decenas de miles de filas puede degradarse y se acepta.

## 7. Copias, monitorización y entornos

### 7.1 Copias

- `.github/workflows/backup.yml` a las 03:00 UTC y `workflow_dispatch`.
- `supabase db dump` o `pg_dump` contra la cadena de producción, cifrado con `age` antes de salir del runner.
- Subida a un bucket privado de R2: `AAAA-MM-DD.sql.age`; ciclo de vida de 90 días.
- El export manual mensual se descarga y se guarda fuera del proveedor.
- RPO 24 h y RTO 24 h.
- Alerta si no hay objeto nuevo en 26 h. Se implementa con un dead-man's switch externo o un Worker cron; se elige en T8.
- Restauración trimestral en staging, documentada con fecha y resultado.
- El volcado es dato personal: bucket privado, cifrado, sin logs de contenido y borrado del temporal.

### 7.2 Disponibilidad

- `/api/salud` responde sin PII y comprueba la base con `select 1`.
- Monitor cada 5 minutos con alerta por correo.
- Una petición diaria mantiene el proyecto Free fuera de la pausa de 7 días.
- Runbook de pausa: reanudar, verificar copia y avisar.
- No se promete SLA: el plan Free no lo tiene.

### 7.3 Entornos

| Entorno | App | Base | Datos |
|---|---|---|---|
| Local | Astro dev | Supabase CLI + Docker | Ficticios |
| Staging | Preview de Cloudflare Workers (rama `staging`, Workers Builds) | Proyecto Supabase `staging` | Ficticios |
| Producción | Cloudflare Workers (rama `main`, `estudiaza.win`) | Proyecto Supabase `prod` | Reales |

- Build: `npm run build`. El adaptador `@astrojs/cloudflare` 14 genera `dist/client`, `dist/server/entry.mjs` y `dist/server/wrangler.json` (Worker con assets), sin `_worker.js` ni `_routes.json`. Deploy con `wrangler deploy` o desde Workers Builds al hacer push.
- La configuración de entornos en Workers Builds (rama `staging` para staging y `main` para producción, variables por entorno y aprobación manual para producción) está pendiente de definir al conectar el repositorio en T10.
- Secretos por entorno en Cloudflare Workers (variables y secretos del Worker) y GitHub Environments; nunca en el repositorio.
- Variables declaradas con `envField` en `astro.config.mjs` y leídas desde `astro:env/server`: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` y `APP_URL`. En Cloudflare Workers se definen por entorno en el Worker; en local, en `.env`.
- Staging nunca recibe una copia de producción.
- Producción se despliega tras aprobación manual; migraciones compatibles primero.
- Dominio en Cloudflare; `auth.<dominio>` para el remitente de Resend.

## 8. Migración manual

- `scripts/importar.js --email ... --archivo ... --dry-run`.
- Acepta el formato versionado `diario-de-estudio/export` v1, un array crudo de sesiones y el objetivo.
- Valida con las reglas de RF-7; las fechas futuras se aceptan y no suman.
- Comprueba que la cuenta existe y está verificada; importa solo en ella.
- Guarda el `id` original en `origen_id`; si falta, calcula un hash estable con los valores crudos.
- Idempotente: `(usuario_id, origen_id)` único; reimportar no duplica.
- Si la cuenta ya tiene objetivo, exige `--objetivo=conservar|importar`.
- Informe con importadas, omitidas y errores, sin contenido de sesiones.
- Usa la clave de servicio solo en local; nunca en el cliente.
- El archivo no se commitea, no se loguea y se borra tras importar.
- Runbook en `docs/runbooks/migracion.md`.

## 9. Estrategia de tests

| Nivel | Herramienta | Qué cubre |
|---|---|---|
| Unidad | `node --test` | Fechas, racha, semana, mes, mapa, objetivo, validación. |
| Contrato | `node --test` + handlers | Entradas, salidas, códigos y mensajes de la API. |
| Integración | `node --test` + Supabase local | Constraints, triggers, idempotencia, RLS y límites. |
| Autorización | `node --test` + dos JWT | Un usuario no lee ni escribe datos del otro. |
| E2E | Playwright en staging | Registro → verificación → sesión → racha → mapa → objetivo → cierre. |
| Accesibilidad | axe + Chrome DevTools | Teclado, contraste, 320/375 px y zoom 200 %. |
| Migración | `node --test` + base local | `--dry-run`, reimportación, inválidos y objetivo existente. |
| Copias | Workflow manual + staging | Cifrado, subida y restauración completa. |

- Se portan los 90 tests actuales a `tests/unit` adaptando las funciones que usaban `fechaDeHoy()` global a `hoy` explícito.
- `node --test` sigue siendo el comando de la lógica pura; no se sustituye por un runner nuevo.
- Playwright y axe son dependencias de desarrollo, no de producción.
- CI: `npm ci`, `node --test tests/unit`, `astro check`, tests de API/integración contra Supabase local y `npm audit --omit=dev`.
- E2E se ejecuta en staging antes de producción, no en cada push, para no depender de la red.

## 10. Cobertura por RF

| RF | Dónde se implementa | Cómo se prueba |
|---|---|---|
| RF-1 Registro | `/api/auth/registro`, formulario | Contrato + E2E + alta duplicada. |
| RF-2 Verificación | `/api/auth/verificar`, `/api/auth/reenviar` | Enlace válido, caducado y reutilizado. |
| RF-3 Login | `/api/auth/login`, middleware | Credenciales, no verificado, bloqueo y sesión. |
| RF-4 Recuperación | `/api/auth/recuperar`, `/restablecer` | Email existente/inexistente y enlace reutilizado. |
| RF-5 Cierre y expiración | `/api/auth/logout`, middleware | 401, revocación y cookies. |
| RF-6 Aislamiento | RLS, endpoints | Matriz de dos usuarios. |
| RF-7 Sesiones | `/api/sesiones`, esquema | Unidad + integración + idempotencia. |
| RF-8 Resumen | Lógica pura en cliente | Tests unitarios portados. |
| RF-9 Mapa | Lógica pura + componente | Tests unitarios + E2E visual. |
| RF-10 Objetivo | `/api/objetivo`, lógica pura | Unidad + integración + E2E. |
| RF-11 Sincronización | Respuestas de escritura, recarga al foco | Contrato + E2E con dos pestañas. |
| RF-12 Sin conexión | Aviso y bloqueo | E2E con `offline`. |
| RF-13 Estados y accesibilidad | Componentes y middleware | axe + Chrome DevTools. |
| RF-14 Migración | `scripts/importar.js` | Dry-run, reimportación y objetivo existente. |
| RNF-6 Copias | Workflow + R2 | Restauración en staging. |
| RNF-4 Límites | Tabla y función + triggers | Integración con límites superados. |
| RNF-13 Coste | Proveedores gratuitos | Revisión mensual de facturas. |

## 11. Decisiones del plan

- **D1 — Astro + TypeScript.** HTML-first, poco JavaScript y despliegue estático con endpoints. *Alternativas:* SvelteKit y Next.js. *Motivo:* encaja con la app actual y con la accesibilidad; Next.js añade peso y SvelteKit no aporta ventaja clara aquí.
- **D2 — Lógica pura en `.js` con JSDoc.** *Alternativa:* TypeScript en la lógica. *Motivo:* `node --test` funciona sin transpilador y el código sigue siendo legible para principiantes; TypeScript se reserva para endpoints y configuración.
- **D3 — Supabase Auth + RLS.** *Alternativa:* Cloudflare D1 + Clerk. *Motivo:* RLS y sesión de 30 días mitigada; Clerk Hobby fija 7 días.
- **D4 — `usuarios` como tabla sincronizada.** *Alternativa:* vista sobre `auth.users`. *Motivo:* permite claves foráneas y RLS simple; el trigger evita duplicar la lógica de alta.
- **D5 — Límites en Postgres.** *Alternativa:* solo límites de Supabase Auth. *Motivo:* la spec pide cifras concretas por IP, email y usuario; Auth no cubre todas.
- **D6 — Carga única `/api/diario`.** *Alternativa:* un endpoint por recurso. *Motivo:* una sola ida y vuelta al abrir el diario; las escrituras siguen siendo endpoints separados.
- **D7 — UUID del cliente para sesiones.** *Alternativa:* UUID del servidor. *Motivo:* reintentos sin duplicados y respuesta idempotente.
- **D8 — Sin service worker.** *Motivo:* la v1 no tiene offline; añadirlo ocultaría el estado real.
- **D9 — Copia cifrada a R2.** *Alternativa:* solo export manual. *Motivo:* RNF-6 exige RPO ≤ 24 h y Supabase Free no trae copias.
- **D10 — Cloudflare Workers con Workers Builds (integración Git).** *Alternativa:* despliegue manual con Wrangler. *Motivo:* build automático al hacer push, previews por rama y rollback sencillo; el adaptador `@astrojs/cloudflare` 14 (Astro 7) ya no soporta Pages. *Enmienda (2026-12-14):* cambio aprobado desde Cloudflare Pages; mismo plan gratuito (100 000 peticiones/día) y misma cuenta.
- **D11 — Playwright para E2E.** *Alternativa:* solo Chrome DevTools manual. *Motivo:* repetibilidad y CI; se usa solo en staging.

## 12. Riesgos del plan

| Riesgo | Mitigación |
|---|---|
| El trigger de `usuarios` se desincroniza. | Test de alta, verificación y borrado en cascada. |
| RLS demasiado permisiva. | Matriz de autorización y revisión de cada política. |
| Límites bloquean a usuarios legítimos. | Ventanas y mensajes claros; pruebas de borde. |
| La copia diaria falla sin avisar. | Dead-man's switch y restauración trimestral. |
| La sesión de 30 días no caduca bien. | Test de expiración y limpieza nocturna. |
| Cloudflare Workers limita la CPU. | Shell estático, JSON pequeño y cálculos en cliente. |
| Playwright añade tiempo de CI. | E2E solo en staging/manual. |
| El proyecto Free se pausa. | Ping diario y monitor cada 5 min. |

## 13. Orden de implementación

1. T1 — Base, CI y entorno local.
2. T2 — Esquema, RLS y datos.
3. T3 — Auth y sesión.
4. T4 — Lógica pura.
5. T5 — API del diario.
6. T6 — Interfaz.
7. T7 — Migración manual.
8. T8 — Copias, monitorización y runbooks.
9. T9 — Seguridad, accesibilidad y E2E.
10. T10 — Despliegue y cierre.

El detalle está en `tasks.md`.

## 14. Dudas abiertas

- Dominio exacto y región de Supabase (Frankfurt o París) antes de T1/T10.
- Mecanismo de limpieza de sesiones: `pg_cron` o trabajo programado; se decide en T3 según lo que permita el plan Free.
- Dead-man's switch: servicio externo gratuito o Worker cron; se decide en T8.
- Playwright y axe se instalan como dependencias de desarrollo; requieren aprobación al empezar T1.
- Configuración de entornos en Cloudflare Workers (staging con rama `staging` y prod con `main`) y variables por entorno: se define al conectar Workers Builds en T10.
