# Runbook — Despliegue previsto (T10)

> **Estado (2026-12-14): T10 en curso.** Repo en GitHub con push en `main`,
> dominio `estudiaza.win` en Cloudflare y proyecto Supabase `staging`
> (`ejnvrfwhtewkfijveiap`, Fráncfort) con las migraciones `0001`–`0004`
> aplicadas, RLS y `pg_cron` verificados. No hay `prod`, Cloudflare Pages,
> Resend, R2, healthchecks.io ni UptimeRobot todavía. Lo que sigue es el plan
> completo; lo pendiente se anota en `specs/001-mvp-multiusuario/tasks.md`.

Objetivo: producción en el dominio propio, con staging separado, copias
activas y alertas probadas, sin pagar nada aparte del dominio (RNF-13).

---

## Entornos

| Entorno | App | Base | Datos |
|---|---|---|---|
| Local | `astro dev` | Supabase CLI + Docker | Ficticios (`seed.sql`) |
| Staging | Preview de Cloudflare Pages | Proyecto Supabase `staging` (UE) | Ficticios |
| Producción | Cloudflare Pages | Proyecto Supabase `prod` (UE) | Reales |

- Staging **nunca** recibe una copia de producción.
- Producción se despliega tras aprobación manual.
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
5. **Cloudflare Pages**:
   - Conectar el repositorio.
   - Build: `npm run build`; salida: `dist`; Node 24.
   - Preview de staging automática y producción con **aprobación manual**.
   - Variables por entorno (nunca en el repositorio).
6. **Resend**:
   - Configurar SMTP en Supabase Auth (staging y prod).
   - Remitente `no-reply@auth.<dominio>`.
   - SPF, DKIM y DMARC en Cloudflare DNS.
   - Probar verificación y recuperación en Gmail y Outlook.
7. **Copias y alertas**:
   - Crear bucket privado en R2 y ciclo de vida de 90 días.
   - Crear los secretos de `backup.yml` y `monitor.yml` (ver `copias.md`).
   - Crear el check de healthchecks.io (26 h) y el monitor de UptimeRobot
     cada 5 minutos apuntando a `/api/salud`.
   - Lanzar el workflow a mano y comprobar que sube la copia del día.
8. **Ensayo de restauración en staging** y registro trimestral
   (ver `restauracion.md`). Sin este paso, T10 no se cierra.
9. **Pruebas finales**: E2E de T9 en staging, accesibilidad, límites y
   `/api/salud` caído → alerta.
10. **Paso a producción** con la lista de comprobación.

---

## Variables y secretos

### Cloudflare Pages (por entorno)

| Variable | Uso |
|---|---|
| `SUPABASE_URL` | URL del proyecto Supabase. |
| `SUPABASE_ANON_KEY` | Clave pública para el navegador. |
| `SUPABASE_SERVICE_ROLE_KEY` | Solo servidor: límites y migración. |
| `APP_URL` | URL pública, sin barra final. |
| `RESEND_API_KEY` | Solo si la app la usa; el correo de Auth va por SMTP. |

Las variables se declaran con `envField` en `astro.config.mjs` y se leen desde
`astro:env/server` en local; en Cloudflare se definen en el proyecto.

### GitHub Actions

`SUPABASE_DB_URL`, `AGE_RECIPIENT`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`,
`R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `HEALTHCHECKS_URL` y `SALUD_URL`. Ninguno
se escribe en el YAML ni en la documentación.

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

## Lista de comprobación antes de producción

- [ ] Staging y prod en la UE, con RLS verificada en ambos.
- [ ] Migraciones aplicadas y `api.max_rows = 100000`.
- [ ] Variables y secretos creados por entorno; nada en el repositorio.
- [ ] Bucket R2 privado, ciclo de vida de 90 días y copia del día subida.
- [ ] healthchecks.io y UptimeRobot creados y probados.
- [ ] `/api/salud` responde 200 y una caída simulada dispara la alerta.
- [ ] Restauración en staging completada y anotada.
- [ ] E2E, accesibilidad y límites en verde (T9). El E2E se apunta a staging
      con `BASE_URL=https://<staging> npm run test:e2e` (no arranca servidor).
- [ ] SPF, DKIM y DMARC correctos; correos probados en Gmail y Outlook.
- [ ] Export manual mensual recordado y primer registro anotado.
- [ ] Aprobación manual para el despliegue de producción.

---

## Rollback

1. **App:** en Cloudflare Pages, volver a la implementación anterior desde el
   historial. No requiere tocar la base.
2. **Base de datos:** si una migración rompe producción, se restaura la copia
   anterior en un proyecto nuevo y se repunta la app, o se aplica una
   migración correctiva. **No** se restaura una copia encima de producción sin
   aprobación y sin haber probado antes en staging.
3. **Auth/correo:** si Resend falla, revisar DNS y el SMTP de Supabase; los
   enlaces de verificación y recuperación caducan, así que se reenvían.
4. **Incidencias:** anotar fecha, causa, duración y datos afectados. Si hay
   pérdida de datos, seguir `restauracion.md`.

---

## Enlaces

- Copias: [`copias.md`](copias.md)
- Restauración: [`restauracion.md`](restauracion.md)
- Pausa: [`pausa.md`](pausa.md)
- Migración: [`migracion.md`](migracion.md)
