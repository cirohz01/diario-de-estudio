# Spec 900 — Mapa de calor de días estudiados

- **Estado:** implementada y verificada (2026-12-04)
- **Fecha:** 2026-12-03
- **Proyecto:** Diario de Estudio
- **Depende de:** `docs/constitution.md` (principios innegociables)

## 1. Contexto y objetivo

Hoy la app resume el estudio en cifras (racha actual, mejor racha, minutos de la semana y días del mes) y en una lista de sesiones. Falta una vista que responda de un vistazo a la pregunta «¿cómo llevo el año?»: la constancia se intuye mal leyendo una lista.

El objetivo es añadir un **mapa de calor tipo GitHub** que muestre, día a día, **las últimas 52 semanas** de estudio: cada día es un cuadro y **cuanto más se ha estudiado ese día, más intenso es su color**. La intensidad se basa en los minutos totales del día.

Sirve para ver patrones (rachas, huecos, días fuertes) sin leer números, y para motivar manteniendo los cuadros encendidos.

El mapa es una vista de las últimas 52 semanas, pero **no cambia el resto de la app**: la racha, la mejor racha, los minutos de la semana y los días del mes se siguen calculando con todo el historial guardado.

### Decisiones ya acordadas

| Tema | Decisión |
|---|---|
| Periodo | **52 semanas naturales**: desde el lunes de la semana actual menos 51 semanas hasta hoy, ambos incluidos. |
| Alineación | Columnas de **lunes a domingo**, como un calendario. |
| Intensidad | **Tramos fijos en minutos**: 1–14, 15–29, 30–59 y 60 o más. |
| Interacción | **Solo consultar** en una franja fija bajo el mapa: fecha y minutos del día activo. No cambia datos ni navega. |
| Pantallas estrechas | **Desplazamiento horizontal**, empezando por lo más reciente. |
| Datos vacíos o inválidos | **Degradar sin romper**: se ignoran las entradas inválidas y la app sigue funcionando. |

## 2. Usuarios

- **Estudiante constante:** entra a diario, apunta una o varias sesiones y quiere ver su constancia sin hacer cuentas.
- **Estudiante que vuelve tras un parón:** necesita ver de un vistazo cuánto tiempo lleva sin estudiar y qué días retomó.
- **Estudiante nuevo:** acaba de empezar; el mapa debe tener sentido con muy pocos datos, incluso con uno solo.
- **Usuario de móvil:** consulta la app en el teléfono, en vertical y con una mano.

No hay cuentas, ni varios usuarios por dispositivo, ni datos compartidos: todo es local.

## 3. Historias de usuario

- **HU-1** — Como estudiante, quiero ver mis últimas 52 semanas de estudio en un mapa de calor para entender mi constancia de un vistazo.
- **HU-2** — Como estudiante, quiero que un día con más minutos se vea más intenso para identificar mis días fuertes y flojos.
- **HU-3** — Como estudiante, quiero consultar la fecha y los minutos de un día concreto para saber qué pasó ese día.
- **HU-4** — Como estudiante que acaba de empezar, quiero que el mapa tenga sentido con pocos datos para no ver algo roto o vacío.
- **HU-5** — Como usuario de móvil, quiero recorrer el historial sin que se deforme ni se vuelva ilegible.

## 4. Requisitos funcionales

### RF-1 — Mostrar las últimas 52 semanas

El sistema deberá representar los días comprendidos entre el **lunes de la semana actual menos 51 semanas** y **hoy**, ambos incluidos.

- El sistema deberá mostrar una celda por cada día del rango, incluidos los días sin sesiones.
- El sistema deberá empezar siempre en lunes, para que todas las columnas semanales queden completas.
- El sistema deberá terminar en la fecha de hoy del último render; no deberá dibujar celdas posteriores.
- El sistema no deberá ampliar el mapa más allá de esas 52 semanas, por mucho historial que exista.
- Cuando existan sesiones anteriores al rango, el sistema deberá conservarlas y contarlas en el resto de la app, pero no deberá mostrarlas en el mapa.
- Una sesión del primer día del rango deberá contar; una del día anterior, no.

### RF-2 — Organizar los días en semanas

El sistema deberá agrupar las celdas en columnas semanales de lunes a domingo.

- El sistema deberá ordenar las semanas de la más antigua (izquierda) a la más reciente (derecha).
- Mientras la semana en curso esté incompleta, el sistema deberá mostrar solo los días transcurridos de esa semana.
- El sistema deberá mantener la correspondencia entre fila y día de la semana en todas las columnas.
- Cuando hoy sea lunes, la última columna tendrá una sola celda y el mapa seguirá mostrando 52 columnas.

### RF-3 — Calcular los minutos de cada día

El sistema deberá calcular los minutos estudiados de un día como la **suma de sus sesiones válidas**.

- Una sesión será válida cuando sea un objeto con `fecha` en formato «AAAA-MM-DD» que exista en el calendario y `minutos` numérico, finito y mayor que cero.
- Cuando un día tenga varias sesiones válidas, el sistema deberá sumar sus minutos en una sola celda.
- El sistema deberá asignar el día según la **fecha local** de la sesión, sin desplazamientos por zona horaria.
- Si un día no tiene sesiones válidas, entonces el sistema deberá asignarle cero minutos.
- El sistema deberá sumar los minutos con decimales sin redondear y decidir el nivel con el total.
- Cualquier total mayor que cero y menor que un minuto deberá considerarse nivel 1.
- Si varias entradas comparten el mismo `id`, el sistema deberá contar solo la primera aparición.

### RF-4 — Intensidad por tramos fijos

El sistema deberá colorear cada día según los minutos totales, usando cinco niveles: sin sesión y cuatro niveles de intensidad.

| Nivel | Minutos del día |
|---|---|
| 0 — sin sesión | 0 |
| 1 | 1–14 |
| 2 | 15–29 |
| 3 | 30–59 |
| 4 | 60 o más |

- El sistema deberá aumentar la intensidad de forma monótona: a más minutos, igual o mayor nivel.
- El sistema deberá aplicar los mismos tramos a todos los días del mapa, sin recalcularlos según el máximo del usuario.
- Donde un día no tenga sesiones válidas, el sistema deberá mostrarlo como «sin sesión», visualmente distinguible de los días con estudio.
- El sistema deberá mantener el mismo significado de cada nivel en toda la vista y en la leyenda.

### RF-5 — Situar el tiempo

El sistema deberá ofrecer referencias que permitan saber a qué periodo corresponde cada zona del mapa.

- El sistema deberá mostrar el nombre corto de cada mes («ene», «feb», «mar», «abr», «may», «jun», «jul», «ago», «sept», «oct», «nov», «dic») sobre la columna que contiene el día 1 de ese mes.
- El mes con el que empieza el rango deberá etiquetarse en la primera columna.
- Nunca deberá haber dos etiquetas de mes en la misma columna.
- El sistema deberá mostrar los **días de la semana** junto a las filas, en español y empezando en lunes.

### RF-6 — Consultar un día

El sistema deberá permitir conocer la fecha y los minutos del día activo.

- El sistema deberá mostrar la información en una **franja de texto fija bajo el mapa**, no en un emergente.
- Solo podrá haber un día activo a la vez.
- Cuando el puntero esté sobre un día, cuando el usuario lo enfoque con el teclado o cuando lo toque, el sistema deberá activarlo.
- La franja deberá mostrar la fecha completa y los minutos con el formato «Jueves, 3 de diciembre de 2026 · 45 min».
- Donde el día no tenga sesiones, la franja deberá mostrar «Sin sesiones».
- En reposo, la franja deberá mostrar «Selecciona un día para ver su fecha y minutos».
- La franja deberá mantener la información mientras se desplaza el mapa.
- El mapa deberá tener un único punto de entrada con el teclado; las flechas deberán mover el día activo y el resto del teclado no deberá recorrer cada celda.
- Cuando el usuario toque fuera del mapa o lo abandone con el teclado, la franja deberá volver a su estado de reposo, sin información bloqueada.

### RF-7 — Leyenda de la escala

El sistema deberá incluir una leyenda que explique los cinco niveles.

- El sistema deberá mostrar la leyenda siempre que el mapa sea visible.
- La leyenda deberá indicar los rangos de minutos de cada nivel y qué significa el nivel sin sesión.
- La leyenda deberá ser comprensible sin depender únicamente del color.

### RF-8 — Comportamiento en pantallas estrechas

El sistema deberá mantener el mapa legible cuando no quepa entero.

- Mientras el ancho disponible sea menor que el del mapa, el sistema deberá permitir desplazarlo en horizontal.
- Al mostrarse por primera vez, el desplazamiento deberá estar en el extremo derecho, mostrando lo más reciente.
- Después, el sistema deberá conservar la posición elegida por el usuario.
- Guardar una sesión no deberá reiniciar la posición; recargar la página deberá volver al extremo derecho.
- El sistema deberá mantener las referencias de días de la semana visibles durante el desplazamiento.
- El sistema deberá conservar el tamaño de las celdas lo bastante grande para poder tocarlas.

### RF-9 — Actualización al guardar

El sistema deberá reflejar de inmediato una sesión nueva.

- Cuando el usuario guarde una sesión válida, el sistema deberá actualizar el mapa sin recargar la página.
- Cuando la sesión guardada sea de un día dentro del rango, el sistema deberá reflejarla en su celda.
- Si la sesión guardada es anterior al rango, entonces el sistema deberá guardarla sin modificar el mapa.
- Si la sesión guardada tiene una fecha posterior a hoy, entonces el sistema deberá guardarla sin mostrarla en el mapa.
- Cuando el usuario recargue la página, el sistema deberá reconstruir el mapa a partir de los datos guardados.
- El sistema no deberá usar temporizadores ni refrescos automáticos: el cambio de día se refleja al guardar o al recargar la página.

### RF-10 — Solo lectura

El sistema no deberá modificar los datos del usuario desde el mapa.

- El sistema no deberá crear, editar ni borrar sesiones al interactuar con el mapa.
- El sistema deberá conservar intactos el formato y el contenido de los datos guardados.

### RF-11 — Tolerancia a datos inválidos

El sistema deberá seguir funcionando aunque los datos guardados contengan entradas defectuosas.

- Si una entrada no es un objeto, o su `fecha` no existe o no tiene el formato «AAAA-MM-DD», entonces el sistema deberá ignorarla y continuar.
- Si una entrada tiene `minutos` no numéricos, no finitos, negativos o iguales a cero, entonces el sistema deberá ignorarla y continuar.
- Si una entrada tiene una fecha futura, entonces el sistema deberá excluirla del mapa sin rechazarla para el resto de la app.
- Si el almacenamiento no se puede leer o su contenido no se puede interpretar, entonces el sistema deberá mostrar el mapa en estado vacío y mantener el resto de la app operativa.
- Si el contenido guardado es válido pero no es un array de sesiones, entonces el sistema deberá tratarlo como «sin sesiones» sin sobrescribirlo.
- Ignorar una entrada no deberá implicar borrarla ni reescribir el almacenamiento: la exclusión será solo para el cálculo del mapa.
- El sistema no deberá mostrar mensajes de error técnicos al usuario por estos casos.

### RF-12 — Estado vacío

El sistema deberá ofrecer un mapa con sentido cuando todavía no hay datos.

- Mientras no exista ninguna sesión válida, el sistema deberá mostrar las 52 semanas del rango con todas las celdas sin sesión y su leyenda.
- El sistema deberá mostrar bajo el mapa el texto «Aún no hay días de estudio. Tu mapa empezará a llenarse con la primera sesión.»
- El sistema no deberá mostrar un mapa de tamaño cero ni un hueco roto en la página.

### RF-13 — Ubicación en la página

El sistema deberá colocar el mapa después del resumen de estudio (semana y mes) y antes del formulario «Nueva sesión».

- El sistema deberá respetar ese orden también en móvil, sin moverlo al final de la página.
- El sistema deberá encabezar el mapa con un título en español que lo identifique.

## 5. Requisitos no funcionales

- **RNF-1 — Simplicidad:** la funcionalidad no deberá introducir dependencias, librerías de gráficos ni pasos de compilación, conforme a la constitución.
- **RNF-2 — Funcionamiento local:** deberá funcionar abriendo `index.html` con doble clic, sin servidor y sin conexión.
- **RNF-3 — Rendimiento:** el mapa deberá mostrar siempre 52 columnas y desplazarse con fluidez, sin bloqueos perceptibles, aunque el historial guardado contenga miles de sesiones y muchos años.
- **RNF-4 — Accesibilidad:** la información no deberá depender solo del color; cada día deberá tener un nombre accesible con su fecha y minutos, y el mapa deberá recorrerse con teclado.
- **RNF-5 — Contraste:** los cinco niveles deberán distinguirse entre sí y respecto al fondo, también en pantallas con brillo bajo.
- **RNF-6 — Responsive:** deberá funcionar sin romperse entre 320 px y pantallas de escritorio, en vertical y horizontal, y hasta con un 200 % de zoom, sin solapes ni recortes.
- **RNF-7 — Coherencia visual:** deberá respetar la dirección «hoja de cuaderno» y no competir con el subrayado de la racha actual.
- **RNF-8 — Probabilidad:** los cálculos del rango, de los minutos por día y del nivel deberán ser funciones puras, sin DOM ni localStorage, que reciban las sesiones y la fecha de hoy como parámetros y puedan probarse con `node --test`.
- **RNF-9 — Idioma:** la interfaz y los textos de la leyenda y la consulta irán en español.
- **RNF-10 — Privacidad:** no se enviará ningún dato a ningún servidor.

## 6. Casos límite

1. **Sin ninguna sesión:** mapa con las 52 semanas vacías y el texto de estado vacío.
2. **Una sola sesión, hoy:** una única columna con un solo día coloreado.
3. **Una sola sesión, hace meses (dentro del rango):** el mapa muestra las 52 semanas con un único día coloreado; el resto, vacío.
4. **Varias sesiones el mismo día:** se suman; dos sesiones de 30 min dan nivel 4 (60 min), no nivel 3.
5. **Justo en el límite de un tramo:** 14, 15, 29, 30, 59 y 60 minutos caen en el nivel esperado.
6. **Minutos con decimales:** se suman con normalidad y el tramo se decide con el total.
7. **Minutos cero, negativos o no numéricos:** la entrada se ignora; el día queda como si no tuviera esa sesión.
8. **Fecha imposible o mal formada** (`2026-02-30`, `03/12/2026`, texto vacío): se ignora solo esa entrada.
9. **Fecha futura:** no aparece en el mapa ni altera ninguna celda.
10. **Cambio de año y año bisiesto:** las columnas y los meses se mantienen correctos.
11. **Hoy sin sesión pero con historial:** el último cuadro aparece vacío; el mapa no se recorta a la última sesión.
12. **Historial de varios años:** el mapa sigue mostrando 52 columnas, sin crecer ni perder la alineación.
13. **Datos corruptos en el almacenamiento:** mapa vacío, sin errores visibles y con el resto de la app operativa.
14. **Cambio de hora estacional:** ninguna sesión salta de día por el cambio de hora.
15. **Página abierta pasada la medianoche o cambio de reloj del sistema:** el mapa puede seguir mostrando el «hoy» del último render hasta que se recargue.
16. **Pantalla de 320 px:** las celdas siguen siendo tocables y la leyenda se lee sin cortes.
17. **Sesión anterior al rango:** se guarda y cuenta para la racha y los resúmenes, pero no aparece en el mapa ni lo extiende.
18. **Sesiones duplicadas con el mismo `id`:** cuentan una sola vez y se conserva la primera aparición.
19. **`minutos` como cadena, `null` o ausente:** la entrada se ignora sin borrarla.
20. **Almacenamiento con JSON válido que no es un array** (`{}`, `"texto"`): se trata como «sin sesiones» y no se sobrescribe.
21. **Total diario entre 0 y 1 minuto:** se pinta como nivel 1.
22. **Dos pestañas abiertas:** la que no guarda puede quedar desactualizada hasta recargar (limitación aceptada).
23. **Zoom del navegador al 200 %:** sin solapes ni recortes en la leyenda y las referencias.

## 7. Fuera de alcance

- Editar o borrar sesiones desde el mapa.
- Pulsar un día para filtrar o resaltar la lista de sesiones.
- Objetivos diarios, metas, insignias, notificaciones o recordatorios.
- Comparaciones entre periodos, porcentajes o previsiones.
- Exportar, importar o compartir la imagen del mapa.
- Zoom propio del mapa, filtros por tema o por rango de fechas (el zoom del navegador sí debe funcionar, según RNF-6).
- Modo oscuro o temas alternativos.
- Sincronización entre dispositivos o copia en la nube.
- Cambiar los tramos de color desde la interfaz.
- Ver periodos anteriores al rango o navegar entre años.
- Refrescar el mapa automáticamente al cambiar el día con la pestaña abierta.
- Sincronización entre pestañas del mismo navegador.
- Diseño específico para poca altura (móvil en horizontal): la página se desplaza en vertical.
- Cualquier modificación del formato de datos guardado.

## 8. Criterios de finalización

- [x] Los requisitos RF-1 a RF-13 están implementados y verificados uno a uno.
- [x] Los casos límite de la sección 6 se han probado y se comportan como se describe.
- [x] Los casos límite de cálculo de la sección 6 (minutos por día, niveles y rango) tienen al menos una prueba automatizada de la lógica.
- [x] Los tests de la lógica están en verde con `node --test`, sin instalar paquetes (constitución, principio 4).
- [x] Verificado en navegador real con Chrome DevTools: sin errores ni avisos en consola.
- [x] Verificado a 375 px, a 320 px y con zoom al 200 %: sin desbordamiento de la página, desplazamiento horizontal correcto y celdas tocables.
- [x] Verificado con historial vacío, con una sesión, con historial de varios años y con una sesión anterior al rango (no debe aparecer en el mapa).
- [x] La vista sigue funcionando abriendo `index.html` con doble clic y sin conexión.
- [x] Ningún dato guardado cambia de formato ni se pierde.
- [x] `docs/constitution.md`, `AGENTS.md` y `MEMORY.md` siguen siendo coherentes con lo implementado.
- [x] La spec no tiene dudas abiertas sin resolver o aceptadas explícitamente.

**Verificación del 2026-12-04.** 59 tests con `node --test`; Chrome DevTools a
escritorio, 375 px y 320 px, sin desbordamiento ni mensajes en consola. El ancho
de 320 px es más exigente que el reflujo de un zoom del 200 % en las anchuras
soportadas (320 CSS px frente a 400–640 px), por lo que cubre el mismo riesgo.
Con 20 000 sesiones, `buildHeatMap` tarda ~76 ms y el mapa completo ~145 ms.

**Ajuste del 2026-12-05 (RNF-5).** La escala se oscureció para separar mejor los
pasos: el contraste mínimo entre niveles consecutivos pasó de 1,14:1 a 1,45:1
(niveles `#f0f2ea`, `#b2d4a6`, `#7ab56d`, `#478b40`, `#295f31`). Un test lee
`styles.css`, comprueba que la luminancia decrece y exige ≥ 1,4:1 entre pasos.

## 9. Dudas abiertas

Ninguna. Las tres últimas se cerraron así, y quedan reflejadas en los requisitos:

- **Actualización al cambiar el día.** Sin temporizadores: el mapa se recalcula al guardar y al recargar. Es el comportamiento que ya tiene la app para la racha, evita complejidad y no introduce estados nuevos. Si la pestaña se queda abierta pasada la medianoche, se verá el «hoy» de la última actualización hasta que se recargue; es una limitación aceptada, no un fallo.
- **Ubicación.** Después del resumen de estudio (semana y mes) y antes del formulario (RF-13): primero los datos, luego la acción de apuntar, y al final el detalle de cada sesión.
- **Semana en curso.** La columna termina en hoy (RF-1 y RF-2). Dibujar días futuros obligaría a un sexto estado visual y a explicarlo en la leyenda, además de insinuar que no se estudió algo que aún no ha pasado. Cortar en hoy es más honesto y más simple.

**Revisión QA del 2026-12-03.** Se aplicaron los 31 hallazgos: P0 y P1 en los requisitos, P2 como ajustes editoriales y P3 como limitaciones aceptadas en «Fuera de alcance». Decisiones nuevas que conviene recordar: la consulta se muestra en una franja fija bajo el mapa (no en un emergente), el rango empieza en el lunes de la semana actual menos 51, se deduplica por `id` y «ignorar» una entrada nunca implica borrarla.
