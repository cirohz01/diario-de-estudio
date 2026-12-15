# Constitución — Diario de Estudio

- **Versión:** 2 — multiusuario
- **Fecha:** 2026-12-10
- **Ámbito:** producto con dominio propio, backend, autenticación y base de datos.
- **Sustituye a:** la constitución v1 de la app estática (`file://`, localStorage). Las specs `900-heat-map` y `901-objetivo-semanal` se conservan como referencia funcional; sus reglas de fechas, rachas y cálculos siguen vigentes.

Principios innegociables. Toda spec, plan y tarea debe cumplirlos. Ante un conflicto, se para y se pregunta.

## 1. La spec manda

- Nada se implementa si no está en la spec activa y aprobada.
- El flujo es SDD: spec → clarificación → plan y tareas → implementación → validación.
- Las dudas se resuelven con el usuario, no por cuenta propia.
- Un cambio de requisitos actualiza primero la spec y se aprueba antes de tocar código.

## 2. Seguridad por defecto

- La autenticación se delega en un proveedor; no se almacenan contraseñas propias.
- El servidor no confía en el cliente: el usuario se deriva del token verificado, nunca de un `usuario_id` del cuerpo o de la URL.
- Toda lectura y escritura se autoriza por recurso. Un usuario solo accede a sus datos, también en la base de datos (RLS o equivalente).
- Validación doble: en el cliente por comodidad y en el servidor como autoridad.
- HTTPS obligatorio. Cookies de sesión `HttpOnly`, `Secure` y `SameSite`. El token nunca se guarda en `localStorage`.
- Límite de peticiones en registro, login, recuperación y escritura.
- Secretos solo en variables de entorno del proveedor. Nunca en el repositorio, en el cliente ni en los logs.
- Dependencias mínimas, con versión fijada y auditadas. Nada de scripts de terceros en la página.
- Cabeceras de seguridad: CSP, HSTS, `X-Content-Type-Options` y `Referrer-Policy`.
- Los mensajes de error no revelan si un email existe.

## 3. Privacidad por diseño y por defecto

- Solo se recogen los datos necesarios: email, sesiones de estudio y objetivo semanal.
- Los datos son del usuario: puede solicitar acceso, rectificación, supresión y portabilidad por el canal de contacto publicado. Las solicitudes se atienden en ≤ 30 días.
- Nada de analítica de terceros, píxeles, publicidad ni venta de datos en la v1.
- Los logs no contienen datos personales ni el contenido de las sesiones.
- Los archivos de migración se tratan como datos personales: no se guardan en el repositorio, no se registran en logs y se eliminan tras importarlos.
- Retención: datos mientras la cuenta exista; logs técnicos ≤ 30 días; copias según la sección 8.
- Cuando se atiende una supresión, se eliminan los datos personales en ≤ 30 días, incluida la copia vigente al expirar.
- Proveedores con acuerdo de tratamiento de datos y, si es posible, alojamiento en la UE.
- Se publican aviso legal y política de privacidad claros, en español.

## 4. Datos y fechas

- La `fecha` de una sesión es la fecha local del usuario en formato `AAAA-MM-DD`; no se convierte a UTC.
- Prohibido `toISOString()`, `Date.UTC` y `new Date("AAAA-MM-DD")` para la fecha de sesión.
- Los instantes (`creadoEn`, `actualizadoEn`, expiración) se guardan en UTC.
- «Hoy», la racha, la semana, el mes y el mapa se calculan con la fecha local del dispositivo.
- Integridad: claves foráneas, `usuario_id` obligatorio y borrado en cascada si se elimina una cuenta desde el proveedor.
- Las sesiones migradas conservan un `origen_id` único por usuario para que la importación sea idempotente.
- Migraciones versionadas y hacia delante. Antes de una migración destructiva, exportación verificada.
- Nunca se pierde una sesión del usuario por un cambio de esquema.
- Varias sesiones el mismo día cuentan como un día para racha, mapa y mes; los minutos suman.

## 5. Tests como puerta

- Sin tests en verde no se avanza ni se da una tarea por hecha.
- Unidad: lógica pura con `node --test`, «hoy» como parámetro, sin red ni base de datos.
- Contrato e integración: API contra una base de datos local, con datos de prueba.
- Autorización: matriz que demuestra que un usuario no puede leer ni escribir datos de otro.
- Seguridad: validación de entrada, límites de peticiones, CSRF y sesión caducada.
- E2E: registro → sesión → racha → mapa → objetivo → cierre, en staging.
- Migración: el procedimiento manual se prueba con `--dry-run` y contra una base de datos local antes de usarse en producción.
- Cada RF tiene al menos una prueba automatizada y cada caso límite, una prueba o una verificación documentada.

## 6. Simplicidad y dependencias

- Se elige la solución más simple que cumpla la spec.
- Cada dependencia se justifica en el plan; se prefiere lo estándar y lo mantenido.
- Versiones fijadas y actualizaciones revisadas.
- Código y textos en español, con nombres descriptivos. Los identificadores existentes en inglés se conservan hasta una tarea específica.
- La interfaz debe poder entenderla alguien que empieza a programar.

## 7. Despliegue y cambios

- Entornos: local, staging y producción, con datos y secretos separados.
- Staging usa datos ficticios; nunca copias de producción con datos personales.
- CI en cada cambio: tests, auditoría de dependencias y comprobaciones de estilo. Producción se despliega tras aprobación manual.
- Migraciones automáticas y reproducibles; plan de vuelta atrás documentado.
- Cambios de esquema compatibles primero (expandir y contraer) para no romper la versión desplegada.
- Un despliegue fallido se revierte; no se corrige a mano en producción sin registro.

## 8. Copias y restauración

- Copia automática diaria de la base de datos, con la retención que permita el plan gratuito elegido.
- Exportación manual mensual, guardada fuera del proveedor, para cubrir 30 días.
- RPO ≤ 24 h y RTO ≤ 24 h.
- Restauración probada en staging cada trimestre y documentada con fecha y resultado.
- Una copia que no se ha restaurado nunca no cuenta como copia.

## 9. Accesibilidad, idioma y diseño

- Interfaz en español; fechas y números con formato local.
- WCAG 2.2 AA: teclado, foco visible, contraste, nombres accesibles y mensajes anunciados.
- Responsive de 320 px a escritorio y usable con zoom al 200 %.
- La información no depende solo del color.
- El diseño mantiene el carácter de «hoja de cuaderno» y no añade adornos que compitan con los datos.

## 10. Observabilidad y coste

- Registros estructurados con identificador de petición y sin PII.
- Seguimiento de errores con muestras y alertas básicas; comprobación de disponibilidad externa.
- Métricas de producto agregadas y anónimas, calculadas por nosotros.
- Presupuesto: 0 €/mes más el dominio. Si un requisito exige un plan de pago, se para y se pregunta.
