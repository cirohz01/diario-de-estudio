# Product Brief — Diario de Estudio multiusuario

- **Estado:** aprobado
- **Fecha:** 2026-12-10
- **Aprobado:** 2026-12-10
- **Spec:** `specs/001-mvp-multiusuario/spec.md`
- **Constitución:** `docs/constitution.md`

## 1. Resumen

Diario de Estudio pasa de ser una web local de un solo navegador a un producto personal multiusuario con dominio propio. Cada persona tendrá su cuenta, sus sesiones sincronizadas entre dispositivos y su racha, sin que nadie más vea sus datos. El producto sigue siendo íntimo y sencillo: registrar qué se estudió, cuánto y mantener la constancia. No es una red social ni una herramienta de equipo.

## 2. Problema

Hoy las sesiones viven en `localStorage`. Si el usuario cambia de dispositivo, limpia el navegador o quiere consultar desde el móvil, no tiene sus datos. Tampoco hay copia, cuenta ni forma de recuperar nada. Eso limita el uso real a un único ordenador y hace frágil algo que debería durar años.

## 3. Usuario

### Persona principal

**Estudiante constante.** Estudia por su cuenta (oposiciones, universidad, idiomas) y quiere ver su progreso sin llevar una hoja de cálculo. Usa el móvil y el ordenador, valora la sencillez y no quiere compartir sus datos con nadie.

### Personas secundarias

- **Estudiante que vuelve:** retoma después de días o semanas y necesita que la racha y el historial sigan ahí.
- **Usuario de móvil:** registra una sesión en menos de un minuto y consulta la racha con una mano.
- **Usuario con lector de pantalla o teclado:** necesita que todo sea comprensible sin depender del color ni del ratón.
- **Persona celosa de su privacidad:** quiere saber qué se guarda y poder solicitar acceso o supresión de sus datos.
- **Responsable del producto (tú):** necesita desplegar, copiar y restaurar sin ser experto en infraestructura.

## 4. Propuesta de valor

- **Tus sesiones, en cualquier dispositivo.** Una cuenta y los mismos datos en el móvil y el ordenador.
- **Sin ruido.** Solo lo que ya funciona: sesiones, racha, semana, mes, mapa y objetivo.
- **Privado por defecto.** Sin anuncios, sin analítica de terceros y con derechos de acceso y supresión por solicitud.
- **Barato y mantenible.** 0 €/mes más el dominio, con un stack pequeño y documentado.

## 5. MVP

| Prioridad | Incluido en la v1 |
|---|---|
| **Debe** | Registro con email y contraseña, verificación de email, login, recuperación de contraseña y cierre de sesión. |
| **Debe** | Aislamiento estricto: cada usuario solo ve y modifica sus datos. |
| **Debe** | Registrar sesiones (fecha, tema, minutos), listarlas y calcular racha actual, mejor racha, minutos de la semana y días del mes. |
| **Debe** | Mapa de calor de 52 semanas y objetivo semanal, con la misma lógica que la app actual. |
| **Debe** | Sincronización entre dispositivos con el servidor como fuente de verdad; sin offline. |
| **Debe** | Migración manual asistida de usuarios existentes: script con `--dry-run`, runbook y `origen_id`; sin UI ni endpoint público. |
| **Debe** | Estados de carga, vacío y error en español; accesible y usable a 320 px. |
| **No en v1** | Autoimport desde la app, editar o borrar sesiones individuales, exportar datos o borrar la cuenta desde la app, funciones sociales, offline, PWA, notificaciones, 2FA, cambiar de email, modo oscuro. |

## 6. Fuera de alcance

- Red social, perfiles públicos, grupos, ranking o compartir progreso.
- Aplicaciones nativas, PWA instalable o funcionamiento sin conexión.
- Importación automática desde la app de las sesiones guardadas hoy en el navegador (v1.1); en v1 solo existe la migración manual asistida.
- Exportar los datos o borrar la cuenta desde la app; se atienden por solicitud al correo de contacto.
- Editar o borrar sesiones individuales.
- Objetivos por materia, historial de objetivos o comparación entre semanas.
- Notificaciones, recordatorios, insignias o correos de motivación.
- Pagos, planes premium o publicidad.
- Panel de administración más allá de las herramientas del proveedor.
- Varios idiomas; la interfaz será solo en español.

## 7. Métricas

| Métrica | Objetivo v1 | Cómo se mide |
|---|---|---|
| **Estrella:** constancia | ≥ 60 % de las cuentas nuevas registran al menos 3 días distintos en su primera semana. | Agregado anónimo de sesiones por cuenta y fecha. |
| Activación | ≥ 60 % registra su primera sesión en las 24 h siguientes a verificar el email. | Evento de alta y primera sesión. |
| Retención | ≥ 25 % de las cuentas activas vuelven en la semana 4. | Cohortes semanales anónimas. |
| Fiabilidad | < 1 % de respuestas 5xx y p95 de API < 500 ms. | Logs y monitorización. |
| Privacidad | 0 incidentes de acceso cruzado y 100 % de solicitudes de derechos atendidas en ≤ 30 días. | Revisión de autorización y registro de solicitudes. |
| Copias | 4 de 4 restauraciones trimestrales correctas. | Registro de cada ensayo en staging. |
| Coste | ≤ 15 €/año de dominio y 0 €/mes de infraestructura. | Facturas del proveedor. |

Las métricas de producto se calculan de forma agregada y anónima. No se instala analítica de terceros.

## 8. Decisiones cerradas

| Tema | Decisión |
|---|---|
| Alcance v1 | Paridad estricta con la app actual, por usuario; sin importación desde la app, sin funciones sociales y sin añadidos de producto. |
| Migración | Manual y asistida en v1 (script + runbook); autoimport en v1.1. |
| Offline | No. Sin conexión se avisa y no se permite escribir. |
| Autenticación | Gestionada por un proveedor (email + contraseña, verificación y recuperación delegadas). |
| Conflictos | Gana la última escritura, con `actualizadoEn` del servidor. |
| Copias | Diaria con la retención del plan gratuito, export manual mensual y restauración trimestral. |
| Dominio | Dominio propio sobre una plataforma integrada. |
| Entornos | Local, staging y producción, con datos y secretos separados. |
| Presupuesto | 0 €/mes más el dominio; si algo exige pago, se para y se pregunta. |
| Privacidad | Derechos por el correo de contacto, en ≤ 30 días; sin exportación ni borrado desde la app en v1. |
| Legado | Specs antiguas en `specs/900-heat-map/` y `specs/901-objetivo-semanal/`. |

## 9. Supuestos

- El proveedor elegido permite auth por email, base de datos relacional y despliegue del frontend; las copias se resuelven con un trabajo propio dentro del coste 0 €.
- El volumen esperado es pequeño (decenas o cientos de cuentas) y no exige escalado horizontal.
- Los usuarios existentes con datos previos son pocos y pueden obtener su JSON con el runbook o con ayuda del responsable.
- El usuario acepta que, sin conexión, no puede registrar sesiones.
- La fecha de cada sesión la decide el usuario y corresponde a su día local; el servidor no infiere «hoy».
- El producto se ofrece en España y cumple RGPD; la edad mínima es 14 años.

## 10. Riesgos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| El plan gratuito pausa el proyecto o limita las copias. | Pérdida de disponibilidad o de historial. | Export manual mensual, alertas y revisión trimestral del plan. |
| Dependencia del proveedor de autenticación. | Migración costosa si cambia el precio. | Interfaz de auth aislada y datos en una base de datos estándar. |
| Error de autorización que mezcle datos. | Grave para la privacidad. | RLS, pruebas de matriz y revisión obligatoria. |
| Fechas mal calculadas por zonas horarias. | Rachas y mapa incorrectos. | Fecha local `AAAA-MM-DD`, funciones puras y tests. |
| Alcance que crece con funciones sociales. | Retraso y más superficie de riesgo. | Fuera de alcance explícito y spec aprobada. |
| Copia nunca restaurada. | Falsa sensación de seguridad. | Ensayo trimestral obligatorio en staging. |
| Crecimiento de usuarios con datos previos. | La migración manual deja de ser viable. | Autoimport en v1.1 y runbook claro; medir solicitudes. |

## 11. Criterio de éxito del MVP

El MVP se considera listo cuando una persona puede registrarse, verificar su email y usar el diario desde dos dispositivos; un usuario existente puede migrar su historial con el procedimiento manual; otro usuario no puede acceder a nada ajeno; las solicitudes de derechos tienen un canal y un proceso documentado; los tests están en verde; y una restauración de copia se ha probado con éxito en staging.
