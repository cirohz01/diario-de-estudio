# Tasks 901 — Objetivo semanal de estudio

- **Plan:** `specs/901-objetivo-semanal/plan.md`
- **Estado:** completada (2026-12-05)

## Tareas (10)

- [x] **T1 — Tests de la lógica pura (en rojo)**
  - RF: RF-1, RF-3, RF-4
  - Hecho cuando: `tests/heat-map.test.js` incluye los casos de §9 del plan para `parseObjetivo`, `esObjetivoValido`, `parseObjetivoGuardado`, `inicioDeLaSemanaDe`, `calcularMinutosSemana` y `calcularPorcentaje`, y `node --test` falla solo porque esas funciones aún no existen (no por errores del arnés).

- [x] **T2 — Funciones puras**
  - RF: RF-1, RF-3, RF-4
  - Hecho cuando: las funciones de T1 existen en `app.js`, `calcularMinutosSemana(sesiones, today)` descarta sesiones inválidas y todos los tests de T1 pasan.

- [x] **T3 — Persistencia del objetivo**
  - RF: RF-2
  - Hecho cuando: existen `CLAVE_OBJETIVO`, `cargarObjetivo`, `guardarObjetivo` y `quitarObjetivo`; los tests cubren valor válido, JSON roto, valor inválido sin borrar, error de lectura y error de escritura; `node --test` en verde.

- [x] **T4 — Bloque HTML del objetivo**
  - RF: RF-5, RF-6
  - Hecho cuando: `index.html` contiene el formulario, la etiqueta asociada, el campo `inputmode="numeric"`, el botón, la invitación, el texto, el estado, la barra `role="progressbar"` y el error `role="alert"`; la página carga sin errores.

- [x] **T5 — Estilos responsive**
  - RF: RF-5, RNF-5
  - Hecho cuando: el bloque no desborda ni se solapa a 320 px, 375 px y zoom al 200 %, el foco se ve en campo y botón, y la barra se distingue de la pista.

- [x] **T6 — Render del progreso**
  - RF: RF-4, RF-6, RF-7
  - Hecho cuando: con objetivo se actualizan texto, porcentaje, relleno, `aria-valuemax`, `aria-valuenow` y `aria-valuetext`; sin objetivo se muestra la invitación y se oculta el progreso; el campo muestra el objetivo al cargar.

- [x] **T7 — Guardar y quitar desde el formulario**
  - RF: RF-1, RF-2, RF-7
  - Hecho cuando: un valor válido guarda y actualiza sin recargar; vacío quita; inválido muestra el mensaje, conserva el texto y no pisa el objetivo; un fallo de escritura muestra el mensaje y conserva el objetivo anterior.

- [x] **T8 — Integración con sesiones y formato**
  - RF: RF-3, RF-4, RF-7
  - Hecho cuando: «Esta semana» usa `formatMinutes`; guardar una sesión actualiza el progreso sin recargar y conserva la posición del scroll y el día activo del mapa; `node --test` en verde.

- [x] **T9 — Verificación en Chrome DevTools**
  - RF: RNF-5, §6 y §8 de la spec
  - Hecho cuando: la consola está limpia; se comprueban 320 px, 375 px y zoom 200 %; y los casos sin objetivo, 0 min, parcial, exacto, superado, cambiado, quitado, corrupto y fallo de escritura se comportan como describe la spec.

- [x] **T10 — Documentación y cierre**
  - RF: §8 de la spec
  - Hecho cuando: `MEMORY.md` está actualizado, la spec pasa a «implementada», este archivo queda completo y `node --test` sigue en verde.

## Correcciones tras la validación final

- [x] **C1 — Redondeo y cumplimiento sin ruido binario (RF-4)**
  - RF: RF-4
  - Hecho cuando: `calcularPorcentaje(87, 300)` da 29 (y 171/300 → 57, 174/300 → 58, 0.9999999999999999/1 → 100); `objetivoCumplido` existe, tiene tests y absorbe el ruido de sumar decimales; «Objetivo cumplido» aparece con diez sesiones de 0,1 min y objetivo 1; `node --test` en verde y verificado en Chrome DevTools.

- [x] **C2 — `aria-valuenow` con 2 decimales y constitución en español**
  - RF: RF-6; principio 6 de `docs/constitution.md`
  - Hecho cuando: `aria-valuenow` no expone ruido binario y coincide con el texto visible; la constitución admite el código nuevo en español y conserva los identificadores ingleses existentes; `node --test` en verde y verificado en Chrome DevTools.
