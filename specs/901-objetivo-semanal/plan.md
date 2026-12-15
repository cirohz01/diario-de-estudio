# Plan 901 — Objetivo semanal de estudio

- **Spec:** `specs/901-objetivo-semanal/spec.md`
- **Estado:** aprobado e implementado (2026-12-05)

## 1. Resumen

Añadir un bloque de objetivo semanal en el resumen: campo de minutos, botón, texto de progreso, porcentaje y barra. La validación, el cálculo y el formato serán funciones puras y testeables; la persistencia usará una clave propia de `localStorage`. No se tocan las sesiones ni el mapa de calor.

## 2. Archivos

| Archivo | Cambio |
|---|---|
| `index.html` | Bloque del objetivo dentro de `.resumen`, después de «Esta semana». |
| `styles.css` | Estilos del bloque, barra, error y responsive. |
| `app.js` | Constantes, funciones puras, persistencia, render y formulario. |
| `tests/heat-map.test.js` | Nuevos casos y exposición de funciones en el arnés `node:vm`. |
| `MEMORY.md` | Estado y decisiones al terminar. |
| `specs/901-objetivo-semanal/spec.md` | Estado a «implementada» al cerrar. |

No se crean archivos de producción nuevos.

## 3. Lógica pura (sin DOM ni `localStorage`)

- `inicioDeLaSemanaDe(today)` → `"AAAA-MM-DD"` del lunes de la semana de `today`, o `""` si la fecha no es válida. Sustituye a `inicioDeLaSemana()`.
- `calcularMinutosSemana(sesiones, today)` → número finito ≥ 0. Usa `isValidSession` y suma las sesiones con `fecha` entre el lunes y `today`; las de `id` duplicado suman todas. Futuras y anteriores al lunes no suman.
- `parseObjetivo(texto)` → `{ tipo: "valido", valor } | { tipo: "vacio" } | { tipo: "invalido" }`. Recorta espacios; solo dígitos; entero 1–10 080; normaliza ceros a la izquierda.
- `esObjetivoValido(valor)` → `true` solo para números enteros finitos entre 1 y 10 080.
- `parseObjetivoGuardado(guardado)` → número válido o `null`. Hace `JSON.parse` y valida con `esObjetivoValido`; cualquier error → `null`.
- `calcularPorcentaje(minutos, objetivo)` → entero 0–100 con `Math.floor`, limitado a 100. Entradas no válidas → 0. Redondea a 6 decimales antes de truncar para que el ruido binario no reste un punto (87/300 da 29, no 28).
- `objetivoCumplido(minutos, objetivo)` → `true` solo si el objetivo es válido, los minutos son finitos y `minutos >= objetivo - 1e-9`; la tolerancia absorbe el ruido de sumar decimales.
- `formatMinutes` (ya existe) se reutiliza para el objetivo y para «Esta semana». No se crea otro formateador.

## 4. Persistencia

- `const CLAVE_OBJETIVO = "diarioDeEstudio.objetivoSemanal";`
- `cargarObjetivo()`: `getItem`; si falla o el valor no es válido → `null`, **sin borrar**. Usa `parseObjetivoGuardado`.
- `guardarObjetivo(valor)`: `setItem(CLAVE_OBJETIVO, JSON.stringify(valor))`. Deja propagar el error para que el formulario muestre el mensaje.
- `quitarObjetivo()`: `removeItem(CLAVE_OBJETIVO)`. Deja propagar el error.
- No se toca `CLAVE`, `cargarSesiones` ni `guardarSesiones`.

## 5. Interfaz (HTML)

Dentro de `.resumen`, después de la fila «Esta semana»:

```html
<div class="objetivo">
  <form id="formulario-objetivo" novalidate>
    <label for="objetivo-minutos">Objetivo semanal (min)</label>
    <div class="objetivo__controles">
      <input
        type="text"
        id="objetivo-minutos"
        name="objetivo"
        inputmode="numeric"
        autocomplete="off"
        placeholder="Ej.: 300"
      />
      <button type="submit" class="boton boton--objetivo">Guardar</button>
    </div>
  </form>

  <p id="objetivo-error" class="objetivo__error" role="alert" hidden></p>
  <p id="objetivo-invitacion" class="objetivo__invitacion">
    Fija cuántos minutos quieres estudiar cada semana.
  </p>

  <div id="objetivo-progreso" class="objetivo__progreso" hidden>
    <p id="objetivo-texto" class="objetivo__texto"></p>
    <div
      id="objetivo-barra"
      class="objetivo__barra"
      role="progressbar"
      aria-label="Progreso del objetivo semanal"
      aria-valuemin="0"
      aria-valuemax="0"
      aria-valuenow="0"
    >
      <span id="objetivo-relleno" class="objetivo__relleno"></span>
    </div>
    <p id="objetivo-estado" class="objetivo__estado" hidden>Objetivo cumplido</p>
  </div>
</div>
```

El campo se rellena al cargar con el objetivo guardado; vacío si no hay. Los elementos ocultos usan `hidden`.

## 6. Render

- `renderizar()`:
  - `const today = fechaDeHoy();`
  - `const minutos = calcularMinutosSemana(sesiones, today);`
  - `minutosSemana.textContent = formatMinutes(minutos);`
  - `renderizarObjetivo(cargarObjetivo(), minutos);`
- `renderizarObjetivo(objetivo, minutos)`:
  - Sin objetivo: muestra la invitación; oculta progreso, barra y estado; no modifica el campo.
  - Con objetivo: oculta la invitación; muestra el progreso; texto `formatMinutes(minutos) + " de " + formatMinutes(objetivo) + " min · " + porcentaje + " %"`; porcentaje `calcularPorcentaje(minutos, objetivo)`; relleno con `width: porcentaje + "%"`; `aria-valuemax = objetivo`; `aria-valuenow = min(minutos, objetivo)` redondeado a 2 decimales; `aria-valuetext` con el texto completo; muestra «Objetivo cumplido» si `objetivoCumplido(minutos, objetivo)`.
- `sincronizarCampoObjetivo(objetivo)` se llama al arrancar y después de guardar o quitar; **no** en cada render, para no pisar lo que el usuario escribe.
- Guardar una sesión ya llama a `renderizar()`: el progreso se actualiza y `renderMap` conserva su estado.

## 7. Formulario del objetivo

- `submit` con `preventDefault()`.
- `parseObjetivo(campoObjetivo.value)`:
  - `invalido`: muestra «Escribe un número entero de minutos entre 1 y 10 080.», conserva el texto y no cambia el objetivo.
  - `vacio`: `quitarObjetivo()`, limpia campo y error, `renderizar()`.
  - `valido`: `guardarObjetivo(valor)`, normaliza el campo, limpia el error, `renderizar()`.
- `try/catch` alrededor de guardar/quitar: si falla, mensaje «No se pudo guardar el objetivo. Inténtalo de nuevo.», conserva el objetivo anterior y el texto.
- El error se muestra con `hidden = false` y `textContent`; al limpiarlo, `hidden = true` y `textContent = ""`.

## 8. Estilos

- `.objetivo` con `padding` y borde discontinuo coherente con `.resumen-fila`.
- Formulario en una línea en escritorio; a 320 px el campo y el botón también caben en una línea (el campo es flexible) y solo envuelve si no hay sitio, con textos largos o zoom alto; `input` con `flex: 1 1 120px; min-width: 0`.
- Barra: pista `var(--linea)`, relleno `var(--tinta)`, altura 10 px, `border-radius: 999px`, `overflow: hidden`.
- Texto en serif y cifras tabulares, como `.resumen-valor`; porcentaje y estado en `var(--tinta-suave)`.
- Foco visible en campo y botón; `.boton--objetivo` compacto y sin `width: 100%`.
- Sin animaciones llamativas; transición de anchura corta y opcional.

## 9. Tests

Archivo: `tests/heat-map.test.js` (mismo arnés `node:vm`, sin dependencias).
Ampliar el epílogo con: `inicioDeLaSemanaDe`, `calcularMinutosSemana`, `parseObjetivo`, `esObjetivoValido`, `parseObjetivoGuardado`, `calcularPorcentaje`, `cargarObjetivo`, `guardarObjetivo`, `quitarObjetivo`.

Casos:

- `parseObjetivo`: «300», «0300», « 300 », «10080» válidos; «0», «10081», «1.5», «1,5», «1e3», «+5», «-5», «abc», «12 3» inválidos; «» y «   » vacíos.
- `esObjetivoValido`: 1 y 10 080 válidos; 0, 10 081, 1.5, `NaN`, `Infinity`, `"300"`, `null` inválidos.
- `parseObjetivoGuardado`: `"300"` → 300; `"\"300\""`, `"null"`, `"0"`, `"1.5"`, `"{...}"`, `"no-json"` → `null`.
- `inicioDeLaSemanaDe`: lunes, miércoles y domingo; fecha inválida → `""`.
- `calcularMinutosSemana`: varias sesiones el mismo día; decimales; futuras; anteriores al lunes; fecha inválida; minutos negativos, 0, `NaN`, `Infinity` o texto; `id` duplicados; `today` inválido → 0.
- `calcularPorcentaje`: 145/300 → 48; 300/300 → 100; 320/300 → 100; 0/300 → 0; 0,5/300 → 0; objetivo inválido → 0.
- Persistencia: `cargarObjetivo` con valor válido, JSON roto, valor inválido y `getItem` que lanza; `guardarObjetivo` escribe la clave y JSON; `quitarObjetivo` llama a `removeItem`; `setItem` que lanza se propaga.

## 10. Cobertura por RF

| RF | Dónde |
|---|---|
| RF-1 | `parseObjetivo`, formulario, tests |
| RF-2 | `CLAVE_OBJETIVO`, `cargarObjetivo`, `guardarObjetivo`, `quitarObjetivo`, tests |
| RF-3 | `inicioDeLaSemanaDe`, `calcularMinutosSemana`, tests |
| RF-4 | `formatMinutes`, `calcularPorcentaje`, `renderizarObjetivo`, tests |
| RF-5 | HTML, CSS, verificación responsive |
| RF-6 | HTML con ARIA, `renderizarObjetivo`, verificación con teclado |
| RF-7 | `renderizar`, submit de sesión, verificación en Chrome DevTools |

## 11. Riesgos y alternativas descartadas

- **Cambiar `calcularMinutosSemana` afecta a «Esta semana».** Es intencionado (RF-3): ambas cifras deben coincidir y el total no puede ser negativo ni `NaN`. Alternativa descartada: calcular el objetivo por separado y dejar «Esta semana» con el comportamiento antiguo; daría cifras distintas con datos corruptos.
- **Tests en un archivo nuevo.** Se descarta para no duplicar el arnés `node:vm`; se amplía `tests/heat-map.test.js`.
- **`<progress>` nativo.** Se descarta por difícil de estilizar; se usa `div role="progressbar"` con relleno.
- **Borrar un objetivo guardado inválido.** Se descarta: la spec 900 establece que ignorar no reescribe.
