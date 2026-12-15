# ADR 001 — Arquitectura del MVP multiusuario

- **Estado:** aprobado (2026-12-10)
- **Fecha:** 2026-12-10
- **Enmienda:** 2026-12-14 (hosting: Cloudflare Workers con Workers Builds en lugar de Cloudflare Pages)
- **Spec:** `specs/001-mvp-multiusuario/spec.md` (aprobada)
- **Constitución:** `docs/constitution.md` (v2)
- **Decisores:** responsable del producto
- **Consulta:** ninguna cuenta creada ni proveedor contratado

> **Nota de enmienda (2026-12-14) — hosting:** `@astrojs/cloudflare` 14 con Astro 7 ya no soporta Cloudflare Pages. El build genera `dist/client`, `dist/server/entry.mjs` y `dist/server/wrangler.json` (Worker con assets). El hosting pasa a **Cloudflare Workers con Workers Builds** (integración Git), en la misma cuenta y con el mismo plan gratuito; el resto de la decisión no cambia. En el texto histórico de este documento, donde dice Pages léase Workers.

## 1. Contexto

El Diario de Estudio pasa de una app estática con `localStorage` a un producto privado multiusuario. Cada persona tendrá una cuenta, sus sesiones vivirán en un servidor y se sincronizarán entre dispositivos. Nadie más podrá verlas.

La arquitectura debe cumplir la spec aprobada y la constitución, no solo «funcionar»:

| Requisito | Qué exige |
|---|---|
| RF-1 a RF-5 | Registro, verificación de email, login, recuperación y sesión de 30 días desde el último uso. |
| RF-6 | Aislamiento por usuario en cada lectura y escritura, con RLS o equivalente. |
| RF-7 a RF-11 | Sesiones, racha, mapa, objetivo y sincronización con el servidor como fuente de verdad. |
| RF-12 | Sin offline: aviso, escritura bloqueada y sin cola. |
| RF-14 | Migración manual con script, `--dry-run` y `origen_id`. |
| RNF-3 | p95 de API < 500 ms y cálculos con 10 000 sesiones < 500 ms. |
| RNF-6 | Copia diaria, RPO ≤ 24 h, RTO ≤ 24 h y restauración trimestral. |
| RNF-13 | 0 €/mes más el dominio. |
| RNF-15 | RGPD, datos en la UE si es posible y derechos por solicitud. |

Además, el proyecto es didáctico: la solución debe poder entenderla alguien que empieza a programar y debe minimizar dependencias.

## 2. Criterios de decisión

Por orden de importancia:

1. **Aislamiento de datos.** Un fallo aquí es el riesgo más grave del producto.
2. **Coste real 0 €/mes.** No vale un plan gratuito que obligue a pagar al crecer un poco.
3. **Copias y restauración.** Una copia que no se restaura no cuenta.
4. **Sesión de 30 días y auth gestionada.** Sin contraseñas propias.
5. **Simplicidad y mantenibilidad.** Menos piezas y menos código propio sensible.
6. **UE y RGPD.** Región europea y acuerdo de tratamiento.
7. **Disponibilidad.** Evitar pausas por inactividad y arranques en frío frecuentes.
8. **Portabilidad.** Poder exportar los datos y cambiar de proveedor sin rehacer el producto.

## 3. Límites gratuitos relevantes (verificados el 2026-12-10)

Los planes gratuitos cambian. Esta tabla es la foto del día de la decisión y debe revisarse antes de crear cuentas.

| Proveedor | Lo relevante para este producto | Enlace |
|---|---|---|
| **Supabase Free** | Postgres 500 MB, 5 GB de salida, 50 000 MAU, 2 proyectos activos, pausa tras 1 semana de inactividad, sin copias automáticas (solo Pro), SMTP propio incluido, dominio de auth propio de pago (10 $/mes) y PITR de pago. | <https://supabase.com/pricing> · <https://supabase.com/docs/guides/platform/backups> |
| **Supabase Auth** | Sesiones indefinidas por defecto; los topes de duración e inactividad son de Pro. La cookie HttpOnly se puede gestionar con `@supabase/ssr`. | <https://supabase.com/docs/guides/auth/sessions> |
| **Cloudflare Workers/Pages Free** | 100 000 peticiones/día, 10 ms de CPU por petición, estáticos y dominio propio gratis. | <https://developers.cloudflare.com/workers/platform/limits/> |
| **Cloudflare D1 Free** | 500 MB por base de datos, 5 GB por cuenta, Time Travel de 7 días (PITR continuo) y jurisdicción UE al crear la base. | <https://developers.cloudflare.com/d1/platform/limits/> · <https://developers.cloudflare.com/d1/reference/time-travel/> |
| **Cloudflare R2 Free** | 10 GB-mes, 1 M operaciones A y 10 M B, salida gratis. | <https://developers.cloudflare.com/r2/pricing/> |
| **Clerk Hobby** | 50 000 MRU, dominio propio, email + contraseña, códigos y enlaces por email, pero **sesión fija de 7 días**; la duración personalizable es de Pro (25 $/mes). | <https://clerk.com/pricing> |
| **Neon Free** | Postgres 1 GB, 100 CU-horas, 6 h de PITR, 1 snapshot manual, 60 000 MAU de Managed Better Auth, sin pausa de proyecto, pero con scale-to-zero a los 5 min. | <https://neon.com/docs/introduction/plans> · <https://neon.com/docs/postgres/backup-restore/history-window> |
| **Resend Free** | 3 000 correos/mes, 100/día, 3 dominios y SMTP. | <https://resend.com/pricing> |

Conclusión de los límites: **ningún proveedor gratuito cumple sola y literalmente todo**. Supabase no trae copias ni sesión de 30 días configurables; Cloudflare D1 trae copias pero no RLS; Neon trae RLS y auth con sesión configurable, pero su PITR es de 6 h y su auth es más reciente. La decisión es qué carencia se compensa mejor sin pagar.

## 4. Opciones

### Opción A — Supabase + Astro en Cloudflare Pages + Resend + copia diaria a R2

**Idea:** usar Supabase como plataforma de datos y autenticación (Postgres, Auth y RLS) y desplegar el frontend con un pequeño servidor (BFF) en Cloudflare Pages para que el token viva en cookies HttpOnly. Resend envía los correos de auth y un trabajo diario guarda una copia cifrada en R2.

```
Navegador
  │  HTTPS, cookies HttpOnly
  ▼
Astro en Cloudflare Pages  ──►  Supabase (EU)
  │                               ├─ Auth (email + contraseña)
  │                               ├─ Postgres + RLS
  │                               └─ API/PostgREST
  ├──► Resend (SMTP de auth)
  └──► Cloudflare R2 (copias diarias)
```

**Piezas**

| Capa | Elección |
|---|---|
| Base de datos | Supabase Postgres, región UE, 500 MB |
| Autorización | RLS (`usuario_id = auth.uid()`) + constraints + triggers |
| Auth | Supabase Auth: alta, verificación, login, recuperación y cierre |
| Sesión | Cookies HttpOnly con `@supabase/ssr`; cookie deslizante de 30 días y limpieza de sesiones inactivas |
| Frontend | Astro + TypeScript, HTML-first, islas mínimas para el formulario y el mapa |
| Hosting | Cloudflare Workers con Workers Builds (integración Git; estáticos + endpoints de auth) |
| Correo | Resend por SMTP propio de Supabase |
| Copias | `pg_dump`/`supabase db dump` diario, cifrado con `age`, a un bucket privado de R2 |
| Monitorización | Comprobación sintética diaria (también evita la pausa) + alerta si no hay copia en 26 h |

**Cómo cumple lo difícil**

- **RF-3 (30 días):** Supabase Free no permite configurar la caducidad por inactividad (es Pro). Se aplica en la capa de servidor: cookie HttpOnly con `Max-Age` deslizante de 30 días, refresh token rotado y un trabajo nocturno que revoca sesiones sin uso durante 30 días. Es una mitigación propia, no una opción del plan.
- **RNF-6 (copias):** Supabase Free no hace copias. El trabajo diario las hace y las guarda fuera del proveedor; RPO 24 h. La restauración trimestral se ensaya en staging.
- **Pausa:** un proyecto Free se pausa tras una semana sin actividad. La comprobación sintética diaria (y el uso normal) lo mantiene activo; si se pausa, hay alerta y un runbook para reanudarlo.
- **Aislamiento:** RLS en todas las tablas y una matriz de pruebas con dos usuarios. El `usuario_id` del cliente se ignora.
- **Coste:** 0 €/mes con el volumen esperado. El dominio es el único gasto.

**Ventajas**

- RLS real en la base de datos, no solo en el código.
- Auth madura con verificación, recuperación y sesiones.
- Postgres estándar: los datos se pueden exportar y migrar.
- Dos proyectos Free permiten staging y producción; local con Supabase CLI.
- Región UE y ecosistema muy documentado.
- Menos código propio de autenticación que en una solución casera.

**Inconvenientes**

- Free no trae copias ni control de sesión: hay que añadir y mantener dos automatizaciones.
- La pausa por inactividad obliga a un ping y a un runbook.
- 500 MB de base y 5 GB de salida; suficiente para este producto, pero es un techo.
- El dominio propio de auth es de pago; los enlaces pueden usar el dominio de la app con `token_hash` y `redirectTo`.
- Dependencia de las APIs y del modelo de auth de Supabase.
- Astro y TypeScript añaden una curva de aprendizaje frente al HTML/JS actual.

**Coste esperado:** 0 €/mes + dominio (≈ 15 €/año). Resend, Cloudflare Workers y R2 dentro de sus planes gratuitos.

### Opción B — Cloudflare integral: Workers + D1 + Clerk + Resend

**Idea:** todo el producto vive en Cloudflare. Un Worker sirve la app y la API; D1 (SQLite) guarda los datos; Clerk gestiona el auth; Resend envía los correos. D1 tiene Time Travel de 7 días, así que las copias son nativas.

```
Navegador
  │  HTTPS, cookies de Clerk
  ▼
Worker / Pages  ──►  D1 (UE)  ──►  Time Travel 7 días
  │
  ├──► Clerk (auth)
  └──► Resend (correo)
```

**Ventajas**

- Copias nativas: Time Travel de 7 días, sin trabajo propio de dump.
- Sin pausa por inactividad.
- D1 se puede crear con jurisdicción UE.
- Todo el hosting, la base y las copias están en una sola plataforma.
- 100 000 peticiones/día gratis y dominio propio.
- Clerk Hobby incluye dominio propio y flujos de email.

**Inconvenientes y bloqueos**

- **RF-3:** Clerk Hobby tiene una **sesión fija de 7 días**; la duración personalizable exige Pro (25 $/mes). La spec pide 30 días desde el último uso. O se cambia la spec, o se paga, o se añade una capa de sesión propia. Ninguna es aceptable sin aprobación.
- **RF-6:** D1 no tiene RLS. La autorización sería código propio en cada consulta; el equivalente exigido por la constitución es posible, pero más frágil ante un `WHERE` olvidado.
- **RNF-3:** el plan Free de Workers limita a 10 ms de CPU por petición. Devolver 10 000 sesiones y serializarlas puede acercarse al límite.
- D1 es SQLite y tiene 500 MB por base; el límite de 2 MB por fila no afecta, pero el modelo y las migraciones son menos estándar que Postgres.
- Clerk guarda el auth fuera de la base; la residencia de datos y el DPA hay que verificarlos.
- Mayor dependencia de una sola plataforma.

**Coste esperado:** 0 €/mes si se acepta la sesión de 7 días; 25 $/mes si se quiere la de 30 días.

**Veredicto:** no se elige mientras RF-3 exija 30 días. Es la mejor opción si en el futuro se acepta una sesión de 7 días o se paga Clerk Pro.

### Opción C — Neon + Managed Better Auth + Astro/Next en Cloudflare o Netlify

**Idea:** Postgres gestionado en Neon con RLS y su auth gestionada basada en Better Auth. La app se despliega en Cloudflare Pages o Netlify y usa Resend para el correo. La copia diaria también va a R2.

```
Navegador
  │  HTTPS, cookie HttpOnly de Neon Auth
  ▼
Astro/Next en Cloudflare o Netlify  ──►  Neon (Postgres + Auth, UE)
  │                                         ├─ RLS con auth.uid()
  │                                         ├─ PITR 6 h
  │                                         └─ 1 snapshot manual
  ├──► Resend (SMTP)
  └──► R2 (copia diaria)
```

**Ventajas**

- Postgres con RLS y auth en la misma base (`neon_auth`), con cookie HttpOnly nativa.
- Sin pausa de proyecto; solo scale-to-zero.
- 10 ramas por proyecto: staging y producción pueden ser ramas, no proyectos.
- Sesión configurable en Better Auth (hay que confirmar el valor exacto de 30 días en el plan).
- 60 000 MAU gratis y región UE.
- Better Auth es un proyecto abierto y los datos de auth son tuyos.

**Inconvenientes**

- El PITR gratuito es de 6 h y solo hay 1 snapshot manual; sigue haciendo falta el dump diario para RPO 24 h.
- Scale-to-zero a los 5 min: el primer acceso tras un rato puede tardar más de 500 ms y afectar a RNF-3.
- Managed Better Auth es más reciente que Supabase Auth; menos casos reales y menos documentación de terceros.
- Integrar el JWT con RLS y el Data API exige más código propio que Supabase.
- 100 CU-horas/mes: si se mantiene la base caliente todo el mes, no llega; habrá arranques en frío.
- Más piezas móviles para un proyecto didáctico.

**Coste esperado:** 0 €/mes + dominio.

**Veredicto:** es la alternativa si la pausa de Supabase se considera inaceptable o si se prioriza la sesión nativa de 30 días sobre la madurez. No se elige ahora por la combinación de auth reciente, arranques en frío y mayor complejidad.

## 5. Comparación

| Criterio | A. Supabase | B. Cloudflare + Clerk | C. Neon + Neon Auth |
|---|---|---|---|
| RF-3: sesión 30 días | Sí, con cookie deslizante y limpieza propia | **No en Free** (7 días); Pro 25 $/mes | Sí, configurable (pendiente de verificar) |
| RNF-6: copia diaria | No nativa; dump diario propio | Sí, Time Travel 7 días | PITR 6 h + dump diario |
| RLS / aislamiento en BD | **Sí** | No; autorización en código | **Sí** |
| Pausa por inactividad | Sí, mitigable con ping | No | No |
| Arranque en frío | No habitual | No | Sí, scale-to-zero 5 min |
| Auth madura | **Sí** | Sí | Media (más reciente) |
| UE / RGPD | Región UE | D1 UE; Clerk a verificar | Región UE |
| Coste 0 €/mes | Sí | Solo con sesión de 7 días | Sí |
| Complejidad | Media | Media | Alta |
| Didáctica | Media (SQL/RLS) | Media (código explícito) | Alta (más piezas) |
| Portabilidad | Alta (Postgres) | Baja (D1/Clerk) | Alta (Postgres/Better Auth) |

## 6. Decisión

Se elige la **Opción A: Supabase (Postgres + Auth + RLS) con Astro en Cloudflare Pages, Resend para el correo y copias diarias cifradas en R2** (hosting en Cloudflare Workers con Workers Builds desde la enmienda del 2026-12-14).

El motivo principal es el aislamiento: RLS en la base de datos protege mejor que una autorización repartida por el código, y es el riesgo más grave del producto. Supabase también resuelve el auth con madurez, permite dos proyectos gratuitos (staging y producción) y deja los datos en Postgres estándar.

Las dos carencias del plan gratuito se asumen con controles explícitos, no se ignoran:

1. **Copias:** trabajo diario de `pg_dump` cifrado a R2, alerta si falta y restauración trimestral.
2. **Pausa:** comprobación sintética diaria que mantiene el proyecto activo y avisa si algo falla; runbook para reanudar.

La sesión de 30 días se implementa en la capa de servidor con cookie HttpOnly deslizante y revocación de sesiones inactivas. Queda documentado que el control nativo de inactividad de Supabase es de pago.

**Condición de revisión:** si Supabase cambia el plan gratuito, si la pausa no se puede evitar de forma fiable o si el trabajo de copia falla de manera repetida, se para y se reabre este ADR. La alternativa preferida en ese caso es la Opción C; la Opción B solo si se aprueba cambiar la sesión a 7 días o pagar Clerk Pro.

## 7. Consecuencias

### Positivas

- Aislamiento reforzado por RLS y pruebas de matriz.
- Auth gestionada sin contraseñas propias.
- Datos en Postgres, exportables y portables.
- Staging y producción separados sin coste.
- La lógica de fechas, rachas, mapa y objetivo sigue en el cliente y en funciones puras, como hoy.
- El código de negocio puede ser pequeño: Supabase hace auth y permisos; Astro sirve las páginas y endpoints.

### Negativas

- Hay que mantener un trabajo de copia y otro de monitorización; no son «gratis» en esfuerzo.
- El plan Free impone 500 MB, 5 GB de salida y una pausa que depende de un ping.
- La sesión de 30 días no es una opción nativa del plan; es código propio.
- Supabase Auth y sus APIs condicionan el auth; migrar exigiría trabajo.
- Astro y TypeScript son una curva nueva respecto a la app actual.

### Neutras

- El dominio propio de auth no se contrata; los enlaces usan el dominio de la app.
- No se usa Realtime, Storage ni Edge Functions: solo Postgres, Auth y la API.
- El frontend puede empezar con islas y ampliarse después; la lógica pura se porta tal cual.

## 8. Diseño de la opción elegida

### 8.1 Componentes y responsabilidades

| Componente | Responsabilidad |
|---|---|
| `web/` (Astro) | Páginas, formularios, estado de carga/error, mapa y cálculo local con «hoy». |
| Endpoints de Astro | Login, logout, refresco de sesión, verificación y recuperación; cookies HttpOnly. |
| Supabase Auth | Alta, verificación, login, recuperación y sesiones. |
| Postgres + RLS | Datos, constraints, `creadoEn`/`actualizadoEn` y autorización por fila. |
| Resend | Entrega de correos de verificación y recuperación. |
| GitHub Actions | Copia diaria cifrada y comprobación de que existe. |
| Cloudflare R2 | Almacén privado de copias con ciclo de vida. |
| Monitor sintético | Disponibilidad y keep-alive del proyecto Free. |

### 8.2 Datos y autorización

- `usuarios.id` es el mismo `id` de `auth.users`; se sincroniza con un trigger al crear o actualizar la cuenta.
- `sesiones_estudio.usuario_id` referencia `usuarios.id` con `on delete cascade`.
- `objetivos.usuario_id` es clave primaria y referencia `usuarios.id`.
- RLS activo en las tres tablas. Política base: `usuario_id = auth.uid()` para `select`, `insert`, `update` y `delete`.
- El cliente nunca envía `usuario_id` ni `creadoEn`/`actualizadoEn`; los pone el servidor.
- El `id` de la sesión lo genera el cliente (UUID) para que reintentar no duplique; la clave primaria lo garantiza.
- `origen_id` es nullable y único por usuario para la migración.
- El objetivo es una fila por usuario; quitarlo borra la fila.
- La API usa la clave publicable y la sesión del usuario. La clave de servicio solo se usa en local para el script de migración y en el trabajo de copia; nunca en el navegador.

### 8.3 Sesión y cookies

- Login con Supabase Auth en el servidor (PKCE) y cookies `HttpOnly`, `Secure` y `SameSite=Lax`.
- La cookie de sesión se renueva al usarla y tiene un máximo de 30 días.
- Un trabajo nocturno revoca las sesiones sin uso durante 30 días.
- Al cambiar la contraseña se revocan las demás sesiones.
- El token nunca se guarda en `localStorage`.

### 8.4 Copias y restauración

- **Diaria:** GitHub Actions a las 03:00 UTC ejecuta `supabase db dump` (o `pg_dump`), cifra con `age` y sube a un bucket privado de R2 con nombre `AAAA-MM-DD.sql.age`.
- **Retención:** ciclo de vida de 90 días en R2; el export manual mensual se descarga y se guarda fuera del proveedor.
- **RPO:** 24 h. **RTO:** 24 h.
- **Verificación:** alerta si no hay objeto nuevo en 26 h; prueba de restauración trimestral en staging con fecha y resultado.
- **Privacidad:** el volcado contiene datos personales; se cifra antes de salir del runner, el bucket es privado, no se registra su contenido y se borra el temporal.
- **Limitación:** GitHub Actions puede desactivar los workflows programados tras 60 días sin actividad en el repositorio; la alerta de copia lo detecta.

### 8.5 Disponibilidad y pausa

- Monitor sintético cada 5 minutos contra un endpoint de salud propio (o un `HEAD` a Supabase) con alerta por correo.
- Una petición diaria mantiene el proyecto Free fuera de la ventana de pausa de 7 días.
- Runbook: cómo reanudar el proyecto, comprobar la copia más reciente y avisar a los usuarios.
- No se promete el 99,5 % del RNF-5 como garantía: es un objetivo, y el plan Free no tiene SLA.

### 8.6 Correo

- Resend como SMTP propio de Supabase.
- Remitente `no-reply@auth.<dominio>` con SPF, DKIM y DMARC.
- Plantillas en español; enlace de verificación de 24 h y de recuperación de 1 h.
- Límite de Resend Free: 100 correos/día; suficiente para el volumen esperado. Si se supera, se para y se revisa.
- El alta con email ya registrado devuelve la misma respuesta y no revela si existe; se valida en el plan.

### 8.7 Entornos

| Entorno | Dónde | Datos |
|---|---|---|
| Local | Supabase CLI + Docker, Astro en local | Ficticios |
| Staging | Proyecto Supabase `staging` + preview de Cloudflare Workers (rama `staging`, Workers Builds) | Ficticios, nunca copia de producción |
| Producción | Proyecto Supabase `prod` + Cloudflare Workers (rama `main`, `estudiaza.win`) | Reales |

Secretos separados por entorno y fuera del repositorio. Solo existe un `.env.example` sin valores.

### 8.8 Migración

- `scripts/importar.js --email ... --archivo ... --dry-run` usa la clave de servicio en local.
- Valida, informa y no escribe en `--dry-run`.
- Importa solo en la cuenta verificada indicada, guarda `origen_id` y es idempotente.
- El archivo es dato personal: no se commitea, no se loguea y se borra tras importar.
- El autoimport desde la app queda para v1.1.

### 8.9 Estructura propuesta del repositorio

```
web/                       Astro: páginas, componentes y endpoints
  src/lib/fechas.js        lógica pura portada (hoy como parámetro)
  src/lib/sesiones.js      validación y cálculos
  src/pages/               diario, login, alta, recuperación
supabase/
  migrations/              esquema versionado
  policies/                RLS y triggers
scripts/
  importar.js              migración manual con --dry-run
  exportar.js              export auxiliar de la app antigua
tests/                     unitarios, contrato, integración y autorización
docs/runbooks/             copia, restauración, pausa y migración
.github/workflows/         copia diaria y comprobación
```

La estructura exacta se confirma en el `plan.md`; aquí solo fija las fronteras.

## 9. Riesgos y mitigaciones

| Riesgo | Impacto | Mitigación |
|---|---|---|
| El proyecto Free se pausa por inactividad. | No hay servicio. | Ping diario, monitor cada 5 min, alerta y runbook. |
| La copia diaria falla o no se prueba. | Pérdida de historial. | Alerta si no hay objeto en 26 h y restauración trimestral. |
| RLS mal configurado. | Acceso cruzado. | Políticas por tabla, `usuario_id` obligatorio y matriz de autorización con dos usuarios. |
| La sesión de 30 días se implementa mal. | Sesión eterna o cierre inesperado. | Cookie deslizante, revocación nocturna y tests de expiración. |
| Free tier cambia. | Sube el coste o desaparece una función. | Revisión trimestral y condición de revisión del ADR. |
| Correos de auth caen en spam. | No se puede verificar o recuperar. | SPF/DKIM/DMARC, remitente propio y prueba en Gmail/Outlook. |
| 10 ms de CPU en Cloudflare Workers. | Errores en peticiones grandes. | Shell estático, cálculos en cliente y API que solo devuelve JSON. |
| Dependencia de Supabase Auth. | Migración costosa. | Datos en Postgres y capa de auth aislada tras los endpoints propios. |
| Astro/TS frena al principiante. | Menos mantenible. | Islas mínimas, lógica pura en JS documentado y guía en el plan. |

## 10. Validación de la decisión

Antes de dar la arquitectura por buena:

- [ ] Dos usuarios de prueba no pueden leer ni escribir datos del otro (matriz completa).
- [ ] La sesión caduca a los 30 días de inactividad y se renueva al usarla.
- [ ] La cookie es `HttpOnly`, `Secure` y `SameSite`; el token no aparece en `localStorage`.
- [ ] Una copia diaria se genera, se cifra, se sube y se restaura en staging.
- [ ] La alerta de copia ausente funciona.
- [ ] El proyecto se mantiene activo tras 8 días sin uso real.
- [ ] El alta con email existente no revela si existe.
- [ ] La API responde por debajo de 500 ms con 10 000 sesiones y los cálculos no bloquean.
- [ ] El coste mensual real es 0 € además del dominio.
- [ ] Los enlaces de verificación y recuperación llegan y caducan como dice la spec.

## 11. Cuándo revisar este ADR

- Supabase cambia el plan Free, la pausa o las copias.
- El ping o la copia fallan más de una vez en un trimestre.
- Se necesita más de 500 MB, más de 5 GB de salida o más de 50 000 MAU.
- Se decide pagar por comodidad (Pro) o por una función concreta.
- Se quiere una sesión nativa de 30 días sin código propio (Opción C).
- Se acepta una sesión de 7 días o se paga Clerk Pro (Opción B).

## 12. Aprobación

- [x] El responsable aprueba la Opción A (2026-12-10).
- [ ] Se confirma el dominio exacto y la región de Supabase.
- [x] Se confirma Astro + TypeScript como framework del frontend.
- [ ] Se autoriza crear las cuentas gratuitas de Supabase, Cloudflare y Resend.
- [x] Se actualizan `AGENTS.md` y `MEMORY.md` con el stack aprobado.
- [x] Se redactan `plan.md` y `tasks.md` de la spec 001 (pendientes de aprobación).

## Referencias

- Spec 001: `specs/001-mvp-multiusuario/spec.md`
- Constitución: `docs/constitution.md`
- Product brief: `docs/product-brief.md`
- Supabase Backups: <https://supabase.com/docs/guides/platform/backups>
- Supabase Sessions: <https://supabase.com/docs/guides/auth/sessions>
- Supabase SMTP: <https://supabase.com/docs/guides/auth/auth-smtp>
- Cloudflare D1 Time Travel: <https://developers.cloudflare.com/d1/reference/time-travel/>
- Cloudflare Workers Limits: <https://developers.cloudflare.com/workers/platform/limits/>
- Cloudflare Workers Builds (integración Git): <https://developers.cloudflare.com/workers/ci-cd/builds/>
- Cloudflare R2 Pricing: <https://developers.cloudflare.com/r2/pricing/>
- Clerk Pricing: <https://clerk.com/pricing>
- Neon Plans: <https://neon.com/docs/introduction/plans>
- Neon Auth: <https://neon.com/docs/auth/overview>
- Resend Pricing: <https://resend.com/pricing>
