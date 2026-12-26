# Revisión de seguridad y rendimiento — T9 (parte B)

Fecha: 2026-12-12 (madrugada del 13 en hora local).
Ámbito: MVP multiusuario, en local (Supabase local + Astro 7.5.0 + adaptador
Cloudflare). El build de producción se sirvió con `wrangler dev` en
`127.0.0.1:4333` para comprobar cabeceras y CSP reales.

Estados: **OK** (verificado y correcto), **corregido** (fallo encontrado y
arreglado en T9), **pendiente T10** (solo se puede comprobar en staging o
producción, o requiere una decisión).

## 1. RLS y permisos por tabla

| Tabla / función | Comprobación | Estado |
| --- | --- | --- |
| `usuarios` | Solo lectura de la fila propia; insert, update y delete bloqueados (42501). | OK |
| `sesiones_estudio` | Select e insert propios; update y delete revocados. El `usuario_id` del cliente se ignora: manda el token. | OK |
| `objetivos` | CRUD solo de la fila propia; crear un objetivo con `usuario_id` ajeno falla (42501). | OK |
| `limites` | RLS activa y sin políticas: anónimo y autenticado no leen, insertan, actualizan ni borran. | OK |
| `recuperaciones` | Igual que `limites`: es interna. | OK |
| `consumir_limite()` | `EXECUTE` solo para `service_role` (`has_function_privilege` verificado). | OK |
| `limpiar_sesiones_inactivas()` | `EXECUTE` solo para `service_role`. | OK |

Las cinco tablas tienen `relrowsecurity = true` (test `las políticas están
activas en las cinco tablas`). Los tests añadidos en T9 están en
`tests/seguridad/autorizacion.test.js` y `tests/api/limites.test.js`; no
duplican los existentes.

## 2. Sesión y cookies

- Cookie de sesión: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=2592000`
  (30 días deslizantes). **OK** en HTTP local; `Secure` se añade con HTTPS
  (**pendiente T10**: comprobar en staging).
- Cookie `recuperacion`: `Max-Age=900` (15 min), `Path=/`, `HttpOnly`,
  `SameSite=Lax`. Sin ella, `POST /api/auth/restablecer` responde 403. **OK**
- La limpieza de sesiones de Auth solo la ejecuta `service_role`. **OK**

## 3. CSRF y cabeceras

- Métodos de escritura con `Origin` ajeno: **403** y sin cookies. Sin
  `Origin` se acepta (clientes que no son navegador); riesgo residual
  mitigado con `SameSite=Lax` + `HttpOnly` y sin formularios cross-site.
  **OK, documentado**
- Cabeceras en cada respuesta no estática: `x-content-type-options: nosniff`,
  `x-frame-options: DENY`, `referrer-policy:
  strict-origin-when-cross-origin`, `permissions-policy` (cámara, micrófono y
  geolocalización), `cross-origin-opener-policy: same-origin` y
  `cache-control: private, no-store`. **OK**
- **Hallazgo corregido — CSP:** la cabecera declaraba `script-src 'self'` y las
  páginas llevan su lógica en un `<script type="module">` en línea. En
  producción el navegador habría bloqueado login, alta, recuperación y el
  diario. Ahora Astro genera la política con hashes por página
  (`security.csp` en `astro.config.mjs`) y el middleware solo añade
  `frame-ancestors 'none'` sin pisar el resto. También se quitó el único
  `style="…"` en línea (`Cabecera.astro`) para no necesitar
  `style-src 'unsafe-inline'`. Verificado en el build: `script-src 'self'
  'sha256-…'`, `style-src 'self'` y `frame-ancestors 'none'`. **Corregido**
- HSTS: se envía `max-age=15552000; includeSubDomains` solo si la petición es
  `https:`. **Pendiente T10** (comprobar en el dominio real).
- Los estáticos de `/_astro/*` llevan `Cache-Control: public, max-age=31536000,
  immutable` desde `_headers` del adaptador. **OK**

## 4. Errores sin filtraciones

- Recurso ajeno o inexistente: **404** genérico («No se ha encontrado la
  sesión.»), también al reutilizar el `id` de otro usuario. **OK**
- Cuerpo no JSON: 400 en español; cuerpo > 64 KB: 413; sin sesión: 401; sin
  `Origin` válido: 403. Ninguna respuesta incluye trazas, SQL ni rutas
  internas. **OK**
- Página 404 propia en español (`src/pages/404.astro`): antes Astro devolvía
  la página de error en inglés. Un anónimo que pide una ruta desconocida se
  redirige a `/entrar` (comportamiento del middleware). **Corregido**
- Mensajes de login, alta y recuperación genéricos: no revelan si el email
  existe (mismo texto y mismo 429 para una cuenta real y otra inventada). **OK**

## 5. Secretos y dependencias

- Las claves reales solo están en `.env` (ignorado por git). `.env.example`
  solo tiene nombres y valores vacíos. No hay claves en código, tests, docs,
  `specs/` ni en el build revisado. El `dist/` de prueba se borró al terminar
  (contenía `.dev.vars`). **OK**
- `npm audit` (con y sin `--omit=dev`): **5 moderadas** en la cadena
  `css-what` → `css-select` → `svgo` → `astro` (y `@astrojs/cloudflare`). El
  arreglo es un cambio de major/ruptura (`astro@5.15.9`); no se aplica. El
  proyecto no procesa SVG de terceros, así que el riesgo práctico es bajo.
  **Pendiente T10** (revisar al actualizar Astro o si aparece un parche
  compatible).
- `CF-Connecting-IP` / `X-Forwarded-For` se usan tal cual para los límites por
  IP. Es seguro solo detrás de Cloudflare: **pendiente T10** no exponer nunca
  el origen y comprobar que el proxy reescribe la cabecera.

## 6. Límites RNF-4 (medidos por HTTP)

| Acción | Límite | Resultado |
| --- | --- | --- |
| Alta | 3/h por IP | 200, 200, 200, **429** |
| Login | 5/15 min por email o IP | 5 × 401 y **429** al 6.º |
| Recuperación | 3/h por email | 200, 200, 200, **429** |
| Reenvío de verificación | 5/h por cuenta (+1/60 s) | 5 × 200 y **429** al 6.º |
| Escrituras | 60/min por usuario | 60 × 201 y **429** en la 61.ª |

- El 429 no revela si el email existe (mismo texto y estado para una cuenta
  real y otra inventada). **OK**
- Un 429 de login no bloquea el resto: `/api/salud` y `/entrar` siguen en 200.
  Tras el 429 de escrituras, la lectura (`GET /api/diario`) sigue en 200. **OK**
- Para no esperar, el test de reenvío envejece la ventana de 1 minuto con SQL
  (`update public.limites set ventana_inicio = now() - interval '2 minutes'
  where clave like 'reenvio-min:%'`). Los datos de prueba se borraron después.

## 7. Rendimiento RNF-3

Prueba con un usuario temporal verificado (`rendimiento@ejemplo.test`) y
10 000 sesiones (9 990 pasadas repartidas en ~3 años + 10 futuras), creadas
por SQL. Usuario y filas borrados al terminar.

| Medida | Resultado |
| --- | --- |
| `GET /api/diario` (build de producción, mediana de 5) | **581 ms** (460–647 ms), ~1,98 MB |
| `calcularRacha` | 65 ms |
| `calcularMejorRacha` | 66 ms |
| `calcularMinutosSemana` | 46 ms |
| `calcularDiasMes` | 46 ms |
| `construirMapa` | 57 ms |
| Suma de los cinco cálculos | **280 ms** (< 500 ms) |
| `GET /api/diario` con carga normal (12 sesiones) | mediana 85 ms, p95 111 ms |

- **Hallazgo (aceptado en v1):** con 10 000 sesiones la API supera los 500 ms
  (581 ms de mediana). El coste está en serializar y transportar ~2 MB de
  lista completa, que la v1 renderiza entera por diseño; la propia RNF-3
  acepta que «con decenas de miles de filas puede degradarse». El umbral de
  500 ms de la RNF-3 para la API se cumple con carga normal (p95 111 ms) y el
  de mapa/cálculos a 10 000 sesiones se cumple con margen (280 ms).
  Propuesta para v1.1 (no aplicada): `creadoEn`/`actualizadoEn` no se usan en
  el cliente; quitarlos de `GET /api/diario` reduciría el cuerpo ~30 %, y la
  paginación resolvería el resto.
- Hay un test permanente ligero (`tests/unit/rendimiento.test.js`): 10 000
  sesiones sintéticas y tope de 2 s para el conjunto, para detectar regresiones
  de orden de magnitud sin depender de la API ni de la red.

## 8. Accesibilidad y textos

- axe en las páginas principales (E2E): sin violaciones `serious`/`critical`.
  Teclado, 375/320 px y zoom 200 % ya cubiertos por la parte A (5/5).
- **Corregido:** se quitó `aria-live` redundante donde ya había `role="alert"`
  (`Avisos.astro`, `entrar`, `crear-cuenta`, `recuperar`, `restablecer`) y se
  hizo viva la confirmación de verificación/reenvío (`#texto-verificacion`,
  `role="status"`), que antes no se anunciaba.
- **Corregido:** al fallar la validación en cliente, el foco va al primer campo
  inválido en login, recuperar, restablecer y crear cuenta.
- **Corregido:** «Debes aceptar la privacidad.» → «Debes aceptar la política
  de privacidad.»; «un enlace para elegir otra» → «…elegir una contraseña
  nueva»; favicon en línea (evita el 404 y el error de consola en cada página).
- Sin problemas nuevos en `lang="es"`, `<title>` por página, orden de tabulación
  ni foco visible. **OK**
- **Corregido (2026-12-13):** se retiró `maxlength="200"` del campo de tema
  (`FormularioSesion.astro:17`) para alinearlo con RF-7, que no impone límite
  funcional de longitud (solo el técnico de 64 KB por petición); la spec no
  cambia.
- **Correcciones de la tanda 2 (2026-12-13):** scroll inicial a la derecha y
  día activo/scroll conservados al repintar (RF-9), barra de objetivo con
  `role="progressbar"` limitada al 100 % y oculta sin objetivo (RF-10), aviso
  «Tu sesión ha caducado. Vuelve a iniciar sesión.» desde el middleware
  (RF-5), errores de campo con `role="alert"` (RF-13) y alta con términos y
  contraseña vaciada tras un error (RF-1).

## 9. Observabilidad mínima (RNF-12)

- **Identificador de petición:** el middleware (`src/middleware.ts`) genera un
  UUID v4 con `crypto.randomUUID()` al empezar cada petición no estática, lo
  guarda en `Astro.locals.peticionId` y lo devuelve en la cabecera
  `X-Request-Id`. Sirve para cruzar una respuesta con su línea de log.
- **Una línea JSON por petición:** `src/lib/registro.ts` escribe
  `{ nivel, id, metodo, ruta, estado, ms }`. `ruta` es solo el camino
  (`/api/diario`), nunca la query string. Los 5xx se registran con
  `nivel: "error"` y el mismo `id`; el resto, con `nivel: "info"`. Los 5xx se
  registran de forma centralizada en el middleware, así que ningún endpoint
  puede olvidarse de hacerlo.
- **Dónde se ven:** en local, en la consola del servidor de Astro; en
  producción, en **Cloudflare Workers Logs** (Worker del adaptador de Astro).
  Los errores de Auth y de Postgres se consultan en **Supabase Logs**. Ambos
  están incluidos en los planes gratuitos actuales; no se añade ningún
  servicio externo.
- **Qué NO se registra:** cuerpos de petición o respuesta, cookies, tokens,
  emails, direcciones IP, query strings, el contenido de las sesiones, trazas
  de error ni SQL. El identificador es aleatorio y no identifica a la persona.
- **Error tracking y alertas:** el seguimiento de errores y las alertas
  básicas (por ejemplo, aviso de 5xx repetidos) dependen de revisar esos logs
  en staging y **se verifican en T10**. No hay alertas automáticas todavía.
- **Test:** `tests/api/diario.test.js` comprueba que `/api/salud` responde con
  `X-Request-Id` válido, que dos peticiones llevan ids distintos y que una
  respuesta temprana (401 sin sesión) también lo incluye.

## 10. Cookies y derechos (RNF-15)

- `src/pages/privacidad.astro` incluye una sección **Cookies** con las dos
  únicas cookies: sesión de Supabase (`HttpOnly`, `SameSite=Lax`, 30 días
  deslizantes) y `recuperacion` (15 minutos). No hay cookies de analítica,
  publicidad ni terceros, y se explica la consecuencia de borrarlas o
  bloquearlas (no se puede iniciar sesión).
- El proceso manual de derechos (acceso, rectificación, supresión,
  portabilidad y oposición) está en `docs/runbooks/derechos.md`: plazo de 30
  días, verificación de identidad, qué se conserva y qué no, plantilla de
  respuesta y registro de solicitudes sin datos personales en el repositorio.

## 11. Pendiente para T10 / staging

1. CSP, HSTS y `Secure` reales detrás de HTTPS y Cloudflare; revisar la consola
   del navegador en staging con las herramientas de desarrollo.
2. `npm audit` tras actualizar Astro (hoy el arreglo es una ruptura).
3. Confirmar que el origen no es accesible directamente (solo Cloudflare) para
   que `CF-Connecting-IP` sea fiable.
4. Ensayo de restauración trimestral y lista de validación del ADR §10.
5. Migración de datos reales y cuentas de proveedor (con aprobación).

## Cómo se reprodujo

- Tests automáticos: `npm test` (238), `npm run test:api` (57, con Supabase
  local) y `npm run test:e2e` (8, Playwright; 3 en
  `tests/e2e/mapa-y-objetivo.spec.js`). Las correcciones posteriores a
  la validación (RNF-12 y RNF-15) añadieron 3 casos de `creadoEn`/objetivo en
  `tests/api/importacion.test.js` y 1 de `X-Request-Id` en
  `tests/api/diario.test.js`.
- Comprobaciones manuales: servidor de producción local
  (`npm run build` y `wrangler dev` sobre `dist/server`, con `.dev.vars` de
  usar y tirar) y scripts de usar y tirar (borrados) para CSRF, cookies,
  errores, 429 y los 10 000 registros. La base quedó con 2 usuarios, 13
  sesiones y el objetivo de 300; `public.limites` vacía.

## Actualización 2026-12-25 — auditoría npm a 0 con overrides

Tras T9 aparecieron avisos nuevos en la cadena de `astro@7.5.0 → svgo@4.1.0 →
css-select@6.0.0 → css-what@7.0.0` y `domutils@3.2.2`: **6 vulnerabilidades
(4 moderadas, 2 altas)**. Las altas estaban en `domutils` (uso excesivo de CPU,
cuadrático o desbordamiento de pila con documentos muy anidados) y las
moderadas en `css-what` (delimitadores estructurales sin escapar, anidamiento
profundo). No había versión parcheada de Astro 7.x ni de `svgo` 4.x, y
`npm audit fix --force` proponía bajar a `astro@5.15.9` (ruptura no aprobada).

Opciones evaluadas:

- **B1 (elegida):** `overrides` de npm dentro de `svgo`:
  `css-select: 7.0.0` y `css-what: 8.1.0`. `css-select` 7 arrastra
  `css-what@8.1.0` y `domutils@4.1.2` de forma coherente (sin duplicados).
- **B2 (alternativa):** `css-what: 8.1.0` y `domutils: 4.1.2` sueltos; se
  descartó porque `css-select` 6 declara rangos antiguos (`^7.0.0` y `^3.2.2`)
  y el árbol quedaría forzado contra sus dependencias declaradas.
- **Cambiar Astro o `svgo`:** sin versión compatible que lo arregle.
- **No actuar:** deja 2 vulnerabilidades altas en `npm audit --omit=dev`.

Aplicado (solo `package.json` y `package-lock.json`; dependencias declaradas
intactas):

| Paquete (transitivo) | Antes | Después |
|---|---|---|
| `css-select` | 6.0.0 | **7.0.0** (override) |
| `css-what` | 7.0.0 | **8.1.0** (override) |
| `domutils` | 3.2.2 | **4.1.2** |
| `boolbase` | 1.0.0 | 2.0.0 |
| `dom-serializer` | 2.0.0 | 3.2.0 |
| `domelementtype` | 2.3.0 | 3.0.0 |
| `domhandler` | 5.0.3 | 6.0.1 |
| `entities` | 4.5.0 | 9.0.0 |
| `nth-check` | 2.1.1 | 3.0.1 |

Resultado:

- `npm ls css-select css-what domutils svgo`: árbol coherente, sin `invalid`
  (`svgo@4.1.0` con `css-select@7.0.0 overridden`, `css-what@8.1.0`, y
  `domutils@4.1.2`).
- `npm audit --omit=dev --audit-level=high`: **0 vulnerabilidades** (exit 0);
  `npm audit` completo: **0**.
- Prueba de humo de `svgo.optimize()` con un SVG mínimo: salida válida
  (`<svg …><path d="M0 0h10v10H0z"/></svg>`).
- `npm test` 240/240, `npx astro check` 0 errores/avisos/pistas,
  `npm run build` OK y `npm run test:e2e` local en verde (8 + 1 saltado).

Riesgo práctico bajo: la app no procesa SVG de terceros ni usa `astro:assets`
(y el build no recurre a `svgo` sobre SVG del proyecto; solo es dependencia
transitiva del adaptador de Astro). Las vulnerabilidades requieren documentos
o selectores muy anidados que no se dan aquí. Revisar al actualizar Astro para
retirar los `overrides` cuando la cadena oficial incorpore versiones
corregidas.

## Cierre de T10 (2026-12-25)

Estado de los puntos de «§11. Pendiente para T10 / staging» tras el despliegue
real (staging 2026-12-16, producción 2026-12-22). Informe histórico de arriba
sin cambios.

**Resueltos:**

1. **CSP, HSTS y HTTPS reales:** HTTPS forzado en Cloudflare (`http://` → 301 a
   `https://` en `/`, `/api/salud` y `/api/diario`). En producción
   (`https://estudiaza.win`, 2026-12-22) `/api/salud` responde 200 con
   `Strict-Transport-Security: max-age=15552000; includeSubDomains`,
   `content-security-policy: frame-ancestors 'none'`, `nosniff`,
   `x-frame-options: DENY`, `referrer-policy`, `permissions-policy` y
   `cache-control: private, no-store`; las páginas (`/entrar`, `/privacidad`,
   `/crear-cuenta`, `/recuperar`) llevan CSP con hashes; `Origin` ajeno → 403 y
   `Origin: https://estudiaza.win` → 401 genérico (CSRF y `APP_URL` correctos).
   Igual en staging (`https://staging.estudiaza.win`). **`Secure` en cookies:**
   se aplica cuando la petición es `https:` (`src/lib/supabase/servidor.ts`),
   cubierto por el test unitario `tests/unit/sesion-cookie.test.js` (en https,
   `secure: true`) y el login real en staging por HTTPS (2026-12-19) funcionó
   con esas cookies; no consta captura literal de `Set-Cookie` en producción.
2. **`npm audit`:** a **0** con los `overrides` de `svgo` (`css-select@7.0.0`,
   `css-what@8.1.0`), ver «Actualización 2026-12-25» arriba; revisar al
   actualizar Astro.
3. **Origen no expuesto / `CF-Connecting-IP`:** la app solo corre en Cloudflare
   Workers (Workers Builds), sin servidor de origen propio al que saltarse el
   proxy; las cabeceras de IP vienen de Cloudflare. Sin cambios de código.
4. **Copias y alertas:** bucket R2 privado (`diario-de-estudio-copias`, EU,
   endpoint `.eu.`), Object Lifecycle de 90 días y Bucket Lock de 89 días;
   `backup.yml` sube `prod/AAAA-MM-DD.sql.age` cifrado con age 1.4.0 (idempotente
   por día), en verde el 2026-12-22; `monitor.yml` (keep-alive diario) en verde;
   Heartbeat de UptimeRobot (26 h) y monitor HTTP de producción a
   `https://estudiaza.win/api/salud` creados por el usuario.
5. **Cuentas de proveedor:** creadas con aprobación (Cloudflare, Supabase
   staging y prod en Fráncfort, Resend, R2, UptimeRobot); secretos solo en
   paneles y GitHub Secrets. Repositorio privado, sin secretos ni datos reales.
6. **Restauración (parcial):** ensayo **local en Docker** con la copia cifrada
   de staging (`2026-12-22.sql.age`, 2026-12-22): 0 errores tras preparar
   `auth` con GoTrue v2.199.0, recuentos, RLS (7 políticas), aislamiento y
   trigger `sincronizar_usuario` correctos (ver `docs/runbooks/restauracion.md`).
7. **Contacto y derechos:** `privacidad@estudiaza.win` en código y `/privacidad`
   (verificado en prod y staging el 2026-12-22), reenvío de Cloudflare Email
   Routing confirmado; export de datos de usuario documentado en `copias.md` y
   enlazado en `derechos.md` §5.

**Resueltos el 2026-12-26:**

- **DMARC publicado:** `_dmarc.estudiaza.win` TXT
  `v=DMARC1; p=none; rua=mailto:privacidad@estudiaza.win`, verificado por DoH
  (SPF vía `send.auth.estudiaza.win` y DKIM
  `resend._domainkey.auth.estudiaza.win` siguen publicados).
- **Notificaciones de UptimeRobot:** probadas el 2026-12-26 con
  *Send Test Notification* en el Heartbeat y en el monitor HTTP de producción;
  correo recibido.
- **Producción en uso:** 2 cuentas reales en `auth.users`/`public.usuarios`
  (login real y aislamiento entre ambas comprobados por el usuario); alta en
  producción verificada tras corregir el SMTP de Resend.

**Pendientes aceptados:**

- Ensayo de restauración con copia de **producción** y en un proyecto Supabase
  alojado (propuesto): **2027-03-22**; primer export mensual **2027-01-01**;
  próxima revisión de coste **2027-03-22**.
- Prueba de correo en Outlook; Safari/WebKit/iOS sin cobertura E2E.
- DPA de proveedores: pendiente de archivar/aceptar por el responsable.
