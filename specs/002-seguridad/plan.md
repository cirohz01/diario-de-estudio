# Plan 002 — Seguridad de autenticación y accesos

Estado: **aprobado el 2026-12-29**; las 9 tareas completadas el 2026-12-30. Spec: [`spec.md`](spec.md).

## 1. Diseño

**S1 — permiso en la base de datos.** Migración `0006`: tabla `permisos_recuperacion` (`session_id` clave primaria, `usuario_id` con borrado en cascada, `caduca_en`). RLS activada, sin permisos para `anon` ni `authenticated`; solo `service_role`.

- `verificar.ts`: tras un enlace de recuperación válido, inserta la fila.
- `restablecer.ts`: obtiene `session_id` del token verificado (`getClaims`), exige fila vigente, cambia la contraseña y borra la fila. Si la contraseña se rechaza, el permiso sigue vivo para reintentar.
- La limpieza diaria borra las filas caducadas.
- Por qué no una cookie firmada: exigiría otro secreto y no se podría gastar una sola vez.

**S2 — no fiarse de `type`.** Para `email` y `signup`, aceptar solo la primera confirmación de la cuenta; para `recovery`, la regla de 1 h. `recuperar.ts` anota la hora solo si el envío tuvo éxito.

**S3, S7.** `logout.ts` cierra con alcance `local`; `servidor.ts` respeta `maxAge: 0`.

**S4.** `wrangler.jsonc`: `workers_dev: false` y `preview_urls: false` en ambos entornos.

**S5.** Contraseñas propias para las cuentas de staging; las pruebas remotas las leen de variables de entorno. El seed local no cambia.

**S6.** Reutiliza `consumir_limite`; sin tablas nuevas.

**S8.** `validacion.ts` (bytes, no caracteres), textos de las pantallas y `config.jsonc`.

**Ajustes del proveedor.** Exigir reautenticación y contraseña actual al cambiarla, probando antes en staging que la recuperación sigue funcionando. Referencia, consultada el 2026-12-30: <https://supabase.com/docs/guides/auth/password-security>

## 2. Tareas

| # | Tarea | Hecho cuando |
|---|---|---|
| 1 | Pruebas negativas en `tests/e2e/seguridad-auth.spec.js` | Fallan por el motivo esperado |
| 2 | S1 | Pruebas de S1 y de RLS de la tabla nueva en verde |
| 3 | S2 | Enlaces de 2 h rechazados con los tres `type`; el alta funciona |
| 4 | S3 y S7 | Dos sesiones independientes; `Max-Age=0` al salir |
| 5 | S6 | Superar cada tope no llama a Auth |
| 6 | S8 | Pruebas de límite con caracteres de varios bytes |
| 7 | S4 | `workers.dev` no responde; los dos dominios sí |
| 8 | S5 | Las contraseñas del repositorio dan 401 en staging |
| 9 | Verificación y cierre | Pruebas en verde y ajustes del proveedor revisados |

## 3. Despliegue

Primero la migración `0006` y después el código, en staging y luego en producción, comprobando una recuperación con correo real en cada entorno.

Vuelta atrás: revertir el commit; la tabla puede quedarse sin uso.

## 4. Verificación (2026-12-30)

- En local: 240 pruebas unitarias, 59 de API y 34 E2E (la remota, omitida); `astro check` sin errores y `npm audit` sin vulnerabilidades.
- En los dos entornos: sin migraciones pendientes; `/api/salud` 200, `/api/diario` 401 sin sesión y `workers.dev` 404.
- Staging: las contraseñas del repositorio dan 401; con la reautenticación y la contraseña actual activadas, la recuperación funciona.
- Producción: los dos ajustes activados y la recuperación probada.
