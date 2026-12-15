# Plan técnico 900 — Mapa de calor de días estudiados

- **Estado:** implementado y verificado (2026-12-04)
- **Fecha:** 2026-12-04
- **Spec:** `specs/900-heat-map/spec.md` — estado «lista para planificar», §9 sin dudas abiertas
- **Constitución:** `docs/constitution.md` — 6 principios innegociables
- **Regla de esta fase:** este documento se redactó antes de implementar. La implementación se hizo después y se verificó el 2026-12-04; los desvíos están reflejados en §3.4 y §5.1.

## 0. Resumen

El mapa de calor es una vista de solo lectura de las últimas 52 semanas. La lógica
nueva se concentra en funciones puras que reciben las sesiones y `today`
(«AAAA-MM-DD») y devuelven una estructura de semanas y días con minutos y nivel.
La interfaz solo pinta esa estructura, gestiona el desplazamiento y la consulta de
un día. No se añaden dependencias, archivos de producción ni pasos de compilación.

## 1. Archivos que se crean o modifican

| Archivo | Acción | Responsabilidad |
|---|---|---|
| `index.html` | Modificar | Insertar la sección del mapa entre el resumen (semana/mes) y el formulario «Nueva sesión». Contiene la estructura fija: título, eje de días, contenedor con desplazamiento, franja de consulta, leyenda y mensaje de estado vacío. |
| `styles.css` | Modificar | Estilos del mapa: rejilla de 52 columnas, celdas, cinco niveles, eje fijo de días, fila de meses, desplazamiento horizontal, franja, leyenda, foco y ajustes responsive. |
| `app.js` | Modificar | Añadir el bloque de lógica pura del mapa, el pintado de la rejilla, la consulta del día activo y el teclado. Enganchar el mapa a `renderizar()`. No se tocan las funciones de racha, semana, mes ni lista, salvo el pequeño refuerzo de lectura de almacenamiento indicado en §3.6. |
| `tests/heat-map.test.js` | Crear | Pruebas automáticas de la lógica pura con `node --test`. No es un archivo de producción ni se carga desde `index.html`. |
| `MEMORY.md` | Modificar al terminar | Estado, decisiones del mapa, comandos de test y verificación manual. |
| `AGENTS.md` | Modificar una línea | Dejar constancia de que las pruebas de lógica viven en `tests/` y se ejecutan con `node --test`; los tres archivos de producción siguen siendo `index.html`, `styles.css` y `app.js`. |
| `specs/900-heat-map/plan.md` | Crear | Este documento. |

No se crea ningún archivo de producción adicional: se mantiene la regla de tres
archivos y el funcionamiento con doble clic (`file://`).

## 2. Flujo de datos

```
renderizar()
  -> cargarSesiones()                  (localStorage, tolerante a errores)
  -> today = fechaDeHoy()              (única llamada a new Date())
  -> cálculos existentes (racha, semana, mes, lista)
  -> renderMap(sessions, today)
       -> buildHeatMap(sessions, today)   (lógica pura)
       -> pinta meses, semanas y celdas
       -> conserva o recoloca el desplazamiento
       -> reaplica el día activo si sigue existiendo
```

El mapa nunca escribe en `localStorage`. La única escritura sigue siendo la del
formulario al guardar una sesión. Guardar llama a `renderizar()`, que vuelve a
calcular el mapa con el `today` de ese render.

## 3. Lógica pura

Convención: el código nuevo usa nombres en inglés (principio 6 de la constitución).
No se renombran las funciones existentes en español para no reescribir lo que ya
funciona. Todas las funciones de esta sección son puras: no tocan DOM ni
`localStorage`, no leen la fecha del sistema y reciben `today` como parámetro.

### 3.1 Fechas

- `isValidDate(text) -> boolean`
  - Debe ser una cadena con forma exacta `AAAA-MM-DD`.
  - Debe existir en el calendario: se construye con
    `new Date(año, mes - 1, día)` (hora local) y se comprueba que los tres
    componentes coinciden. Así `2026-02-30` y `2025-02-29` son inválidos y
    `2024-02-29` es válido.
  - Rechaza `03/12/2026`, `2026-2-3`, texto vacío, `null` y números.
- `parseLocalDate(text) -> Date | null`
  - Devuelve la fecha local o `null` si `isValidDate` es falso.
- `addDays(text, days) -> string`
  - Suma días con `setDate` sobre una fecha local y devuelve `AAAA-MM-DD`.
  - Es la base de las flechas del teclado; soporta cambios de mes, año, bisiesto
    y cambio de hora estacional sin desplazar el día.
- `rangeStart(today) -> string`
  - Lunes de la semana de `today` menos 51 semanas (357 días).
  - Si `today` no es válido, devuelve `""`; el llamador lo trata como mapa vacío.
- `buildWeeks(today) -> string[][]`
  - 52 posiciones. Cada posición es una semana y contiene solo los días que ya
    han ocurrido, de lunes a domingo. La última semana puede tener entre 1 y 7
    días; nunca hay días posteriores a `today`.
  - La primera fecha es lunes y la última es `today`. Máximo: 364 días.
- `monthShort(text) -> string`
  - Devuelve `ene`, `feb`, `mar`, `abr`, `may`, `jun`, `jul`, `ago`, `sept`,
    `oct`, `nov`, `dic` (con `sept`, como pide RF-5).

### 3.2 Sesiones y minutos

- `isValidSession(session) -> boolean`
  - Debe ser un objeto no nulo y no un array.
  - `fecha` debe ser una cadena que pase `isValidDate`.
  - `minutos` debe ser de tipo `number`, finito y mayor que cero. Una cadena,
    `null`, `undefined`, `NaN`, `Infinity`, cero o un negativo invalidan la entrada.
  - `id` no es obligatorio para que la sesión sea válida; solo se usa para
    deduplicar cuando existe.
- `isUsableId(id) -> boolean`
  - Cadena no vacía o número finito. `null`, `undefined`, objetos y arrays no
    identifican una sesión y no se deduplican entre sí.
- `minutesByDay(sessions, today) -> Map<string, number>`
  - Si `sessions` no es un array, devuelve un `Map` vacío.
  - Recorre en orden. Para cada entrada: valida, descarta fechas posteriores a
    `today`, deduplica por `id` utilizable (gana la primera aparición que cuenta
    para el mapa: válida y no futura) y suma los minutos del día.
  - Interpretación de «primera aparición»: una entrada inválida o futura no
    reserva el `id`. Si lo reservara, podría ocultar una sesión que sí debe
    verse; el resto de la app no se ve afectado.
  - Suma exacta, sin redondear. Varias sesiones del mismo día se acumulan.
  - Las sesiones anteriores al rango del mapa sí entran en este `Map`; el filtro
    por rango se hace al construir el mapa. Así la función sirve para calcular
    totales y se prueba por separado.

### 3.3 Niveles y mapa

- `levelForMinutes(minutes) -> 0..4`
  - `0` si no es finito o es `<= 0`; `1` si `0 < minutos < 15`; `2` si
    `15 <= minutos < 30`; `3` si `30 <= minutos < 60`; `4` si `>= 60`.
  - Un total positivo menor que 1 cae en nivel 1 (RF-3 y caso límite 21).
- `monthLabels(weeks) -> (string | null)[]`
  - Acepta 52 semanas de fechas `"AAAA-MM-DD"` o las celdas `{ fecha, minutos, nivel }` de `buildHeatMap`; en ambos casos lee `fecha`.
  - Una etiqueta por columna (52). La primera columna lleva el mes de la primera
    fecha del rango.
  - Cada columna que contiene un día 1 recibe la etiqueta de ese mes.
  - Si el día 1 de otro mes cae en la primera columna (que ya lleva el mes de
    inicio), esa etiqueta se desplaza a la columna siguiente, que ya pertenece a
    ese mes. Es el único conflicto posible y evita dos etiquetas en una columna.
  - Nunca hay dos etiquetas en la misma columna.
- `buildHeatMap(sessions, today) -> { start, end, weeks, hasAnyValidSession, hasDataInRange }`
  - `weeks` es un array de 52 semanas; cada semana es un array de celdas
    `{ fecha, minutos, nivel }`, solo con días reales (sin huecos futuros).
  - `hasAnyValidSession`: existe al menos una sesión válida en cualquier fecha
    (incluidas anteriores al rango o futuras). Decide el mensaje de RF-12.
  - `hasDataInRange`: alguna celda del rango tiene minutos > 0. Útil para tests
    y para diagnósticos; no decide el mensaje de vacío.
  - Si `today` es inválido o `sessions` no es un array, devuelve
    `{ start: "", end: "", weeks: [], hasAnyValidSession: false,
    hasDataInRange: false }`, sin lanzar excepciones.

### 3.4 Textos y navegación

- `formatMinutes(minutes) -> string`
  - Solo para mostrar. Redondea a 2 decimales y usa coma decimal
    (`45`, `0,5`, `1,25`). Si el total es positivo pero menor que `0,01`,
    devuelve `<0,01` para no mostrar un falso cero.
  - El nivel y la suma nunca usan este redondeo.
- `formatDayInfo(date, minutes) -> string`
  - `fechaLegible(date) + " · " + formatMinutes(minutes) + " min"` si hay minutos.
  - `fechaLegible(date) + " · Sin sesiones"` si no los hay.
  - Ejemplo exacto de RF-6: `Jueves, 3 de diciembre de 2026 · 45 min`.
- `formatDayLabel(date, minutes) -> string`
  - Texto accesible de la celda: fecha completa y minutos o «sin sesiones».
- `moveDay(date, delta, start, end) -> string`
  - Suma `delta` días y recorta al intervalo `[start, end]`. Se usa con ±1
    (izquierda/derecha) y ±7 (arriba/abajo). Si el resultado se sale, devuelve el
    extremo correspondiente.
- `cellId(date) -> string`
  - `"mapa-dia-" + date`, para `aria-activedescendant`.

### 3.5 Estado de interfaz (no puro)

Vive en `app.js` junto al resto del render, no en las funciones anteriores:

- `activeDate`: fecha del día activo o `null`.
- `dayElements`: `Map` de fecha a botón, reconstruido en cada pintado.
- `currentMap`: último resultado de `buildHeatMap`, para conocer `start` y `end`
  sin volver a calcular.
- `mapHasRendered`: booleano para distinguir la primera pintada (ir al extremo
  derecho) de las siguientes (conservar la posición).

### 3.6 Único cambio en código existente

`cargarSesiones()` ya captura errores de `JSON.parse`, pero no los de
`localStorage.getItem`. RF-11 exige que un almacenamiento ilegible no rompa la
app. Se envuelve también la lectura en `try/catch` y se devuelve `[]`. No cambia
el formato, no escribe nada y no altera el comportamiento con datos válidos.

## 4. Algoritmo en pseudocódigo

### 4.1 Rango y semanas

```
FUNCIÓN rangeStart(today):
  SI no isValidDate(today): DEVOLVER ""
  fecha = parseLocalDate(today)
  diasDesdeLunes = (fecha.getDay() + 6) % 7
  fecha.setDate(fecha.getDate() - diasDesdeLunes - 51*7)
  DEVOLVER formatearFecha(fecha)

FUNCIÓN buildWeeks(today):
  inicio = rangeStart(today)
  SI inicio == "": DEVOLVER []
  fecha = parseLocalDate(inicio)
  semanas = []
  PARA s = 0 HASTA 51:
    semana = []
    PARA d = 0 HASTA 6:
      texto = formatearFecha(fecha)
      SI texto <= today: semana.añadir(texto)
      fecha.setDate(fecha.getDate() + 1)
    semanas.añadir(semana)
  DEVOLVER semanas
```

La comparación de fechas se hace como texto `AAAA-MM-DD`, que ordena igual que
el calendario. El avance se hace siempre con `setDate` en hora local.

### 4.2 Minutos por día

```
FUNCIÓN minutesByDay(sesiones, today):
  totales = Map vacío
  SI sesiones no es array: DEVOLVER totales
  idsVistos = Set vacío
  PARA cada entrada EN sesiones:
    SI no isValidSession(entrada): CONTINUAR
    SI entrada.fecha > today: CONTINUAR          // futura: fuera del mapa
    SI isUsableId(entrada.id):
      SI idsVistos.tiene(entrada.id): CONTINUAR  // primera válida gana
      idsVistos.añadir(entrada.id)
    totales[entrada.fecha] += entrada.minutos
  DEVOLVER totales
```

Orden deliberado: validar, descartar futuras y después deduplicar. Una entrada
inválida no puede ocultar una sesión válida posterior con el mismo `id`.

### 4.3 Mapa completo

```
FUNCIÓN buildHeatMap(sesiones, today):
  SI no isValidDate(today) O sesiones no es array:
    DEVOLVER { start: "", end: "", weeks: [],
               hasAnyValidSession: false, hasDataInRange: false }
  totales = minutesByDay(sesiones, today)
  semanasBase = buildWeeks(today)
  semanas = []
  PARA cada semanaBase:
    semana = []
    PARA cada fecha:
      minutos = totales[fecha] o 0
      semana.añadir({ fecha, minutos, nivel: levelForMinutes(minutos) })
    semanas.añadir(semana)
  DEVOLVER {
    start: rangeStart(today),
    end: today,
    weeks: semanas,
    hasAnyValidSession: sesiones.some(isValidSession),
    hasDataInRange: alguna celda de semanas tiene minutos > 0
  }
```

### 4.4 Etiquetas de mes

```
FUNCIÓN monthLabels(semanas):
  etiquetas = array de 52 con null
  SI semanas vacío: DEVOLVER etiquetas
  etiquetas[0] = monthShort(semanas[0][0])
  PARA i = 0 HASTA 51:
    PARA cada fecha EN semanas[i]:
      SI fecha no termina en "-01": CONTINUAR
      mes = monthShort(fecha)
      SI i == 0 Y mes == etiquetas[0]: CONTINUAR
      SI etiquetas[i] == null:
        etiquetas[i] = mes
      SINO SI etiquetas[i] != mes Y i+1 < 52:
        etiquetas[i+1] = mes     // conflicto de la primera columna
  DEVOLVER etiquetas
```

### 4.5 Navegación con teclado

```
AL PULSAR flecha:
  SI no hay día activo: activateDay(today)
  delta = izquierda -1 | derecha +1 | arriba -7 | abajo +7
  nuevo = moveDay(activo, delta, currentMap.start, currentMap.end)
  SI nuevo != activo: activateDay(nuevo, desplazar=true)
  preventDefault()
```

## 5. Cómo se pinta en la interfaz

### 5.1 Estructura HTML

La sección se inserta en `index.html` justo después de `.resumen` y antes del
primer `.bloque` del formulario (RF-13). Lleva la clase `bloque mapa-calor` para
heredar el espaciado y el borde superior respecto al formulario.

```
<section class="bloque mapa-calor" aria-labelledby="mapa-titulo">
  <h2 id="mapa-titulo">Mapa de calor</h2>

  <div class="mapa-calor__marco">
    <div class="mapa-calor__eje" aria-hidden="true">
      <span>lun</span>
      <span>mar</span>
      ...
      <span>dom</span>
    </div>

    <div class="mapa-calor__scroll" id="mapa-scroll" role="grid" tabindex="0"
         aria-label="Mapa de calor de las últimas 52 semanas"
         aria-rowcount="52" aria-colcount="7">
      <div class="mapa-calor__ancho" role="presentation">
        <div class="mapa-calor__meses" id="mapa-meses" aria-hidden="true"
             role="presentation"></div>
        <div class="mapa-calor__rejilla" id="mapa-rejilla" role="presentation"></div>
      </div>
    </div>
  </div>

  <p class="mapa-calor__franja" id="mapa-franja" aria-live="polite">
    Selecciona un día para ver su fecha y minutos
  </p>

  <ul class="mapa-calor__leyenda" aria-label="Leyenda de intensidad">
    <li><span class="mapa-calor__muestra mapa-calor__muestra--0" aria-hidden="true"></span>Sin sesión</li>
    <li><span class="mapa-calor__muestra mapa-calor__muestra--1" aria-hidden="true"></span>1–14 min</li>
    <li><span class="mapa-calor__muestra mapa-calor__muestra--2" aria-hidden="true"></span>15–29 min</li>
    <li><span class="mapa-calor__muestra mapa-calor__muestra--3" aria-hidden="true"></span>30–59 min</li>
    <li><span class="mapa-calor__muestra mapa-calor__muestra--4" aria-hidden="true"></span>60+ min</li>
  </ul>

  <p class="mapa-calor__vacio" id="mapa-vacio" hidden>
    Aún no hay días de estudio. Tu mapa empezará a llenarse con la primera sesión.
  </p>
</section>
```

El eje de días es una columna vertical a la izquierda, fuera del contenedor con
scroll: al desplazar en horizontal, «lun…dom» sigue visible. Cada elemento de la
leyenda lleva una muestra visual de su nivel, pero el texto es el que da el
significado sin depender del color (RF-7).

### 5.2 Pintado de la rejilla

`renderMap(sessions, today)` hace, en este orden:

1. `currentMap = buildHeatMap(sessions, today)`.
2. Vacía `#mapa-meses` y `#mapa-rejilla` con `replaceChildren`.
3. Pinta 52 etiquetas de mes (una por columna; vacías donde no hay etiqueta).
4. Para cada semana, crea un `div` con `role="row"` y clase `semana`. Dentro,
   un `button` por día con:
   - `type="button"`, `role="gridcell"`, `tabindex="-1"`,
     clase `dia dia--nivel-N`;
   - `data-fecha`, `data-minutos` (total exacto) e `id` de `cellId(fecha)`;
   - `aria-label` de `formatDayLabel(fecha, minutos)`.
   La última semana tendrá solo los días transcurridos; no se crean celdas
   futuras (RF-1 y RF-2).
5. `#mapa-vacio.hidden = currentMap.hasAnyValidSession`.
6. Si `activeDate` sigue existiendo, lo reaplica; si no, vuelve al estado de
   reposo.
7. Desplazamiento: si es la primera pintada (`mapHasRendered` falso), lleva
   `#mapa-scroll` al extremo derecho; si no, restaura el `scrollLeft` capturado
   antes de vaciar la rejilla. Después marca `mapHasRendered = true`.

No se usa `innerHTML` con datos: las celdas y etiquetas se crean con
`createElement` y `textContent`. Los 364 botones se construyen en un
`DocumentFragment` y se insertan de una vez (RNF-3).

### 5.3 Consulta de un día

- `#mapa-franja` es una franja fija bajo el mapa, nunca un emergente (RF-6).
- En reposo muestra el texto exacto de la spec.
- Al pasar el ratón por una celda (`pointerover` con `pointerType === "mouse"`),
  al hacer clic/toque o al enfocar con el teclado, se activa ese día:
  - se quita `dia--activo` del anterior y se pone en el nuevo;
  - se actualiza `aria-activedescendant` con el `id` de la celda;
  - se escribe en la franja `formatDayInfo(fecha, minutos)`.
- El día activo es único. La franja se mantiene al desplazar el mapa.
- Al tocar/clickar fuera del área de desplazamiento del mapa, o al abandonar la
  rejilla con el teclado (`focusout` fuera), se vuelve al texto de reposo y se
  limpia `aria-activedescendant`.
- Salir con el ratón de la rejilla no borra la franja: la spec solo exige el
  reposo al tocar fuera o al abandonar con el teclado, y así se puede leer la
  franja sin que parpadee.

### 5.4 Teclado y accesibilidad

- El contenedor con scroll (`#mapa-scroll`, `role="grid"`) es el único punto de
  entrada con `Tab` (`tabindex="0"`). Así el foco no obliga a recolocar el
  desplazamiento. Las celdas tienen `tabindex="-1"`: no se recorren una a una con
  `Tab` (RF-6).
- Al recibir foco, se activa `today` si no hay día activo.
- Flechas: izquierda/derecha ±1 día; arriba/abajo ±7 días. Se recorta al rango y
  se hace `preventDefault` para no desplazar la página.
- La celda activa se desplaza a la vista con `scrollIntoView({ block: "nearest",
  inline: "nearest" })`, de modo que el teclado también recorre el historial.
- `role="grid"` en `#mapa-scroll`, `role="row"` en cada semana y
  `role="gridcell"` en cada botón. Cada celda tiene un `aria-label` completo con
  fecha y minutos; el eje de días y la fila de meses son `aria-hidden` para no
  duplicar. `aria-activedescendant` se actualiza en `#mapa-scroll`.
- `#mapa-franja` tiene `aria-live="polite"`, así cada cambio de día se anuncia.
- El anillo de foco de la celda activa se dibuja por dentro (papel + azul de
  foco) para que se vea sobre cualquiera de los cinco niveles y no lo recorte el
  contenedor con scroll.

### 5.5 Estilos y responsive

- Rejilla: 52 columnas de semanas; cada semana es una columna de 7 filas
  (lunes a domingo). El eje de días queda fuera del contenedor con scroll, por
  lo que permanece visible al desplazar horizontalmente (RF-8).
- Tamaño de celda: `24px` en todas las pantallas, con `4px` de separación
  (`--mapa-celda: 24px`). Es el mínimo táctil recomendado y evita un breakpoint
  extra; el mapa es ancho y se recorre en horizontal, como acepta la spec.
- Colores: escala secuencial verde apagada sobre papel, con cinco pasos y borde
  fino. Paleta final: `#f0f2ea`, `#b2d4a6`, `#7ab56d`, `#478b40` y `#295f31`.
  Nivel 0 es un cuadro claro con borde; los niveles 1–4 ganan intensidad de forma
  monótona. El contraste entre pasos consecutivos es ≥ 1,4:1 y lo protege un test
  que lee `styles.css` (RNF-5). El verde de los datos no compite con el azul de la
  tinta ni con el rotulador amarillo de la racha (RNF-7).
- La franja tiene altura mínima reservada para que no salte el diseño al cambiar
  de texto.
- La leyenda usa `flex-wrap` y se lee sin cortes a 320 px y con zoom 200 %
  (RNF-6). El contenedor con scroll usa `min-width: 0` y `max-width: 100%` para
  que el desbordamiento no se propague a la página.
- No hay animaciones ni `scroll-behavior: smooth`; el desplazamiento es
  inmediato y respeta `prefers-reduced-motion` por omisión.

## 6. Decisiones técnicas y alternativas descartadas

| Decisión | Alternativa descartada | Porqué |
|---|---|---|
| Tres archivos de producción + `tests/` aparte. | Extraer la lógica a `heat-map.js` o a un módulo ES. | La regla del proyecto son tres archivos y `file://` sin módulos. El módulo extra facilitaría los tests, pero rompe una restricción explícita. |
| Tests con `node:vm` y un DOM falso mínimo. | Duplicar la lógica en el test o probar solo a mano. | Permite probar el `app.js` real sin dependencias y sin tocar su estructura. Duplicar la lógica probaría una copia, no el código. |
| Fechas locales con `new Date(a, m-1, d)` y `setDate`. | `toISOString()`, `Date.UTC` o `new Date("AAAA-MM-DD")`. | Desplazan el día por UTC; la constitución y AGENTS.md lo prohíben. |
| `today` se captura una vez por render y se pasa a toda la lógica nueva. | Que cada función llame a `new Date()`. | Hace la lógica determinista, testeable y evita que un render cruce la medianoche a medias. |
| Validar, descartar futuras y después deduplicar por `id`. | Deduplicar antes de validar. | Una entrada inválida o futura no debe ocultar una sesión que sí cuenta para el mapa; «primera aparición» se interpreta como la primera que cuenta, no la primera del array. |
| Solo se deduplican `id` utilizables (cadena no vacía o número finito). | Deduplicar también `undefined`/`null`. | Dos entradas sin `id` no «comparten el mismo id»; deduplicarlas perdería sesiones. |
| Suma exacta para el nivel; formato a 2 decimales solo al mostrar. | Redondear la suma antes de decidir el nivel. | La spec exige decidir el nivel con el total y no redondear; el formato evita mostrar `0.30000000000000004`. |
| Etiqueta de mes desplazada a la columna siguiente si choca con la primera. | Suprimir la segunda etiqueta o etiquetar por el lunes de cada columna. | Suprimir pierde la referencia de un mes; etiquetar por lunes no cumple «columna que contiene el día 1». El desplazamiento solo ocurre en el conflicto inevitable de la primera columna. |
| Un único punto de foco en la rejilla + `aria-activedescendant`. | 364 celdas en el orden de tabulación. | RF-6 pide un único punto de entrada y que el resto del teclado no recorra cada celda. |
| Franja fija bajo el mapa. | Tooltip o emergente sobre la celda. | La spec lo decide así; además funciona con teclado y táctil sin depender del hover. |
| Primera pintada al extremo derecho; guardar conserva la posición. | Llevar siempre al extremo derecho. | RF-8 distingue la primera carga (lo más reciente) de guardar (no reiniciar). |
| Reconstruir los 364 botones en cada render. | Actualización incremental de celdas. | 364 nodos es barato y el código es mucho más simple; el cuello de botella real serían miles de sesiones, que se resuelven con una sola pasada. |
| Escala verde apagada para los datos. | Escala azul o el amarillo del rotulador. | El azul ya significa foco/tinta y el amarillo es el gesto único de la racha; el verde diferencia los datos sin competir (RNF-7). |
| Mensaje de vacío según «existe alguna sesión válida». | Mostrarlo cuando no haya ninguna celda coloreada. | RF-12 lo condiciona a que no exista ninguna sesión válida; con sesiones antiguas o futuras el texto sería falso. |
| Refuerzo del `try/catch` en `cargarSesiones`. | Confiar en que `localStorage.getItem` nunca falla. | RF-11 exige que un almacenamiento ilegible no rompa la app. |

## 7. Estrategia de tests con `node --test`

### 7.1 Arnés

- Archivo: `tests/heat-map.test.js`.
- Solo módulos integrados de Node: `node:test`, `node:assert/strict`, `node:fs`,
  `node:path` y `node:vm`. Sin paquetes ni `package.json`.
- Se lee `app.js`, se ejecuta en un contexto `vm` con un DOM falso mínimo y se
  añade al final del texto una línea de exportación de las funciones puras
  (`globalThis.__testApi = { ... }`). El archivo `app.js` no se modifica para
  exportar nada; el epílogo vive solo en el test.
- El DOM falso devuelve elementos genéricos (con `classList`, `dataset`,
  `textContent`, `addEventListener`, `scrollLeft`, `scrollWidth`, etc.),
  `querySelectorAll` vacío y un `localStorage` que devuelve `null`. Así el
  arranque de la app no lanza y las funciones puras quedan accesibles.
- Los tests no tocan el DOM real ni el almacenamiento del navegador.

### 7.2 Casos por función

| Función | Qué se prueba | RF / casos límite |
|---|---|---|
| `isValidDate` | Fechas reales, bisiesto, `2026-02-30`, `03/12/2026`, vacío, formato corto, mes 13, no cadena. | RF-3, RF-11; casos 8, 19 |
| `isValidSession` | Objeto válido; `minutos` cadena/null/ausente/0/negativo/NaN/Infinity; `fecha` inválida; array; `null`. | RF-3, RF-11; casos 7, 19 |
| `levelForMinutes` | 0, 0,5, 1, 14, 14,999, 15, 29, 29,999, 30, 59, 59,999, 60, 1000; negativos y no finitos. | RF-4; casos 5, 6, 21 |
| `rangeStart` / `buildWeeks` | 52 columnas; primer lunes; último día = hoy; lunes con 1 celda; domingo con 7; cruce de año; año bisiesto; sin fechas futuras. | RF-1, RF-2; casos 10, 12, 15 |
| `minutesByDay` | Varias sesiones el mismo día; duplicados por `id`; duplicado inválido o futuro seguido de uno válido; entradas sin `id`; futuras; anteriores al rango; decimales; datos corruptos; array no válido. | RF-3, RF-11; casos 4, 7, 8, 9, 17, 18, 19, 20 |
| `buildHeatMap` | Mapa vacío; una sesión hoy; una sesión meses atrás; sesión anterior al rango; futura; suma y nivel; 52 semanas siempre; `hasAnyValidSession` / `hasDataInRange`; `sessions` no array. | RF-1 a RF-4, RF-9, RF-11, RF-12; casos 1–4, 9, 11, 12, 17, 18, 20, 21 |
| `monthLabels` | Primera columna con el mes de inicio; etiqueta en la columna del día 1; conflicto de la primera columna; `sept`; diciembre/enero; febrero bisiesto; nunca dos etiquetas por columna. | RF-5; caso 10 |
| `formatMinutes` / `formatDayInfo` | 45 → «45»; 0 → «Sin sesiones»; 0,5 → «0,5»; 0,001 → «<0,01»; formato exacto de la franja. | RF-6, RF-9; casos 6, 21 |
| `moveDay` | ±1 y ±7; límites del rango; cambio de mes, año y 29 de febrero; cambio de hora estacional. | RF-6; casos 10, 14 |

### 7.3 Comandos y puerta de calidad

- Desde la raíz del proyecto: `node --test`. Node descubre
  `tests/heat-map.test.js` por el patrón `*.test.js`.
- Si hiciera falta acotar: `node --test tests/heat-map.test.js`.
- No se instala nada. Los tests deben estar en verde antes de tocar la interfaz
  (constitución, principio 4: «prohibido avanzar con tests en rojo»).

### 7.4 Verificación manual (no automatizable con `node --test`)

Con Chrome DevTools MCP, abriendo `index.html` con doble clic:

- Consola sin errores ni avisos.
- Vacío: 52 semanas dibujadas, todas nivel 0, leyenda visible y mensaje de vacío.
- Una sesión hoy: una sola celda encendida; la franja muestra la fecha y los
  minutos; el resto vacío.
- Una sesión hace meses, varias el mismo día, límites 14/15/29/30/59/60,
  decimales, duplicado por `id`, fecha imposible, fecha futura y sesión anterior
  al rango (no debe aparecer en el mapa).
- Almacenamiento con `{}`, `"texto"`, JSON roto y `localStorage` ilegible: mapa
  vacío sin errores y resto de la app operativo; el contenido no se reescribe.
- Ratón: hover activa; clic fuera vuelve al reposo; la franja se mantiene al
  desplazar.
- Teclado: un solo `Tab` entra en el mapa; flechas recorren días y semanas; el
  foco se ve; al salir con `Tab` vuelve el reposo; no se recorren 364 celdas.
- Táctil: tocar una celda la activa; tocar fuera vuelve al reposo.
- Scroll: primera carga en el extremo derecho; guardar una sesión no reinicia la
  posición; recargar vuelve al extremo derecho; el eje de días sigue visible.
- 375 px, 320 px y zoom 200 %: sin desbordamiento de la página, celdas tocables,
  leyenda y meses legibles.
- Guardar una sesión de hoy actualiza el mapa sin recargar; una futura o anterior
  al rango se guarda sin cambiar el mapa (RF-9).
- Borrar los datos de prueba al terminar (`diarioDeEstudio.sesiones`), como en
  las verificaciones anteriores.

## 8. Orden de implementación

1. **Lógica pura primero:** añadir al final de `app.js` (o en un bloque claramente
   separado antes del render) las funciones de §3, sin engancharlas aún a la
   interfaz.
2. **Tests:** crear `tests/heat-map.test.js`, ejecutar `node --test` y dejar la
   lógica en verde. No avanzar con tests rojos.
3. **HTML:** insertar la sección de §5.1 en `index.html`, en la posición de
   RF-13, con la leyenda y los textos en español.
4. **CSS:** estilos de §5.5, incluida la escala de niveles, el scroll, el eje
   fijo y los ajustes de 320 px / 200 %.
5. **Pintado:** implementar `renderMap` y engancharlo a `renderizar()`.
6. **Interacción:** activación por ratón/toque/teclado, franja, reposo,
   `aria-activedescendant`, conservación del scroll y reaplicación del día
   activo.
7. **Verificación manual** de §7.4 y corrección de lo que falle.
8. **Memoria y documentación:** actualizar `MEMORY.md`; añadir a `AGENTS.md` la
   nota de `tests/`; valorar si algún aprendizaje debe subir a `AGENTS.md` como
   regla permanente (por ejemplo, el orden validar → futuras → deduplicar).
9. **Spec:** cambiar el estado de `spec.md` a implementada solo cuando los
   criterios de §8 de la spec estén verificados.

## 9. Riesgos y límites aceptados

- **Medianoche con la pestaña abierta:** el mapa usa el `today` del último
  render. Es la limitación aceptada en la spec; no hay temporizadores.
- **Dos pestañas:** la que no guarda puede quedar desactualizada hasta recargar.
  Fuera de alcance.
- **Poca altura en horizontal:** la página se desplaza en vertical; no hay diseño
  específico para esa orientación.
- **ARIA grid transpuesto:** las semanas son filas lógicas y los días columnas
  lógicas, aunque visualmente las semanas sean columnas. Cada celda lleva su
  fecha completa en el `aria-label`, así que el orden lógico no impide entenderla.
- **Punto flotante:** la suma puede producir colas binarias; el nivel se decide
  con el total exacto y la franja solo formatea. Los tests comparan niveles y
  textos, no representaciones binarias.
- **Zoom y tamaños:** si en la verificación real las celdas de 24 px resultan
  justas, se sube la variable `--mapa-celda` sin cambiar la lógica. Es un ajuste
  de CSS, no de algoritmo.
- **Navegadores sin `aria-activedescendant`:** la franja con `aria-live` sigue
  anunciando el día; el foco visible está en la celda activa. Es una degradación
  aceptable, no un bloqueo.

## 10. Cobertura de requisitos

| Requisito | Dónde se cubre |
|---|---|
| RF-1 | `rangeStart`, `buildWeeks`, `buildHeatMap`, pintado de 52 columnas y corte en hoy; tests de rango. |
| RF-2 | `buildWeeks` (lunes a domingo, última semana parcial), columnas semanales y eje fijo; tests de lunes/domingo. |
| RF-3 | `isValidSession`, `minutesByDay`, `buildHeatMap`; suma, fechas locales, decimales y deduplicación; tests. |
| RF-4 | `levelForMinutes`, clases `dia--nivel-0..4`, leyenda; tests de límites. |
| RF-5 | `monthLabels`, fila de meses, eje de días en español; tests de meses y conflicto. |
| RF-6 | `formatDayInfo`, `activateDay`, franja fija, hover/clic/toque/teclado, `aria-activedescendant`, reposo; tests de texto y navegación + verificación manual. |
| RF-7 | Leyenda estática con cinco niveles, rangos y «Sin sesión»; revisión visual. |
| RF-8 | Contenedor con scroll, eje de días fuera del scroll, primera carga a la derecha, conservación al guardar, celdas de 24 px; verificación manual. |
| RF-9 | `renderizar()` vuelve a pintar el mapa tras guardar; `today` por render; sin temporizadores; tests de mapa. |
| RF-10 | El mapa solo lee; no hay ninguna llamada a `guardarSesiones` desde el mapa; revisión de código y verificación. |
| RF-11 | `isValidSession`, `minutesByDay`, guardas de array, `try/catch` de `localStorage`; tests de datos corruptos. |
| RF-12 | `hasAnyValidSession`, mensaje exacto, 52 semanas vacías y leyenda; tests + verificación. |
| RF-13 | Sección insertada entre `.resumen` y el formulario, con título en español; revisión de `index.html`. |
| RNF-1, RNF-2 | Sin dependencias ni build; tres archivos y scripts clásicos; verificación con `file://`. |
| RNF-3 | Una pasada por las sesiones y 364 botones por render; prueba manual con historial grande. |
| RNF-4 | `role="grid"`, `aria-label` por celda, franja `aria-live`, foco visible y navegación por flechas. |
| RNF-5 | Escala de cinco pasos con contraste monótono y borde en todas las celdas; revisión visual. |
| RNF-6 | 320 px, 375 px, escritorio y zoom 200 %; scroll contenido sin desbordar la página. |
| RNF-7 | Paleta verde apagada, papel y tipografía existentes; sin competir con el rotulador. |
| RNF-8 | Todas las funciones de cálculo reciben `today`; sin DOM ni `localStorage`; tests con `node --test`. |
| RNF-9 | Títulos, leyenda, franja, meses y días en español. |
| RNF-10 | Ninguna llamada de red; todo local. |

## 11. Qué se actualizará en `AGENTS.md` y `MEMORY.md`

- **`AGENTS.md`:** una línea en «Comandos» indicando que las pruebas de la lógica
  están en `tests/` y se ejecutan con `node --test`, y que los tres archivos de
  producción no cambian. Si durante la implementación se confirma el orden
  «validar → futuras → deduplicar» como regla permanente de datos, se propone
  subirlo a la sección de datos.
- **`MEMORY.md`:** al terminar, sustituir la línea de estado de la spec por el
  estado implementado y añadir, en pocas líneas: funciones puras del mapa,
  rango de 52 semanas, tramos, deduplicación, franja fija, scroll inicial,
  comando `node --test`, resultados de la verificación manual y la limitación
  aceptada de la medianoche/pestañas. Mantener el archivo en ~50 líneas.

## 12. Decisiones resueltas

El 2026-12-04 se cerraron las cinco decisiones que quedaban abiertas. No hay más
consultas pendientes antes de implementar.

1. **Tests con `node:vm`, sin cuarto archivo de producción.**
   - Se mantienen `index.html`, `styles.css` y `app.js`.
   - `tests/heat-map.test.js` carga `app.js` en un contexto `vm` con un DOM falso
     mínimo y añade un epílogo de exportación solo en el test.
   - Alternativa descartada: `heat-map.js` o un módulo ES. Sería más simple para
     los tests, pero rompe la regla de tres archivos y el funcionamiento con
     `file://`.

2. **Etiqueta de mes desplazada a la columna siguiente en el conflicto de la
   primera columna.**
   - La primera columna conserva el mes de inicio (RF-5).
   - Si contiene el día 1 de otro mes, esa etiqueta pasa a la columna siguiente,
     que ya pertenece a ese mes. Nunca hay dos etiquetas en una columna.
   - Alternativas descartadas: suprimir la etiqueta (se pierde la referencia) o
     etiquetar por el lunes de cada columna (no cumple «columna que contiene el
     día 1»).

3. **Mensaje de vacío según «existe alguna sesión válida».**
   - Se muestra el texto de RF-12 solo si no hay ninguna sesión válida en todo
     el almacenamiento (`hasAnyValidSession` falso).
   - Con sesiones solo anteriores al rango o futuras, el mapa queda vacío pero
     no se muestra «Aún no hay días de estudio», porque sería falso.
   - Alternativa descartada: decidirlo por «ninguna celda coloreada»; haría
     mentir el texto cuando hay historial fuera del rango.

4. **«Primera aparición» de un `id` = primera entrada válida y no futura.**
   - Una entrada inválida o futura no reserva el `id`; si lo hiciera, podría
     ocultar una sesión que sí debe verse en el mapa.
   - El resto de la app no cambia: la deduplicación es solo para los totales del
     mapa.
   - Alternativa descartada: deduplicar antes de validar; perdería minutos
     válidos por una entrada corrupta.

5. **Celdas de 24 px en todas las pantallas, con 4 px de separación.**
   - Cumple el mínimo táctil de 24×24 px y evita un breakpoint de tamaño.
   - El mapa sigue siendo desplazable en horizontal; a 320 px se ven unas 8
     columnas y a 600 px unas 18, suficiente para orientarse.
   - Alternativa descartada: 20 px en escritorio y 24 px en móvil; 20 px queda
     por debajo del mínimo táctil y añade complejidad sin necesidad.

**Consecuencia:** el plan queda cerrado. T1 puede empezar sin más preguntas; si
alguna decisión cambia durante la implementación, se actualizan el plan, las
tareas y la memoria a la vez.

