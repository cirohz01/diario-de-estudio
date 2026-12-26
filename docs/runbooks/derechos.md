# Runbook — Derechos sobre los datos personales

Cómo se atienden las solicitudes de **acceso, rectificación, supresión,
portabilidad y oposición** de las personas que usan el Diario de Estudio.
Cubre RNF-15 y el caso límite de la spec: se atienden por correo, con un
proceso manual, en **≤ 30 días**.

> **Una solicitud de derechos es un dato personal.** El correo del solicitante
> y su contenido no se copian al repositorio, no se pegan en issues ni en chats
> y no se registran en logs. En el repositorio solo queda el recuento y las
> fechas de esta tabla (§8).

---

## 1. Canal y plazo

| Concepto | Valor |
|---|---|
| Canal publicado | `privacidad@estudiaza.win` (definido en `src/lib/contacto.ts` y publicado en `/privacidad`). |
| Plazo máximo | **30 días naturales** desde que se verifica la identidad. |
| Ampliación | Si la solicitud es compleja, se puede ampliar 2 meses más avisando dentro de los primeros 30 días. |
| Coste | Gratis. Solo se cobra un segundo ejemplar de la misma copia si se pide repetido. |

Si el correo llega por otro canal (por ejemplo, un mensaje directo), se
responde indicando el correo de contacto y se anota la fecha de entrada.

---

## 2. Tipos de solicitud y qué se hace

| Derecho | Qué pide la persona | Qué se hace |
|---|---|---|
| **Acceso** | Saber qué datos hay | Se envía una copia de sus datos (§5). |
| **Rectificación** | Corregir un dato erróneo | Se corrige en la base y se confirma. |
| **Supresión** | Borrar su cuenta y sus datos | Se borra la cuenta en Supabase Auth (el borrado arrastra `usuarios`, `sesiones_estudio` y `objetivos` en cascada). No se puede deshacer. |
| **Portabilidad** | Llevarse sus datos a otro servicio | Se envía el mismo JSON que el procedimiento de exportación (sesiones y objetivo). |
| **Oposición** | Que no se trate un dato concreto | Se revisa el caso. Si afecta a los datos mínimos de seguridad, no se puede atender sin cerrar la cuenta. |
| **Limitación** | Congelar el tratamiento mientras se resuelve | Se anota y no se hacen cambios hasta resolver. |

Rectificación y supresión también se pueden atender parcialmente: se pregunta
qué sesión o qué dato hay que cambiar antes de tocar nada.

---

## 3. Verificación de identidad

1. La solicitud se responde **desde el correo de la cuenta afectada** o se
   pide una confirmación desde esa dirección. Si no coincide, se pide
   confirmación antes de cualquier cambio.
2. Ante duda razonable, se pide un dato que solo la persona pueda conocer
   (por ejemplo, la fecha de su última sesión). No se piden contraseñas ni
   documentos de identidad: no se guardan.
3. Solo después de verificar se ejecuta la acción.

Nunca se confirma si un correo tiene cuenta o no a quien pregunta por un
tercero: la respuesta es la misma que si no existiera.

---

## 4. Qué se conserva y qué no

| Dato | Al suprimir la cuenta |
|---|---|
| Cuenta, email y contraseña cifrada | Se borran (el proveedor de acceso elimina la cuenta). |
| Sesiones (`sesiones_estudio`) | Se borran en cascada con la cuenta. |
| Objetivo (`objetivos`) | Se borra en cascada con la cuenta. |
| Limites de abuso (`limites`, `recuperaciones`) | Son técnicos y caducan solos; no se exportan. |
| Copias de seguridad | Se conservan hasta 90 días y caducan por el ciclo de vida de R2; no se restauran para atender una supresión. |
| Correo de la solicitud | Se borra al cerrar el caso, salvo lo estrictamente necesario para demostrar que se atendió. |

No se conservan datos personales «por si acaso». Si algo no está en esta
tabla, no se guarda.

**Encargados del tratamiento (DPA):** Supabase, Cloudflare y Resend ofrecen un
acuerdo de tratamiento de datos (DPA) en sus términos; estado (2026-12-25):
pendiente de que la persona responsable los archive/acepte (no consta que estén
firmados).

---

## 5. Cómo se entrega la copia (acceso y portabilidad)

1. Se genera el export de datos de la persona con el procedimiento «Export de
   datos de un usuario» de [`copias.md`](copias.md): JSON en el formato del
   Anexo C (`formato: "diario-de-estudio/export"`, `version: 1`) con su fila de
   `public.usuarios`, sus `sesiones_estudio` y su `objetivos` (si existe). No
   incluye contraseña, tokens ni datos de `auth`, `limites` o `recuperaciones`.
2. Se envía como **adjunto** al correo verificado, nunca como enlace público.
   Si se usa un canal de descarga temporal, el archivo va cifrado con `age`
   (contraseña) y la clave se comunica por otro canal privado.
3. Se borra cualquier copia temporal del equipo y del canal de entrega al
   terminar.
4. El JSON contiene datos personales: el aviso de borrado va en el mismo
   correo, igual que en el runbook de migración.

Si el volumen es enorme, se avisa y se acuerda cómo entregarlo sin exponerlo
en un servicio público.

---

## 6. Cómo se ejecuta una supresión

1. Verificar la identidad (§3).
2. Confirmar por escrito que entiende que **no se puede deshacer**.
3. En el panel de Supabase, *Authentication → Users*, eliminar la cuenta. Las
   tablas de `public` se limpian en cascada.
4. Comprobar que no queda ninguna fila con su `usuario_id` en
   `sesiones_estudio` ni en `objetivos` (con SQL de lectura).
5. Responder confirmando el borrado, sin copiar datos dentro de la respuesta.

No se borra a mano en `auth.users` si se puede hacer desde el panel: así las
sesiones y las cookies dejan de ser válidas.

---

## 7. Plantilla de respuesta

```
Asunto: Tu solicitud sobre tus datos en el Diario de Estudio

Hola:

Hemos recibido tu solicitud de <acceso | rectificación | supresión |
portabilidad | oposición> y la hemos atendido el <fecha>.

<Una o dos frases explicando exactamente qué se ha hecho o qué se adjunta.>

Si algo no coincide con lo que esperabas, responde a este mismo correo y
lo revisamos.

Un saludo.
```

- Sin datos personales en el asunto.
- Sin copiar el contenido de las sesiones en el cuerpo del correo.
- Se firma como la persona responsable del servicio, no con un nombre inventado.

---

## 8. Registro de solicitudes (sin datos personales)

Se anota **solo** esto, aquí o en una hoja privada fuera del repositorio:

| Fecha de entrada | Tipo | Fecha de verificación | Fecha de respuesta | Resultado |
|---|---|---|---|---|
| _(ejemplo) 2026-12-01_ | _Acceso_ | _2026-12-01_ | _2026-12-02_ | _Enviado_ |

Prohibido en el repositorio: correo del solicitante, nombre, texto de la
solicitud, contenido de sus sesiones o cualquier captura del correo.

---

## 9. Si algo falla

- Si no se puede atender en 30 días, se avisa **antes** de que venza el plazo
  y se explica el motivo.
- Si la persona reclama, se le indica que puede acudir a la autoridad de
  protección de datos que le corresponda (la Agencia Española de Protección
  de Datos, si está en España).
- Si el fallo implica una brecha de seguridad (por ejemplo, datos visibles
  para otra cuenta), se sigue el proceso de incidentes y se documenta aparte.

---

## Enlaces

- Copias y export de datos: [`copias.md`](copias.md)
- Restauración: [`restauracion.md`](restauracion.md)
- Despliegue: [`despliegue.md`](despliegue.md)
