# Spec 002 — Seguridad de autenticación y accesos

Estado: **aprobada el 2026-12-29** e implementada y verificada en producción el 2026-12-30.

## 1. Problema

La revisión posterior al MVP encontró que había que reforzar:

- las condiciones para cambiar la contraseña y la caducidad de los enlaces de correo;
- el alcance del cierre de sesión y el borrado de sus cookies;
- las direcciones en las que responde la app;
- las credenciales de las cuentas de prueba de staging;
- el control del envío de correos;
- las reglas de longitud de la contraseña.

RLS se probó aparte y no cambia.

## 2. Requisitos

**S1. Cambio de contraseña.** Solo se puede cambiar desde la sesión creada por un enlace de recuperación válido. El permiso vive en el servidor, va ligado a esa sesión y a ese usuario, caduca a los 15 minutos y se gasta al guardar.

- Sesión normal → 403 y la contraseña no cambia.
- Permiso caducado, ya usado o de otra sesión → 403.

**S2. Caducidad del enlace.** Un enlace de recuperación de más de 1 h no inicia sesión, sea cual sea el `type` de la URL. Solo se aceptan `email`, `signup` y `recovery`.

- Los enlaces de confirmación de alta siguen valiendo 24 h (RF-2).

**S3. Cierre de sesión.** Cerrar sesión revoca solo la sesión actual. Cambiar la contraseña sigue revocando las demás (RF-5).

- Con dos dispositivos, al salir en uno el otro sigue dentro.
- Una sesión revocada recibe 401 en la siguiente petición.

**S4. Una sola puerta.** La app solo responde en `estudiaza.win` y `staging.estudiaza.win`.

**S5. Staging.** Las contraseñas del repositorio no abren sesión en staging. En local siguen funcionando.

**S6. Abuso de correo.**

- Recuperación y reenvío: además de los límites anteriores, 10 por hora e IP.
- Tope diario: 40 correos para alta y reenvío y 40 para recuperación, por debajo de los 100 diarios del plan de correo.
- Si el contador de límites falla, estos tres endpoints no envían correo.
- El mensaje no revela si la cuenta existe.

**S7. Cookies.** Al cerrar sesión, las cookies se expiran de verdad (`Max-Age=0`).

**S8. Contraseñas.** Mínimo 8 caracteres en todos los entornos y máximo 72 bytes al crearlas o cambiarlas. El inicio de sesión de las cuentas existentes no cambia.

## 3. Cambios respecto a la spec 001

- RF-4: el límite de recuperación suma IP y tope diario (S6).
- RNF-4: nuevos límites (S6).
- Regla de contraseña: de 8–128 caracteres a mínimo 8 y máximo 72 bytes (S8).
- S3 no cambia la spec: corrige un incumplimiento de RF-3.

## 4. Decisiones tomadas

- El alta de cuentas sigue abierta, con los topes de S6.
- Se acepta el máximo de 72 bytes: es lo que usa el proveedor de autenticación.

## 5. Límites conocidos

- Los límites de intentos y de correo pueden retrasar a un usuario legítimo.
- Cerrar sesiones o cambiar la contraseña es la forma de cortar un acceso no deseado.
