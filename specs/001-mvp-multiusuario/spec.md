# Spec 001 — MVP multiusuario del Diario de Estudio

- **Estado:** aprobada
- **Fecha:** 2026-12-10
- **Aprobada:** 2026-12-10
- **Depende de:** `docs/constitution.md` y `docs/product-brief.md`
- **Referencia funcional:** `specs/900-heat-map/spec.md` y `specs/901-objetivo-semanal/spec.md` (reglas de fechas, rachas, mapa y objetivo)

## 1. Contexto y objetivo

La app actual guarda las sesiones en el `localStorage` de un único navegador. Eso impide usarla desde el móvil y el ordenador con los mismos datos, no tiene cuenta ni copia y se pierde al limpiar el navegador. El objetivo de esta spec es convertirla en un producto personal multiusuario: cada persona crea una cuenta, sus sesiones viven en un servidor, se sincronizan entre dispositivos y nadie más puede verlas.

La v1 mantiene **paridad estricta** con la app actual: exactamente las mismas funciones de producto (registrar sesiones y ver racha actual, mejor racha, minutos de la semana, días del mes, mapa de calor de 52 semanas y objetivo semanal), sin añadir funciones nuevas. No se editan ni borran sesiones individuales y no hay exportación ni borrado de cuenta desde la app; los derechos de privacidad se atienden por el canal de contacto publicado. La migración de los datos que hoy estén en `localStorage` no se hace desde la app: es un procedimiento manual y asistido por el responsable (RF-14).

La autenticación se delega en un proveedor. La aplicación no almacena contraseñas: el proveedor las guarda, verifica el email y emite la sesión; el backend valida esa sesión en cada petición y deriva de ella el usuario.

«Hoy», la racha, la semana, el mes y el mapa se calculan en el cliente con la fecha local del dispositivo, reutilizando las funciones puras ya probadas. El servidor guarda datos y no intenta adivinar la zona horaria del usuario.

### 1.1 Decisiones cerradas

| Tema | Decisión |
|---|---|
| Alcance v1 | Paridad estricta con la app actual, por usuario. Sin importación desde la app, sin funciones sociales y sin añadidos de producto. |
| Migración | Manual y asistida en v1 (script + runbook); autoimport desde la app en v1.1. |
| Offline | No. Sin conexión se avisa y no se permite escribir. Sin cola de pendientes. |
| Autenticación | Gestionada por proveedor: email + contraseña, verificación y recuperación delegadas. |
| Conflictos | Gana la última escritura, con `actualizadoEn` del servidor. |
| Copias | Diaria con la retención del plan gratuito, export manual mensual y restauración trimestral. |
| Dominio y host | Dominio propio sobre una plataforma integrada. |
| Entornos | Local, staging y producción, con datos y secretos separados. |
| Presupuesto | 0 €/mes más el dominio. Si un requisito exige pago, se para y se pregunta. |
| Privacidad | Derechos por el canal de contacto publicado, en ≤ 30 días. Sin exportación ni borrado desde la app en v1. |
| Edad mínima | 14 años, con declaración en el registro. |
| Legado | Las specs antiguas viven en `specs/900-heat-map/` y `specs/901-objetivo-semanal/`; la app estática se conserva como referencia hasta la sustitución. |

> Nota de decisión (2026-12-14): el proveedor y el hosting se fijan en el ADR 001. El hosting aprobado es **Cloudflare Workers con Workers Builds (integración Git)**, no Cloudflare Pages, porque `@astrojs/cloudflare` 14 (Astro 7) ya no soporta Pages. No cambia ningún requisito funcional ni no funcional de esta spec. Ver la enmienda fechada en `docs/adr/001-arquitectura.md`.

## 2. Usuarios

- **Estudiante constante:** registra sesiones casi a diario y quiere ver su racha.
- **Estudiante que vuelve:** retoma tras un parón y espera encontrar su historial intacto.
- **Usuario de móvil:** registra y consulta con una mano, a menudo con poca cobertura.
- **Usuario con lector de pantalla o teclado:** necesita una interfaz comprensible y navegable.
- **Persona que cuida su privacidad:** quiere saber qué se guarda y solicitar acceso o supresión.
- **Responsable del producto (tú):** necesita desplegar, copiar y restaurar sin depender de nadie.

## 3. Historias de usuario

- **HU-1** — Como estudiante, quiero crear una cuenta para que mis sesiones no dependan de un solo navegador.
- **HU-2** — Como estudiante, quiero iniciar sesión desde el móvil y el ordenador para ver los mismos datos.
- **HU-3** — Como estudiante, quiero registrar una sesión con fecha, tema y minutos para llevar mi diario.
- **HU-4** — Como estudiante, quiero ver mi racha actual y mi mejor racha para mantener la motivación.
- **HU-5** — Como estudiante, quiero ver los minutos de esta semana y los días estudiados este mes.
- **HU-6** — Como estudiante, quiero un mapa de calor de las últimas 52 semanas para ver mi constancia.
- **HU-7** — Como estudiante, quiero fijar un objetivo semanal de minutos y ver mi progreso.
- **HU-8** — Como estudiante, quiero recuperar mi contraseña si la olvido para no perder el acceso.
- **HU-9** — Como usuario de móvil, quiero saber si estoy sin conexión para no creer que he guardado algo.
- **HU-10** — Como persona que cuida su privacidad, quiero solicitar acceso o supresión de mis datos.
- **HU-11** — Como usuario, quiero que nadie más pueda ver mis sesiones, ni siquiera cambiando un identificador.
- **HU-12** — Como usuario con lector de pantalla, quiero usar el diario con teclado y oír los mensajes de error.
- **HU-13** — Como usuario que ya usaba la app antigua, quiero migrar mis sesiones a mi cuenta nueva sin perder el historial.

## 4. Requisitos funcionales (EARS)

### RF-1 — Registro de cuenta

- Cuando una persona envíe un email y una contraseña válidos y acepte la política de privacidad y los términos, el sistema deberá crear una cuenta pendiente de verificación y enviar un correo con un enlace de verificación.
- El sistema deberá recortar los espacios del email y pasarlo a minúsculas antes de comprobar duplicados y de guardarlo.
- La contraseña deberá tener entre 8 y 128 caracteres. Se permitirán espacios y se podrá pegar; no se exigirá una composición concreta de símbolos.
- El sistema deberá exigir una declaración de que la persona tiene al menos 14 años.
- Si el email ya está registrado, el sistema deberá mostrar la misma respuesta que en un alta correcta, no crear una cuenta duplicada y no revelar que el email existe.
- Si algún dato no es válido, el sistema deberá mostrar un mensaje en español, mantener los datos introducidos salvo la contraseña y no crear la cuenta.
- El sistema deberá limitar los intentos de alta según RNF-4.
- El sistema no deberá permitir iniciar sesión hasta que el email esté verificado.

### RF-2 — Verificación de email

- El enlace de verificación deberá ser de un solo uso y caducar a las 24 horas.
- Cuando la persona abra un enlace válido, el sistema deberá marcar el email como verificado, iniciar sesión y llevarla al diario.
- Si el enlace es inválido, ha caducado o ya se usó, el sistema deberá mostrar un mensaje en español y ofrecer reenviar el correo.
- El sistema deberá limitar el reenvío a 1 por minuto y 5 por hora y cuenta.
- Mientras la cuenta no esté verificada, el inicio de sesión deberá indicar que falta verificar y permitir reenviar el correo, siempre que las credenciales sean correctas.

### RF-3 — Inicio de sesión

- Cuando una persona envíe credenciales válidas de una cuenta verificada, el sistema deberá iniciar sesión y mostrar su diario.
- Si las credenciales no son válidas, el sistema deberá mostrar un mensaje genérico que no distinga entre email y contraseña.
- Si las credenciales son válidas pero el email no está verificado, el sistema deberá mostrar el aviso de verificación y la opción de reenviar.
- El sistema deberá bloquear temporalmente el intento tras 5 fallos en 15 minutos para el mismo email o IP, con un mensaje que indique cuándo reintentar.
- La sesión deberá mantenerse entre visitas y caducar a los 30 días desde el último uso.
- Cuando la persona cierre sesión, el sistema deberá revocar la sesión actual y llevarla al inicio de sesión.

### RF-4 — Recuperación de contraseña

- Cuando una persona solicite recuperar la contraseña, el sistema deberá responder siempre con el mismo mensaje, exista o no el email.
- Si el email existe, el sistema deberá enviar un enlace de un solo uso que caduque en 1 hora.
- El sistema deberá limitar las solicitudes a 3 por hora y email.
- La nueva contraseña deberá cumplir las mismas reglas que en el registro.
- Cuando se guarde la nueva contraseña, el sistema deberá revocar todas las sesiones anteriores e iniciar una nueva.
- Si el enlace es inválido, ha caducado o ya se usó, el sistema deberá mostrarlo y permitir solicitar otro.

### RF-5 — Cierre y expiración de sesión

- Cuando la sesión caduque o sea revocada, el sistema deberá llevar al inicio de sesión con un aviso en español.
- El sistema no deberá mostrar datos del usuario mientras no haya una sesión válida.
- Cuando se cambie la contraseña, el sistema deberá revocar las demás sesiones.

### RF-6 — Aislamiento de datos por usuario

- El sistema deberá identificar al usuario por el token verificado en cada petición.
- El sistema deberá ignorar cualquier `usuario_id` que envíe el cliente.
- Toda consulta y escritura deberá filtrar por el usuario autenticado.
- Si se solicita un recurso de otro usuario, el sistema deberá responder como si no existiera, sin revelar su existencia.
- Los listados solo deberán devolver datos del usuario autenticado.
- El objetivo semanal deberá ser único por usuario.
- El sistema deberá aplicar la autorización también en la base de datos mediante RLS o un mecanismo equivalente.

### RF-7 — Registrar y listar sesiones

- Cuando el usuario envíe una sesión válida, el sistema deberá guardarla asociada a su cuenta y devolver la sesión guardada.
- La fecha deberá ser una fecha real en formato `AAAA-MM-DD`. Se permitirán fechas pasadas y futuras; las futuras se guardarán pero no sumarán en rachas, totales ni mapa, igual que hoy.
- El tema deberá contener al menos un carácter no espacio después de recortar. No existe límite funcional de longitud del tema; el único límite es el técnico derivado del tamaño máximo de petición (RNF-4).
- Los minutos deberán ser un número finito mayor que 0. Se aceptarán decimales, igual que en los datos actuales; la interfaz podrá seguir usando `step="1"`. No existe un tope funcional de minutos.
- Si la fecha no es real, el tema está vacío o los minutos no son válidos, el sistema deberá rechazar la sesión con un mensaje en español y no guardar nada.
- El cliente deberá generar un identificador opaco único para la sesión. Reintentar la misma petición con el mismo identificador no deberá duplicar la sesión.
- El servidor deberá añadir `creadoEn` y `actualizadoEn` en UTC y no aceptar esos valores del cliente.
- El sistema deberá listar todas las sesiones del usuario de la más reciente a la más antigua según `creadoEn`, como hoy, sin paginación.
- El sistema deberá validar de nuevo todos los datos en el servidor; el cliente no es la autoridad.
- La interfaz deberá mostrar el éxito solo cuando el servidor confirme el guardado.
- Si el guardado falla, el sistema deberá mostrar un mensaje en español y conservar los datos del formulario.
- El sistema no deberá permitir editar ni borrar sesiones individuales en la v1.

### RF-8 — Resumen, rachas y totales (paridad)

- El sistema deberá calcular la racha actual como los días consecutivos con al menos una sesión que terminan hoy. Si hoy no hay sesión y ayer sí, la racha deberá seguir viva y contarse desde ayer.
- El sistema deberá calcular la mejor racha como la serie de días consecutivos más larga de todo el historial, incluyendo la racha en curso, al renderizar y sin guardarla.
- Varias sesiones del mismo día deberán contar como un solo día para racha, mapa y días del mes.
- Los minutos de la semana deberán sumar todas las sesiones del lunes a hoy, ambos incluidos, en hora local; varias sesiones del mismo día suman.
- Los días del mes deberán contar fechas únicas con sesión desde el día 1 hasta hoy, sin fechas futuras.
- Las fechas futuras no deberán sumar en ninguna racha, total o día.
- Las sesiones inválidas no deberán sumar ni romper el cálculo.
- Sin sesiones, las cifras deberán mostrarse como 0.
- Cuando se guarde una sesión, el resumen deberá actualizarse sin recargar la página.
- Cuando la pestaña recupere el foco, el sistema deberá revalidar los datos con el servidor antes de mostrar cambios.

### RF-9 — Mapa de calor (paridad)

- El sistema deberá mostrar 52 semanas naturales, desde el lunes de la semana actual menos 51 hasta hoy, con columnas de lunes a domingo.
- El mapa deberá usar los niveles ya definidos: 0 sin sesión; 1–14; 15–29; 30–59; 60 o más. Un total mayor que 0 y menor que 1 deberá ser nivel 1.
- El mapa deberá ignorar fechas futuras y entradas inválidas.
- La primera carga deberá mostrar la parte derecha del mapa, y guardar una sesión no deberá perder la posición del scroll ni el día activo.
- El mapa deberá ser navegable con teclado y anunciar la fecha y los minutos de la celda activa.

### RF-10 — Objetivo semanal (paridad)

- El sistema deberá permitir fijar, cambiar y quitar un objetivo semanal de minutos, entero entre 1 y 10 080, recurrente y único por usuario.
- El progreso deberá ser la suma de minutos desde el lunes de la semana actual hasta hoy, ambos incluidos, con las mismas reglas que RF-8.
- El sistema deberá mostrar los minutos realizados, el objetivo, el porcentaje entero hacia abajo limitado al 100 % y una barra que no supere el 100 %.
- Cuando se alcance o supere el objetivo, el sistema deberá mostrar «Objetivo cumplido» y los minutos reales.
- Cuando no haya objetivo, el sistema deberá mostrar una invitación breve a fijarlo, sin barra ni porcentaje.
- Quitar el objetivo deberá eliminarlo, no guardar un cero.
- Si el valor no es válido, el sistema deberá mostrar un mensaje en español, conservar el objetivo anterior y mantener el texto introducido.
- Si el guardado falla, el sistema deberá mostrar un mensaje, conservar el objetivo anterior y mantener la app operativa.
- El objetivo deberá guardarse en el servidor y recuperarse al iniciar sesión.

### RF-11 — Sincronización y conflictos

- El servidor deberá ser la fuente de verdad de sesiones y objetivo.
- Cada escritura deberá devolver el estado actualizado y la interfaz deberá renderizarse con esa respuesta.
- Cuando dos dispositivos o pestañas escriban el mismo objetivo, deberá prevalecer la última escritura que reciba el servidor, según su `actualizadoEn`.
- El sistema no deberá fusionar valores en conflicto ni inventar un resultado intermedio.
- Al recuperar el foco la pestaña, el sistema deberá volver a cargar los datos del servidor; si otra pestaña cambió algo, deberá mostrarse el último estado.
- El sistema no deberá usar WebSockets ni actualizaciones en tiempo real en la v1.
- El sistema no deberá sobrescribir el servidor con datos locales obsoletos salvo que el usuario envíe una escritura explícita.

### RF-12 — Comportamiento sin conexión

- Cuando el navegador esté sin conexión, el sistema deberá mostrar un aviso persistente y en español, y deshabilitar los controles de escritura.
- Sin conexión, el sistema deberá permitir leer los datos ya cargados, marcados como no actualizados.
- Si el usuario intenta guardar sin conexión, el sistema deberá mostrar un mensaje y no deberá encolar la operación.
- Cuando vuelva la conexión, el sistema deberá ocultar el aviso, rehabilitar los controles y revalidar los datos.
- El sistema no deberá simular un guardado correcto ni usar `localStorage` como sustituto del servidor.
- El sistema no deberá registrar un service worker para funcionar offline en la v1.

### RF-13 — Estados, errores y accesibilidad

- Mientras los datos se carguen, el sistema deberá mostrar un estado de carga con texto y `aria-busy`.
- Cuando no haya sesiones, el sistema deberá mostrar un mensaje de vacío que invite a registrar la primera.
- Si una operación falla, el sistema deberá mostrar un mensaje en español, sin detalles técnicos, y ofrecer reintentar cuando tenga sentido.
- Los mensajes de error deberán mostrarse como texto visible y anunciarse a lectores de pantalla con `role="alert"` o `aria-live="assertive"`.
- El foco deberá moverse al primer campo con error cuando falle un formulario.
- Toda la app deberá ser navegable con teclado, con foco visible y sin depender solo del color.
- La interfaz deberá funcionar a 320 px y con zoom al 200 % sin recortes ni solapes.

### RF-14 — Migración manual asistida (operativa, v1)

- El sistema no deberá ofrecer importación desde la interfaz ni un endpoint público de importación en la v1.
- El responsable deberá disponer de un procedimiento documentado (runbook) para importar sesiones y objetivo desde un archivo JSON exportado de la app antigua.
- El procedimiento deberá aceptar el formato versionado `diario-de-estudio/export` v1 y, como compatibilidad, el array crudo de sesiones y el número de objetivo.
- El procedimiento deberá validar cada sesión con las mismas reglas que RF-7: fecha real, tema no vacío y minutos finitos mayores que 0. Las fechas futuras se aceptarán y no sumarán.
- El procedimiento deberá importar solo en la cuenta del email indicado por el responsable y comprobar que el email está verificado.
- Antes de importar, el responsable deberá confirmar la identidad del solicitante por el canal de contacto.
- El procedimiento deberá asignar un `id` interno nuevo y guardar el `id` original como `origen_id`; la pareja `(usuario_id, origen_id)` deberá ser única.
- El procedimiento deberá ser idempotente: repetir la importación no deberá duplicar sesiones ya importadas.
- El procedimiento deberá ofrecer un modo `--dry-run` que valide y muestre cuántas sesiones se importarían, cuántas se omitirían por inválidas y cuántas ya existen, sin escribir nada.
- Cuando falte `id` en una sesión, el procedimiento deberá calcular un `origen_id` estable a partir de sus campos para mantener la idempotencia.
- El procedimiento deberá conservar el `creadoEn` original si es un instante válido; si no, usará el momento de la importación.
- Si la cuenta ya tiene objetivo, el procedimiento deberá exigir una decisión explícita (conservar el actual o usar el importado) y no decidir por su cuenta.
- El procedimiento deberá generar un informe con importadas, omitidas y errores, sin incluir el contenido de las sesiones.
- El archivo deberá tratarse como dato personal: no se guardará en el repositorio ni en logs y se eliminará tras la importación.
- El procedimiento deberá usar credenciales de servicio solo en local y nunca en el cliente.
- El procedimiento deberá probarse contra una base de datos local antes de usarse en producción.

## 5. Requisitos no funcionales

- **RNF-1 — Seguridad:** HTTPS obligatorio; cookies `HttpOnly`, `Secure` y `SameSite`; CSP, HSTS y cabeceras de seguridad; validación en servidor; autorización por recurso; secretos fuera del repositorio; dependencias auditadas. Sin estos controles no hay despliegue.
- **RNF-2 — Privacidad y RGPD:** minimización de datos, base legal de ejecución del contrato, sin analítica de terceros, logs sin PII, retención definida, derechos atendidos por el canal de contacto en ≤ 30 días, acuerdo de tratamiento con los proveedores y aviso legal y política de privacidad publicados.
- **RNF-3 — Rendimiento:** p95 de la API < 500 ms con carga normal; primera carga útil < 2,5 s en 4G; el mapa y los cálculos deberán mantenerse por debajo de 500 ms con 10 000 sesiones. La lista se renderiza completa como hoy; con decenas de miles de filas puede degradarse y se acepta como límite de la v1.
  - **Excepción aceptada (2026-12-13):** `GET /api/diario` con 10 000 sesiones midió 581 ms de mediana al devolver la lista completa de 1,98 MB. Se acepta como límite de v1 porque la paridad estricta exige devolver esa lista completa sin paginación. Se mantiene el objetivo de < 500 ms para los cálculos con 10 000 sesiones (280 ms medidos en total) y para el uso normal de la API (p95 de 111 ms medido). Para v1.1 se propone paginación o un resumen en servidor.
- **RNF-4 — Límites:** cuerpo de petición máximo de 64 KB (límite técnico, no funcional); alta 3/h por IP; login 5/15 min por email o IP; recuperación 3/h por email; reenvío de verificación 5/h por cuenta; escrituras 60/min por usuario. Al superar un límite se responderá con un mensaje claro y sin filtrar datos.
- **RNF-5 — Disponibilidad:** objetivo del 99,5 % mensual, con aviso de mantenimiento y comprobación de disponibilidad externa. Las limitaciones del plan gratuito se documentan como riesgo.
- **RNF-6 — Copias:** copia diaria automática con la retención del plan gratuito, export manual mensual fuera del proveedor, RPO ≤ 24 h, RTO ≤ 24 h y restauración probada cada trimestre en staging.
- **RNF-7 — Tests:** unidad con `node --test`, contrato de API, integración con base de datos local, matriz de autorización y E2E en staging. Sin tests en verde no se avanza.
- **RNF-8 — Accesibilidad:** WCAG 2.2 AA, navegación por teclado, contraste suficiente, nombres accesibles y mensajes anunciados.
- **RNF-9 — Responsive y zoom:** de 320 px a escritorio y con zoom al 200 %, sin desbordamiento ni solapes.
- **RNF-10 — Idioma:** interfaz, mensajes, correos y documentación en español; fechas y números con formato local.
- **RNF-11 — Compatibilidad:** últimas dos versiones de Chrome, Firefox, Safari y Edge, y Safari iOS 16 o superior.
- **RNF-12 — Observabilidad:** logs estructurados con identificador de petición y sin PII, seguimiento de errores, alertas básicas y monitorización de disponibilidad.
- **RNF-13 — Coste:** 0 €/mes más el dominio. Si un requisito exige un plan de pago, se para y se pregunta.
- **RNF-14 — Mantenibilidad:** dependencias mínimas y fijadas, migraciones versionadas, documentación de despliegue y restauración, y código comprensible para alguien que empieza.
- **RNF-15 — Legal:** aviso legal, política de privacidad y política de cookies esenciales; edad mínima de 14 años; derechos de acceso, rectificación, supresión y portabilidad atendidos por el correo de contacto publicado, con proceso manual documentado.

## 6. Casos límite

1. **Email duplicado:** misma respuesta que un alta correcta, sin cuenta nueva y sin revelar que existe.
2. **Email con mayúsculas o espacios:** se normaliza y se detecta el duplicado.
3. **Contraseña de 7 caracteres:** se rechaza con mensaje; 8 y 128 se aceptan.
4. **Login sin verificar:** con credenciales correctas se avisa y se ofrece reenviar; con credenciales incorrectas, mensaje genérico.
5. **Enlace de verificación caducado o reutilizado:** mensaje y opción de reenviar; no se verifica dos veces.
6. **Recuperación con email inexistente:** misma respuesta y mismo tiempo aparente; no se envía nada.
7. **Enlace de recuperación reutilizado:** se rechaza y se puede pedir otro.
8. **Sesión caducada a mitad de uso:** la siguiente petición lleva al login con aviso; no se muestran datos.
9. **Usuario A pide una sesión de B:** respuesta de no encontrado, sin revelar que existe.
10. **Usuario A intenta guardar con el `usuario_id` de B:** se ignora y se guarda en A, o se rechaza; nunca en B.
11. **ID de sesión inexistente:** no encontrado, sin error técnico.
12. **Fecha futura:** se guarda y aparece en la lista, pero no suma en racha, semana, mes ni mapa.
13. **Fecha inexistente (2026-02-30):** se rechaza.
14. **Minutos 0, negativos, `NaN` o texto:** se rechaza; los decimales positivos se aceptan y suman.
15. **Tema vacío o solo espacios:** se rechaza; no hay límite funcional de longitud, solo el técnico del tamaño de petición.
16. **Tema con HTML o scripts:** se muestra como texto, sin ejecutarse.
17. **Tema con emojis o acentos:** se guarda y se muestra correctamente.
18. **Doble clic en guardar o reintento por red:** el mismo identificador no duplica la sesión.
19. **Varias sesiones el mismo día:** cuentan como un día para racha, mapa y mes; los minutos suman.
20. **Sesión registrada a las 23:59:** pertenece al día local elegido, no al día UTC.
21. **Cambio de zona horaria o viaje:** la app usa la fecha local del dispositivo en cada render.
22. **Cambio de hora (DST):** la racha y la semana no se desplazan de día.
23. **Pestaña abierta pasada la medianoche:** el resumen se recalcula al recuperar el foco o al recargar (limitación aceptada).
24. **Dos pestañas guardan el objetivo:** gana la última escritura; al recuperar el foco se muestra el estado del servidor.
25. **Sin conexión al guardar:** aviso, no se guarda y no se encola; al volver la conexión se revalida.
26. **Pérdida de conexión después de enviar:** al reintentar con el mismo identificador no se duplica.
27. **Límite de peticiones alcanzado:** mensaje claro y opción de esperar; sin filtrar si el email existe.
28. **Fallo del proveedor de auth o de la base de datos:** mensaje en español y reintento; no se muestran datos a medias.
29. **Sesiones antiguas con datos corruptos:** se ignoran en los cálculos, sin romper la app ni borrarlas.
30. **Objetivo guardado inválido:** se trata como ausente, sin borrarlo.
31. **Usuario con 10 000 sesiones:** el mapa y los cálculos responden; la lista completa puede tardar (límite aceptado).
32. **Petición desmesurada:** se rechaza por el límite de 64 KB con un error controlado, sin afectar al servidor.
33. **Zoom al 200 % o pantalla de 320 px:** sin recortes, solapes ni scroll horizontal.
34. **Sin sesiones:** racha 0, mapa vacío, «Esta semana» 0 y, si hay objetivo, progreso 0.
35. **Archivo de migración vacío:** el `--dry-run` informa de 0 sesiones y no escribe nada.
36. **IDs duplicados en el archivo:** se importa la primera aparición y se informa de las repetidas.
37. **Reimportación del mismo archivo:** `origen_id` evita duplicados y el informe lo indica.
38. **Objetivo ya existente en la cuenta:** el procedimiento exige elegir conservar o importar; nunca lo cambia solo.
39. **Sesión inválida en el archivo:** se omite y se informa; el resto de sesiones válidas se importa.
40. **`usuario_id` ajeno en el archivo:** se ignora; la importación va a la cuenta indicada por el responsable.
41. **`creadoEn` ausente o inválido:** se usa el momento de la importación; la lista sigue ordenándose.
42. **Archivo enorme:** el procedimiento avisa y permite dividirlo; no bloquea la base de datos.

## 7. Fuera de alcance

- Funciones sociales: perfiles públicos, grupos, ranking, compartir progreso o comentarios.
- Importar desde la app o mediante un endpoint público (autoimport); en v1 solo existe la migración manual asistida por el responsable (RF-14). El autoimport se valora en v1.1.
- Editar o borrar sesiones individuales.
- Exportar los datos o borrar la cuenta desde la app; se atienden por solicitud al correo de contacto.
- Funcionamiento offline, cola de pendientes, PWA o service worker.
- Aplicaciones nativas.
- Iniciar sesión con Google, Apple u otro proveedor social.
- Verificación en dos pasos (2FA).
- Cambiar el email de la cuenta.
- Objetivos por materia, historial de objetivos o comparación entre semanas.
- Notificaciones, recordatorios, insignias o correos de motivación.
- Panel de administración propio.
- Modo oscuro, temas alternativos o varios idiomas.
- Pagos, planes premium o publicidad.

## 8. Criterios de finalización

- [ ] Los requisitos RF-1 a RF-14 están implementados y verificados uno a uno.
- [ ] Los casos límite de la sección 6 se han probado y se comportan como se describe.
- [ ] La lógica pura (fechas, rachas, semana, mes, mapa y objetivo) tiene tests con `node --test` en verde.
- [ ] La API tiene tests de contrato e integración contra una base de datos local.
- [ ] La matriz de autorización demuestra que un usuario no puede leer ni escribir datos de otro.
- [ ] El recorrido E2E registro → verificación → sesión → racha → mapa → objetivo → cierre funciona en staging.
- [ ] No hay secretos en el repositorio; solo existe un `.env.example` sin valores reales.
- [ ] Los límites de peticiones y la validación en servidor se han probado.
- [ ] Los logs no contienen PII ni el contenido de las sesiones.
- [ ] Las solicitudes de derechos se atienden por el canal publicado y el proceso está documentado.
- [ ] La restauración de una copia se ha ensayado en staging y está documentada.
- [ ] El procedimiento de migración funciona con `--dry-run`, importa solo en la cuenta correcta y no duplica al repetir.
- [ ] Una sesión inválida se omite y se informa; un objetivo existente exige una decisión explícita.
- [ ] El archivo de migración se elimina tras importarlo y nunca queda en logs ni en el repositorio.
- [ ] La app funciona a 320 px, 375 px y con zoom al 200 %, y pasa una revisión WCAG AA.
- [ ] Sin conexión se avisa y no se permite escribir; al volver, se revalida.
- [ ] No hay errores ni avisos en la consola del navegador.
- [ ] `docs/constitution.md`, `docs/product-brief.md`, `AGENTS.md` y `MEMORY.md` son coherentes con la v1.
- [ ] La spec no tiene dudas funcionales abiertas.

## 9. Dudas abiertas

- Ninguna funcional. El proveedor, el dominio exacto y la arquitectura se eligen en el ADR posterior a la aprobación de esta spec.
- La migración manual queda en v1 (RF-14); el autoimport desde la app es v1.1 y tendrá su propia spec.
- El legado queda renumerado en `specs/900-heat-map/` y `specs/901-objetivo-semanal/`; la serie 900 queda reservada a documentos históricos.

## Anexo A — Modelo de datos lógico

| Entidad | Campos | Reglas |
|---|---|---|
| `usuarios` | `id`, `email`, `email_verificado`, `creadoEn` | `id` opaco; `email` único normalizado; el proveedor de auth conserva la contraseña. |
| `sesiones_estudio` | `id`, `usuario_id`, `fecha`, `tema`, `minutos`, `creadoEn`, `actualizadoEn`, `origen_id` | `usuario_id` obligatorio con borrado en cascada si se elimina la cuenta desde el proveedor; `fecha` es `date` sin zona; `minutos` > 0; `tema` no vacío; `origen_id` es nullable y único junto a `usuario_id`. |
| `objetivos` | `usuario_id`, `minutos`, `actualizadoEn` | Una fila por usuario; `minutos` entero 1–10 080; `usuario_id` es la clave. |

- `creadoEn` y `actualizadoEn` los pone el servidor en UTC. La migración manual puede conservar el `creadoEn` original si es válido.
- `origen_id` guarda el `id` de la app antigua. Las sesiones nuevas lo dejan en `null`. La pareja `(usuario_id, origen_id)` es única para que la importación sea idempotente.
- `fecha` se guarda como fecha local `AAAA-MM-DD` y nunca se convierte a UTC. Puede ser futura.
- La autorización se refuerza con RLS o equivalente: cada fila solo es visible para su `usuario_id`.
- El objetivo no guarda historial. Quitarlo elimina la fila.
- No hay límites funcionales de longitud del tema ni de minutos más allá de «> 0»; el único límite es técnico (tamaño de petición).
- Las copias incluyen estas tres entidades.

## Anexo B — Mensajes y textos base

- Registro correcto: «Te hemos enviado un correo para verificar tu cuenta.»
- Email ya registrado: la misma respuesta anterior.
- Login incorrecto: «El email o la contraseña no son correctos.»
- Falta verificar: «Tu cuenta aún no está verificada. Revisa tu correo.»
- Sin conexión: «Sin conexión. No puedes guardar cambios hasta que vuelvas a conectarte.»
- Guardado fallido: «No se pudo guardar. Inténtalo de nuevo.»
- Sesión caducada: «Tu sesión ha caducado. Vuelve a iniciar sesión.»
- Privacidad: «Para acceder, corregir o borrar tus datos, escríbenos al correo de contacto.»

## Anexo C — Migración manual (v1)

### Formato de archivo

```json
{
  "formato": "diario-de-estudio/export",
  "version": 1,
  "exportadoEn": "2026-12-10T18:30:00Z",
  "sesiones": [
    {
      "id": "1764...",
      "fecha": "2026-12-01",
      "tema": "Álgebra",
      "minutos": 45,
      "creadoEn": 1764...
    }
  ],
  "objetivoSemanal": 300
}
```

- Se acepta también un array de sesiones y, por separado, el número de objetivo.
- `fecha` es local `AAAA-MM-DD`; `minutos` > 0; `tema` no vacío.
- `creadoEn` puede ser un número en milisegundos o una fecha ISO 8601. Si falta, no es válido o cae fuera del rango razonable (2000-01-01 a ahora + 1 día), se usa el momento de la importación.
- `id` se guarda en `origen_id`. Si falta, se calcula un hash estable con los valores crudos de `fecha`, `tema`, `minutos` y `creadoEn` (no con el momento de la importación), para que la reimportación siga siendo idempotente.
- El objetivo importado solo se aplica si la cuenta no tiene uno o si el responsable elige explícitamente reemplazarlo.

### Runbook

1. El usuario exporta desde la app antigua (consola o página auxiliar) y envía el JSON por el canal acordado.
2. El responsable comprueba que la cuenta destino existe, está verificada y que la solicitud es de esa persona.
3. Ejecuta `node scripts/importar.js --email ... --archivo ... --dry-run` y revisa el informe.
4. Resuelve el objetivo (`--objetivo=conservar|importar`) y repite sin `--dry-run`.
5. Confirma al usuario, borra el archivo y registra solo el recuento, sin contenido.
6. Si algo falla, no borra el archivo hasta completar la importación o descartar la solicitud.

### Idempotencia y privacidad

- `origen_id` es único por usuario; reimportar el mismo archivo no duplica.
- Un `id` repetido dentro del archivo se importa una sola vez y se informa.
- El archivo es dato personal: no se sube al repositorio, no se adjunta en issues y no se registra en logs.
- Se elimina tras la importación o al descartar la solicitud.
- El autoimport desde la app queda para la v1.1 y tendrá su propia spec.
