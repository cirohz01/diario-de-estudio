# Spec 901 — Objetivo semanal de estudio

- **Estado:** implementada (2026-12-05)
- **Fecha:** 2026-12-05
- **Proyecto:** Diario de Estudio
- **Depende de:** `docs/constitution.md` y `specs/900-heat-map/spec.md` (reutiliza la semana lunes-domingo)

## 1. Contexto y objetivo

La app ya muestra los minutos estudiados en la semana en curso, pero no permite fijar una meta. El usuario sabe cuánto lleva, no cuánto le falta.

El objetivo es añadir un **objetivo semanal de minutos**: fijar una meta, ver el progreso de la semana y saber si se ha cumplido. Debe motivar sin añadir complejidad: un número, una barra y un texto claro.

El objetivo es **recurrente**: se fija una vez y se aplica a todas las semanas. El progreso se calcula con las sesiones de la semana en curso, así que se reinicia cada lunes en la siguiente recalculación. No se guarda un histórico de objetivos ni de progreso.

El resto de la app mantiene su comportamiento, con dos ajustes necesarios para que las cifras coincidan:

- «Esta semana» usará el mismo formato de minutos decimales que el objetivo.
- El cálculo compartido ignorará las sesiones inválidas, para que el progreso nunca sea negativo ni no finito.

La spec 900 excluía las metas dentro del mapa de calor. Esta spec añade el objetivo como funcionalidad independiente del resumen y no cambia el mapa.

### Decisiones

| Tema | Decisión |
|---|---|
| Unidad | Minutos enteros. |
| Rango | De 1 a 10 080 min (7 días × 24 h). |
| Semana | Lunes a domingo en hora local, igual que «Esta semana». |
| Vigencia | El mismo objetivo cada semana; sin historial por semana. |
| Campo | Muestra el objetivo actual; vacío cuando no hay objetivo. |
| Quitar | Vaciar el campo y guardar elimina el objetivo. |
| Porcentaje | Entero hacia abajo, limitado al 100 %; solo si hay objetivo. |
| Al superar | Barra al 100 %, minutos reales y «Objetivo cumplido». |
| Persistencia | Clave `diarioDeEstudio.objetivoSemanal`, número JSON. |
| Actualización | Al guardar el objetivo, al guardar una sesión y al recargar. Sin temporizadores. |

## 2. Usuarios

- **Estudiante que quiere constancia:** fija una meta semanal razonable y la ve avanzar.
- **Estudiante que vuelve:** comprueba de un vistazo cuánto le falta esta semana.
- **Estudiante de móvil:** consulta y cambia el objetivo con una mano.
- **Usuario con lector de pantalla o teclado:** necesita que el progreso sea comprensible sin depender del color.

## 3. Historias de usuario

- **HU-1** — Como estudiante, quiero fijar cuántos minutos quiero estudiar cada semana para tener una meta clara.
- **HU-2** — Como estudiante, quiero ver cuánto llevo de esa meta para saber si voy bien.
- **HU-3** — Como estudiante, quiero saber si ya he cumplido el objetivo para sentirme motivado.
- **HU-4** — Como estudiante, quiero cambiar o quitar el objetivo cuando mis circunstancias cambien.
- **HU-5** — Como usuario de móvil o de teclado, quiero consultar y editar el objetivo sin que se rompa la página.

## 4. Requisitos funcionales

### RF-1 — Fijar, cambiar y quitar el objetivo

- El sistema deberá permitir fijar un objetivo semanal en minutos.
- El valor deberá ser un número entero entre 1 y 10 080.
- El campo deberá aceptar solo dígitos. Se ignorarán los espacios al principio y al final; no se aceptarán decimales, comas, signos, notación científica ni letras.
- Los ceros a la izquierda se aceptarán y se normalizarán al guardar.
- El sistema deberá permitir cambiar el objetivo en cualquier momento.
- El sistema deberá permitir quitar el objetivo vaciando el campo y guardando. Si tras quitar los espacios el campo queda vacío, se quitará el objetivo.
- Si el valor no es válido, el sistema deberá mostrar un mensaje propio en español bajo el campo, no guardar nada, conservar el objetivo anterior y mantener el texto introducido para que se pueda corregir.
- El mensaje será: «Escribe un número entero de minutos entre 1 y 10 080.»
- Guardar el mismo valor no deberá duplicar nada ni alterar las sesiones.
- Al cargar la página, el campo deberá mostrar el objetivo actual y quedar vacío cuando no haya objetivo.

### RF-2 — Persistencia y datos

- El objetivo deberá guardarse en `localStorage` bajo la clave `diarioDeEstudio.objetivoSemanal`, distinta de `diarioDeEstudio.sesiones`.
- El valor guardado deberá ser un número JSON (por ejemplo, `300`).
- El objetivo deberá conservarse al recargar la página y al cerrar y abrir el navegador.
- El sistema no deberá modificar el formato, el contenido ni la clave de las sesiones.
- Si el almacenamiento no se puede leer o el valor guardado no es válido (`null`, `""`, `"texto"`, `0`, negativo, decimal, `NaN`, `Infinity` o JSON roto), el sistema deberá comportarse como si no hubiera objetivo y mantener el resto de la app operativa, **sin borrar ni reescribir** el valor guardado.
- Quitar el objetivo deberá eliminar su clave con `removeItem`, no guardar un cero.
- Si la escritura falla (cuota agotada o modo privado), el sistema deberá mostrar un mensaje en español, conservar el objetivo anterior y mantener la app operativa.

### RF-3 — Progreso de la semana

- El progreso deberá ser la suma de minutos de las sesiones desde el lunes de la semana actual hasta hoy, ambos incluidos, en hora local.
- El cálculo deberá coincidir con el que ya usa «Esta semana»: varias sesiones del mismo día suman, los decimales suman, las fechas futuras no cuentan y los `id` duplicados suman todos.
- Las sesiones inválidas no deberán sumar: fecha mal formada o no real, o minutos no numéricos, no finitos o menores o iguales que cero. El total deberá ser siempre finito y mayor o igual que cero.
- Un objetivo fijado a mitad de semana deberá aplicarse a la semana en curso desde el lunes.
- Al cambiar de semana, el progreso deberá reiniciarse en la siguiente recalculación (al guardar el objetivo, al guardar una sesión o al recargar), y el objetivo deberá mantenerse.
- El sistema no deberá usar temporizadores. Si la página sigue abierta pasada la medianoche o el lunes, mantendrá el último render hasta recargar (limitación aceptada).

### RF-4 — Mostrar el progreso

- El sistema deberá mostrar los minutos realizados y el objetivo, con el formato «145 de 300 min».
- El sistema deberá mostrar el porcentaje de cumplimiento, redondeado hacia abajo y limitado al 100 %.
- El sistema deberá mostrar una barra de progreso cuyo llenado no supere el 100 %.
- Cuando los minutos realizados sean iguales o mayores que el objetivo, el sistema deberá indicar «Objetivo cumplido» y mostrar los minutos reales.
- Cuando el objetivo esté fijado y los minutos sean cero, deberá mostrarse «0 de Y min» y «0 %».
- Cuando no haya objetivo, el sistema deberá mostrar una invitación breve a fijarlo, sin barra ni porcentaje.
- Los minutos con decimales deberán mostrarse con un máximo de dos decimales, coma decimal y sin ruido binario.
- «Esta semana» deberá usar el mismo formato de minutos para que ambas cifras coincidan.
- Un progreso mayor que cero pero menor que el 1 % se mostrará como «0 %» (aceptado).
- No habrá etiquetas de estado adicionales para cero o progreso parcial; solo «Objetivo cumplido» al alcanzarlo.

### RF-5 — Ubicación e interfaz

- El objetivo deberá estar en el resumen de estudio, inmediatamente después de la fila «Esta semana» y antes de «Este mes» y del mapa de calor.
- La edición deberá ser directa en la propia página: etiqueta, campo numérico en minutos y botón «Guardar».
- Los textos deberán estar en español y el diseño deberá respetar la dirección «hoja de cuaderno».
- La interfaz deberá funcionar a 320 px sin desbordamiento ni solapes.
- El campo deberá aceptar solo minutos; no deberá pedir horas ni convertir unidades.

### RF-6 — Accesibilidad

- El campo deberá tener una etiqueta asociada y un `inputmode` numérico.
- El progreso deberá exponerse como `progressbar` con `aria-valuemin="0"`, `aria-valuemax` igual al objetivo y `aria-valuenow` igual al progreso real limitado al objetivo, redondeado a 2 decimales. El nombre accesible será «Progreso del objetivo semanal».
- La información no deberá depender solo del color: el texto deberá indicar minutos, porcentaje y, si procede, «Objetivo cumplido».
- El foco deberá verse en el campo y en el botón. La barra no es interactiva y no recibe foco.
- Los mensajes de error deberán anunciarse a lectores de pantalla mediante una región `role="alert"` o `aria-live="assertive"` y mostrarse como texto visible.

### RF-7 — Actualización inmediata

- Guardar el objetivo deberá actualizar el texto, el porcentaje y la barra sin recargar.
- Guardar una sesión deberá actualizar el progreso del objetivo sin recargar y sin reiniciar el mapa de calor: se conservarán la posición del scroll y el día activo.
- Recargar la página deberá reconstruir el objetivo y el progreso desde los datos guardados.
- El sistema no deberá refrescar por temporizador ni por cambio de pestaña.

## 5. Requisitos no funcionales

- **RNF-1 — Simplicidad:** sin dependencias, librerías de gráficos ni pasos de compilación.
- **RNF-2 — Funcionamiento local:** deberá funcionar abriendo `index.html` con doble clic, sin servidor y sin conexión.
- **RNF-3 — Lógica pura:** la validación del objetivo, el rango semanal, el porcentaje y el formato de minutos deberán ser funciones puras con «hoy» explícito, sin DOM ni `localStorage`, y probarse con `node --test`.
- **RNF-4 — Tests como puerta:** no se avanza con tests en rojo; no se instalan paquetes.
- **RNF-5 — Responsive y zoom:** entre 320 px y escritorio, y con zoom al 200 %, sin recortes ni solapes.
- **RNF-6 — Coherencia visual:** el objetivo no deberá competir con el subrayado de la racha ni con el mapa.
- **RNF-7 — Idioma:** interfaz y mensajes en español.
- **RNF-8 — Privacidad:** ningún dato se enviará a ningún servidor.
- **RNF-9 — Rendimiento:** el cálculo del progreso no deberá añadir bloqueos perceptibles con miles de sesiones.
- **RNF-10 — Compatibilidad:** los datos existentes deberán seguir intactos y legibles.

## 6. Casos límite

1. **Sin objetivo:** se muestra la invitación, sin barra ni porcentaje, y el campo está vacío.
2. **Objetivo fijado y 0 minutos:** «0 de 300 min», «0 %» y barra vacía.
3. **Progreso parcial:** 145 de 300 min → «48 %».
4. **Progreso exacto:** 300 de 300 min → «100 %» y «Objetivo cumplido».
5. **Progreso por encima:** 320 de 300 min → se muestran 320 min, «100 %» y «Objetivo cumplido».
6. **Minutos decimales:** 0,5 min se suma y se muestra como «0,5»; el porcentaje es «0 %».
7. **Objetivo cambiado a mitad de semana:** el progreso se recalcula contra el nuevo objetivo, sin perder minutos.
8. **Objetivo quitado:** desaparecen barra y porcentaje, vuelve la invitación y el campo queda vacío.
9. **Cambio de semana:** el progreso vuelve a 0 en la siguiente recalculación y el objetivo sigue igual.
10. **Objetivo guardado inválido:** `null`, `""`, `"texto"`, `0`, negativo, decimal, `NaN`, `Infinity` o JSON roto → sin objetivo, app operativa y valor guardado intacto.
11. **Sesiones futuras dentro de la semana:** no suman, igual que en «Esta semana».
12. **Sesiones anteriores al lunes:** no suman.
13. **Pantalla de 320 px:** el campo, el botón y la barra siguen siendo usables y el texto de progreso y el mensaje de error no se cortan.
14. **Objetivo máximo:** 10 080 min se acepta; 10 081 se rechaza con mensaje.
15. **Dos pestañas abiertas:** la que no guarda puede quedar desactualizada hasta recargar (limitación aceptada).
16. **Página abierta pasada la medianoche o el domingo:** el progreso sigue mostrando el «hoy» del último render hasta recargar (limitación aceptada).
17. **Sesión inválida:** fecha mal formada o no real, o minutos no numéricos, no finitos o ≤ 0 → no suma; el total sigue siendo finito y ≥ 0.
18. **IDs duplicados:** todas las sesiones suman, igual que en «Esta semana».
19. **Fallo de escritura:** `setItem` lanza por cuota o modo privado → mensaje, objetivo anterior intacto y app operativa.
20. **Campo tras error:** conserva el texto inválido y el objetivo anterior sigue vigente.
21. **«Esta semana» con decimales:** muestra la misma coma decimal que el objetivo.
22. **Zoom al 200 %:** sin recortes ni solapes.
23. **Entradas no válidas en el campo:** decimal, coma, letras, signos, notación científica o espacios → mensaje; si solo hay espacios, se quita el objetivo.
24. **Objetivo de 1 min con 0,5 estudiados:** «0,5 de 1 min · 50 %» (redondeo hacia abajo de 50 %).

## 7. Fuera de alcance

- Objetivos diarios, mensuales o por materia.
- Objetivos distintos para cada semana o historial de objetivos.
- Notificaciones, recordatorios, insignias o felicitaciones automáticas.
- Rachas de cumplimiento del objetivo.
- Gráficos o comparaciones entre semanas.
- Sugerir automáticamente un objetivo.
- Exportar, importar o compartir.
- Sincronización entre dispositivos o pestañas.
- Modo oscuro o temas alternativos.
- Cambiar el formato de las sesiones guardadas.

## 8. Criterios de finalización

- [ ] Los requisitos RF-1 a RF-7 están implementados y verificados uno a uno.
- [ ] Los casos límite de la sección 6 se han probado y se comportan como se describe.
- [ ] La validación, el rango semanal, el porcentaje y el formato de minutos tienen pruebas automatizadas con `node --test`.
- [ ] Los tests están en verde sin instalar paquetes.
- [ ] Verificado en navegador con Chrome DevTools: sin errores ni avisos en consola.
- [ ] Verificado a 320 px, 375 px y con zoom al 200 %: sin desbordamiento y con el objetivo usable.
- [ ] Verificado con objetivo ausente, en curso, cumplido, superado, cambiado, quitado, corrupto y con fallo de escritura.
- [ ] Guardar una sesión actualiza el progreso sin recargar y sin reiniciar el mapa.
- [ ] «Esta semana» y el objetivo muestran los decimales con el mismo formato.
- [ ] Ningún dato de sesiones cambia de formato ni se pierde.
- [ ] `docs/constitution.md`, `AGENTS.md`, `MEMORY.md` y las specs siguen siendo coherentes.
- [ ] La spec no tiene dudas abiertas sin resolver o aceptadas explícitamente.

## 9. Decisiones cerradas

1. **Vigencia:** el objetivo es uno solo y recurrente. Se fija una vez y se
   aplica a todas las semanas; el progreso se reinicia en la siguiente
   recalculación de cada lunes y no se guarda historial de metas.
2. **Interfaz:** edición directa en el resumen, con etiqueta, campo de minutos y
   botón «Guardar» siempre visibles.
3. **Al superar el objetivo:** la barra se limita al 100 % y se muestra
   «Objetivo cumplido» con los minutos reales (por ejemplo, 320 de 300 min).
4. **Porcentaje:** se muestra siempre que haya objetivo, junto a los minutos y
   además de la barra.
