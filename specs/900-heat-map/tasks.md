# Tareas — 900 Mapa de calor de días estudiados

- **Spec:** `specs/900-heat-map/spec.md`
- **Plan:** `specs/900-heat-map/plan.md`
- **Constitución:** `docs/constitution.md`
- **Estado:** 10 tareas implementadas y verificadas (2026-12-04); 59 tests en verde (ajuste de contraste del 2026-12-05)
- **Formato:** comando SDD (tareas de 20–30 min, en orden de dependencia, con RF y «Hecho cuando» verificable)

## Antes de empezar

- Las decisiones del plan §12 quedaron cerradas: arnés `vm`, etiqueta de mes desplazada en el conflicto de la primera columna, mensaje de vacío por «existe alguna sesión válida», «primera aparición» = primera entrada válida y no futura, y celdas de 24 px.
- **T1–T4 fueron tests primero:** se escribió la prueba, se comprobó que fallaba y después se implementó hasta ponerla en verde.
- Una tarea a la vez; no se empezó la siguiente hasta que la anterior estuvo hecha y `node --test` en verde.
- T5–T10 se verificaron en navegador con Chrome DevTools; no se añadieron tests de DOM.

## Tareas

- [x] **T1 — Arnés de tests, fechas y rango** (30 min)
  - **Cubre:** RF-1, RF-2, RF-5 (meses), RNF-8. Casos 10, 12 y 15.
  - **Depende de:** nada.
  - **Tests primero:** crea `tests/heat-map.test.js` con el arnés `vm` del plan §7.1 y escribe tests de `isValidDate`, `parseLocalDate`, `addDays`, `rangeStart`, `buildWeeks` y `monthShort`. Comprueba que fallan.
  - **Implementa:** esas funciones puras en `app.js`, sin DOM ni `localStorage`.
  - **Hecho cuando:** `node --test` pasa los tests de fechas y rango, con 52 semanas, primer lunes, último día = hoy, última semana parcial, año bisiesto y cambio de año.
  - **Hecho el 2026-12-04:** 12 tests en verde; cubre RF-1, RF-2, RF-5 (meses) y RNF-8.

- [x] **T2 — Validación de sesiones y minutos por día** (25 min)
  - **Cubre:** RF-3, RF-11. Casos 4, 7, 8, 9, 17, 18, 19 y 20.
  - **Depende de:** T1.
  - **Tests primero:** añade tests de `isValidSession`, `isUsableId`, `minutesByDay` y de `cargarSesiones` cuando `localStorage.getItem` lanza. Comprueba que fallan.
  - **Implementa:** validación de sesiones, deduplicación por `id` (primera aparición válida y no futura), suma exacta, exclusión de futuras y `try/catch` alrededor de `getItem`.
  - **Hecho cuando:** `node --test` pasa los casos de suma, decimales, límites, duplicados, entradas sin `id`, futuras, anteriores al rango, datos corruptos y almacenamiento ilegible.
  - **Hecho el 2026-12-04:** 27 tests acumulados en verde; incluye duplicado inválido/futuro seguido de uno válido y `localStorage` que lanza al leer.

- [x] **T3 — Niveles y construcción del mapa** (25 min)
  - **Cubre:** RF-3, RF-4, RF-11, RF-12. Casos 1–4, 9, 11, 12, 17, 18, 20 y 21.
  - **Depende de:** T2.
  - **Tests primero:** añade tests de `levelForMinutes` (0, 0,5, 14, 15, 29, 30, 59, 60, 1000; negativos y no finitos) y de `buildHeatMap` (vacío, una sesión hoy, una meses atrás, anterior al rango, futura, `sessions` no array). Comprueba que fallan.
  - **Implementa:** los niveles y el mapa completo, con `hasAnyValidSession` y `hasDataInRange`.
  - **Hecho cuando:** `node --test` pasa y `buildHeatMap` devuelve 52 semanas, celdas con minutos y nivel, y los dos booleanos correctos.
  - **Hecho el 2026-12-04:** 39 tests acumulados en verde; 52 semanas, última celda = hoy y banderas correctas.

- [x] **T4 — Meses, textos y navegación** (25 min)
  - **Cubre:** RF-5, RF-6, RF-9. Casos 6, 10, 14 y 21.
  - **Depende de:** T1 y T3.
  - **Tests primero:** añade tests de `monthLabels` (primera columna, columna del día 1, conflicto de la primera columna, `sept`, diciembre/enero, febrero bisiesto), `formatMinutes`, `formatDayInfo`, `formatDayLabel`, `moveDay` y `cellId`. Comprueba que fallan.
  - **Implementa:** etiquetas de mes, textos de la franja y navegación ±1/±7 con recorte al rango.
  - **Hecho cuando:** `node --test` pasa y la franja produce exactamente `Jueves, 3 de diciembre de 2026 · 45 min` y `Jueves, 3 de diciembre de 2026 · Sin sesiones`.
  - **Hecho el 2026-12-04:** 54 tests acumulados; textos exactos y conflicto de la primera columna cubiertos.

- [x] **T5 — Estructura HTML del mapa** (20 min)
  - **Cubre:** RF-7, RF-12, RF-13.
  - **Depende de:** T4.
  - **Implementa:** la sección de `plan.md` §5.1 entre `.resumen` y el formulario «Nueva sesión»: título, eje de días, contenedor con scroll, fila de meses, rejilla, franja, leyenda y mensaje de vacío, con los IDs acordados.
  - **Hecho cuando:** la sección está en el orden correcto, existen todos los IDs, la leyenda y el mensaje tienen el texto en español y la página sigue sin errores de consola.
  - **Hecho el 2026-12-04:** sección entre resumen y formulario, eje vertical fuera del scroll, leyenda con muestras y textos en español.

- [x] **T6 — Pintado y conexión con `renderizar()`** (30 min)
  - **Cubre:** RF-1, RF-2, RF-3, RF-4, RF-5, RF-9 y RF-12.
  - **Depende de:** T3, T4 y T5.
  - **Implementa:** `renderMap` con meses, semanas y celdas; el mensaje de vacío según `hasAnyValidSession`; el enganche en `renderizar()` para reconstruir el mapa al guardar.
  - **Hecho cuando:** con 0 sesiones se ven 52 columnas vacías; con una sesión de hoy se enciende una celda; una sesión anterior al rango o futura no cambia el mapa; guardar actualiza sin recargar; sin errores de consola. El aspecto final llega en T7.
  - **Hecho el 2026-12-04:** 362 celdas y 52 columnas; guardar actualiza en caliente. Se detectó y corrigió que `monthLabels` recibía celdas y no fechas; test de regresión añadido (58 tests).

- [x] **T7 — Estilos, scroll y responsive** (30 min)
  - **Cubre:** RF-7, RF-8, RNF-4 (foco visible), RNF-5, RNF-6 y RNF-7.
  - **Depende de:** T6.
  - **Implementa:** escala de cinco niveles, celdas de 24 px en todas las pantallas, eje de días fijo, fila de meses, scroll horizontal, primera carga a la derecha, conservación de la posición al guardar, leyenda y franja.
  - **Hecho cuando:** los cinco niveles se distinguen; a 320 px, 375 px y zoom 200 % no hay desbordamiento de página; el eje de días sigue visible; la primera carga está a la derecha; guardar no reinicia la posición.
  - **Hecho el 2026-12-04:** verde apagado de 5 pasos, celdas de 24×24 px, eje visible, scroll al extremo derecho y sin desbordamiento a 375 y 320 px (más estrecho que el 200 % de zoom).

- [x] **T8 — Consulta con ratón y táctil** (25 min)
  - **Cubre:** RF-6, RF-10, RNF-4.
  - **Depende de:** T6 y T7.
  - **Implementa:** `activateDay`, `resetActiveDay` y `dayElements`; activación con `pointerover` de ratón, clic/toque y `pointerdown` fuera; franja fija bajo el mapa.
  - **Hecho cuando:** hover, clic y toque activan un único día y actualizan la franja; tocar fuera vuelve al reposo; al desplazar se mantiene la información; interactuar con el mapa no cambia `localStorage`.
  - **Hecho el 2026-12-04:** hover, toque y clic verificados; un solo día activo; fuera vuelve al reposo; `localStorage` intacto.

- [x] **T9 — Teclado y accesibilidad** (25 min)
  - **Cubre:** RF-6, RNF-4.
  - **Depende de:** T8.
  - **Implementa:** foco en `#mapa-scroll`, flechas ±1/±7, `scrollIntoView` de la celda activa, `aria-activedescendant`, `focusout` hacia el reposo y `aria-label` completo en cada celda.
  - **Hecho cuando:** un solo `Tab` entra en el mapa; las flechas recorren días y semanas y desplazan la celda activa; al salir con `Tab` vuelve el reposo; no se recorren 364 celdas; el foco se ve.
  - **Hecho el 2026-12-04:** un solo punto `tabindex="0"`, 362 celdas con `tabindex="-1"`; flechas ±1/±7, `aria-activedescendant` y reposo al salir.

- [x] **T10 — Verificación integral y documentación** (30 min)
  - **Cubre:** RF-1 a RF-13, RNF-1 a RNF-10 y los criterios de §8 de la spec.
  - **Depende de:** T1–T9.
  - **Implementa:** la verificación manual de `plan.md` §7.4 con Chrome DevTools; corrige lo que falle; actualiza `MEMORY.md` y `AGENTS.md`; cambia el estado de la spec si todo pasa; borra los datos de prueba.
  - **Hecho cuando:** `node --test` en verde; consola limpia; checklist de §8 de la spec completo; 320/375/200 % sin desbordamiento; escenarios vacío/una sesión/multi-año/pre-rango/futura/corrupto verificados; `MEMORY.md` y `AGENTS.md` coherentes; datos de prueba borrados.
  - **Hecho el 2026-12-04:** 58 tests en verde; 375/320 px sin desbordamiento; vacío, datos, pre-rango, futura, corrupto y `localStorage` ilegible verificados; consola limpia; 20 000 sesiones renderizan el mapa en ~145 ms; datos de prueba borrados; spec cerrada.

- **Ajuste posterior (2026-12-05, RNF-5):** se reforzó el contraste de la escala
  (mínimo 1,45:1 entre niveles consecutivos; antes 1,14:1) y se añadió un test que
  lee `styles.css` y exige luminancia decreciente y contraste ≥ 1,4:1. Total: 59 tests.

## Dependencias en una línea

```
T1 -> T2 -> T3 -> T4 -> T5 -> T6 -> T7 -> T8 -> T9 -> T10
```

T5 no necesitaba la lógica para existir, pero se colocó después de T4 para no
mezclar la fase de tests puros con la de interfaz.
