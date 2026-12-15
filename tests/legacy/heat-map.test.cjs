/* ---------------------------------------------------------------------------
   Pruebas de la lógica pura del mapa de calor.
   Se ejecutan con: node --test
   No usan dependencias externas: cargan app.js en un contexto vm con un DOM
   falso mínimo para poder probar las funciones sin navegador.
   --------------------------------------------------------------------------- */

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// Elemento falso suficiente para que el arranque de app.js no toque un DOM real.
function crearElementoFalso() {
  return {
    value: "",
    hidden: false,
    textContent: "",
    innerHTML: "",
    className: "",
    id: "",
    type: "",
    tabIndex: 0,
    dataset: {},
    style: {},
    children: [],
    scrollLeft: 0,
    scrollWidth: 0,
    classList: {
      add() {},
      remove() {},
      toggle() {},
      contains() {
        return false;
      },
    },
    addEventListener() {},
    removeEventListener() {},
    append() {},
    appendChild(hijo) {
      this.children.push(hijo);
      return hijo;
    },
    prepend() {},
    replaceChildren() {},
    setAttribute() {},
    removeAttribute() {},
    getAttribute() {
      return null;
    },
    focus() {},
    blur() {},
    reset() {},
    scrollIntoView() {},
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    closest() {
      return null;
    },
    contains() {
      return false;
    },
    getBoundingClientRect() {
      return { top: 0, left: 0, width: 0, height: 0 };
    },
  };
}

// Carga app.js en un contexto aislado y devuelve las funciones puras.
// Se puede pasar un localStorage propio (por ejemplo, uno que lance errores).
function cargarApi(opciones) {
  const ajustes = opciones || {};
  const documento = {
    getElementById() {
      return crearElementoFalso();
    },
    createElement() {
      return crearElementoFalso();
    },
    createDocumentFragment() {
      return crearElementoFalso();
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    addEventListener() {},
    removeEventListener() {},
    activeElement: null,
  };

  const almacenamiento = ajustes.almacenamiento || {
    getItem() {
      return null;
    },
    setItem() {},
    removeItem() {},
  };

  const contexto = vm.createContext({
    document: documento,
    localStorage: almacenamiento,
    console: console,
  });

  const codigo = fs.readFileSync(path.join(__dirname, "..", "..", "legacy", "app.js"), "utf8");
  const epilogo = `
    globalThis.__testApi = {
      isValidDate,
      parseLocalDate,
      addDays,
      rangeStart,
      buildWeeks,
      monthShort,
      isValidSession,
      isUsableId,
      minutesByDay,
      cargarSesiones,
      levelForMinutes,
      buildHeatMap,
      monthLabels,
      formatMinutes,
      formatDayInfo,
      formatDayLabel,
      moveDay,
      cellId,
      parseObjetivo,
      esObjetivoValido,
      parseObjetivoGuardado,
      inicioDeLaSemanaDe,
      calcularMinutosSemana,
      calcularPorcentaje,
      objetivoCumplido,
      cargarObjetivo,
      guardarObjetivo,
      quitarObjetivo,
    };
  `;

  vm.runInContext(codigo + epilogo, contexto, { filename: "app.js" });
  return contexto.__testApi;
}

const api = cargarApi();

/* ---------------------------------------------------------------------------
   Fechas
   --------------------------------------------------------------------------- */

test("isValidDate acepta fechas reales", () => {
  assert.equal(api.isValidDate("2026-12-04"), true);
  assert.equal(api.isValidDate("2024-02-29"), true);
  assert.equal(api.isValidDate("2026-01-01"), true);
  assert.equal(api.isValidDate("2026-12-31"), true);
});

test("isValidDate rechaza fechas imposibles o mal formadas", () => {
  const invalidas = [
    "2026-02-30",
    "2025-02-29",
    "2026-13-01",
    "2026-00-10",
    "2026-12-00",
    "2026-12-32",
    "03/12/2026",
    "2026-2-3",
    "",
    null,
    undefined,
    20261204,
  ];

  invalidas.forEach((valor) => {
    assert.equal(api.isValidDate(valor), false, String(valor));
  });
});

test("parseLocalDate devuelve la fecha local y null si no es válida", () => {
  const fecha = api.parseLocalDate("2026-12-04");
  assert.notEqual(fecha, null);
  assert.equal(fecha.getFullYear(), 2026);
  assert.equal(fecha.getMonth(), 11);
  assert.equal(fecha.getDate(), 4);

  assert.equal(api.parseLocalDate("2026-02-30"), null);
  assert.equal(api.parseLocalDate("03/12/2026"), null);
});

test("addDays suma y resta días cruzando mes, año y bisiesto", () => {
  assert.equal(api.addDays("2026-12-04", 1), "2026-12-05");
  assert.equal(api.addDays("2026-12-04", -1), "2026-12-03");
  assert.equal(api.addDays("2026-12-04", 0), "2026-12-04");
  assert.equal(api.addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(api.addDays("2026-01-01", -1), "2025-12-31");
  assert.equal(api.addDays("2024-02-28", 1), "2024-02-29");
  assert.equal(api.addDays("2024-02-29", 1), "2024-03-01");
  assert.equal(api.addDays("2025-02-28", 1), "2025-03-01");
});

test("addDays no salta de día en el cambio de hora", () => {
  assert.equal(api.addDays("2026-03-28", 1), "2026-03-29");
  assert.equal(api.addDays("2026-10-24", 1), "2026-10-25");
});

/* ---------------------------------------------------------------------------
   Rango de 52 semanas
   --------------------------------------------------------------------------- */

test("rangeStart devuelve el lunes de 51 semanas antes", () => {
  assert.equal(api.rangeStart("2026-12-04"), "2025-12-08");
  assert.equal(api.rangeStart("2026-11-30"), "2025-12-08");
  assert.equal(api.rangeStart("2026-12-06"), "2025-12-08");
  assert.equal(api.rangeStart("2026-12-07"), "2025-12-15");
  assert.equal(api.rangeStart("2024-03-01"), "2023-03-06");
});

test("rangeStart devuelve cadena vacía si hoy no es válido", () => {
  assert.equal(api.rangeStart("2026-02-30"), "");
  assert.equal(api.rangeStart(""), "");
});

test("buildWeeks devuelve 52 semanas de lunes a domingo", () => {
  const semanas = api.buildWeeks("2026-12-04");
  assert.equal(semanas.length, 52);
  assert.equal(semanas[0][0], "2025-12-08");
  assert.equal(semanas[51][semanas[51].length - 1], "2026-12-04");
  assert.equal(semanas[51].length, 5);
  assert.equal(
    semanas.reduce((total, semana) => total + semana.length, 0),
    362,
  );

  semanas.forEach((semana) => {
    assert.ok(semana.length >= 1 && semana.length <= 7);
    assert.equal(api.parseLocalDate(semana[0]).getDay(), 1);
  });

  const dias = semanas.flat();
  for (let i = 1; i < dias.length; i += 1) {
    assert.equal(api.addDays(dias[i - 1], 1), dias[i]);
  }
  assert.equal(dias[dias.length - 1], "2026-12-04");
});

test("buildWeeks corta la última semana en hoy", () => {
  const lunes = api.buildWeeks("2026-11-30");
  assert.equal(lunes[51].length, 1);
  assert.equal(lunes[51][0], "2026-11-30");

  const domingo = api.buildWeeks("2026-12-06");
  assert.equal(domingo[51].length, 7);
  assert.equal(domingo[51][6], "2026-12-06");
});

test("buildWeeks mantiene el rango en año bisiesto", () => {
  const semanas = api.buildWeeks("2024-03-01");
  const dias = semanas.flat();

  assert.equal(semanas.length, 52);
  assert.equal(dias[0], "2023-03-06");
  assert.equal(dias[dias.length - 1], "2024-03-01");
  assert.ok(dias.includes("2024-02-29"));
});

test("buildWeeks devuelve un array vacío si hoy no es válido", () => {
  assert.equal(api.buildWeeks("2026-02-30").length, 0);
});

/* ---------------------------------------------------------------------------
   Meses
   --------------------------------------------------------------------------- */

test("monthShort devuelve las abreviaturas en español", () => {
  const esperados = [
    "ene",
    "feb",
    "mar",
    "abr",
    "may",
    "jun",
    "jul",
    "ago",
    "sept",
    "oct",
    "nov",
    "dic",
  ];

  esperados.forEach((mes, indice) => {
    const fecha = `2026-${String(indice + 1).padStart(2, "0")}-15`;
    assert.equal(api.monthShort(fecha), mes);
  });
});

/* ---------------------------------------------------------------------------
   Validación de sesiones y minutos por día
   --------------------------------------------------------------------------- */

const HOY = "2026-12-04";

function sesion(extra) {
  return Object.assign(
    { id: "s1", fecha: HOY, tema: "Álgebra", minutos: 45, creadoEn: 1 },
    extra,
  );
}

test("isValidSession acepta sesiones completas y sin id", () => {
  assert.equal(api.isValidSession(sesion()), true);
  assert.equal(api.isValidSession(sesion({ id: undefined })), true);
  assert.equal(api.isValidSession(sesion({ minutos: 0.5 })), true);
});

test("isValidSession rechaza minutos no numéricos, no finitos, cero o negativos", () => {
  ["45", null, undefined, 0, -1, NaN, Infinity, -Infinity].forEach((minutos) => {
    assert.equal(
      api.isValidSession(sesion({ minutos })),
      false,
      "minutos=" + String(minutos),
    );
  });
});

test("isValidSession rechaza fechas inválidas y entradas que no son objetos", () => {
  ["2026-02-30", "03/12/2026", "", null, undefined].forEach((fecha) => {
    assert.equal(api.isValidSession(sesion({ fecha })), false, String(fecha));
  });

  assert.equal(api.isValidSession(null), false);
  assert.equal(api.isValidSession(undefined), false);
  assert.equal(api.isValidSession([]), false);
  assert.equal(api.isValidSession("texto"), false);
  assert.equal(api.isValidSession(42), false);
});

test("isUsableId acepta cadenas no vacías y números finitos", () => {
  assert.equal(api.isUsableId("s1"), true);
  assert.equal(api.isUsableId("0"), true);
  assert.equal(api.isUsableId(7), true);

  [null, undefined, "", {}, [], NaN, Infinity].forEach((id) => {
    assert.equal(api.isUsableId(id), false, String(id));
  });
});

test("minutesByDay devuelve un Map vacío si las sesiones no son un array", () => {
  [null, undefined, "texto", {}, 42].forEach((entrada) => {
    const totales = api.minutesByDay(entrada, HOY);
    assert.equal(totales.size, 0);
  });
});

test("minutesByDay suma varias sesiones del mismo día", () => {
  const totales = api.minutesByDay(
    [
      sesion({ id: "a", minutos: 30 }),
      sesion({ id: "b", minutos: 30 }),
      sesion({ id: "c", fecha: "2026-12-03", minutos: 10 }),
    ],
    HOY,
  );

  assert.equal(totales.get(HOY), 60);
  assert.equal(totales.get("2026-12-03"), 10);
  assert.equal(totales.size, 2);
});

test("minutesByDay suma decimales sin redondear", () => {
  const totales = api.minutesByDay(
    [sesion({ id: "a", minutos: 0.1 }), sesion({ id: "b", minutos: 0.2 })],
    HOY,
  );

  assert.equal(totales.get(HOY), 0.1 + 0.2);
});

test("minutesByDay cuenta solo la primera aparición de un id", () => {
  const totales = api.minutesByDay(
    [
      sesion({ id: "repetido", minutos: 30 }),
      sesion({ id: "repetido", minutos: 60 }),
    ],
    HOY,
  );

  assert.equal(totales.get(HOY), 30);
});

test("minutesByDay no deja que un duplicado inválido oculte al válido", () => {
  const totales = api.minutesByDay(
    [
      sesion({ id: "repetido", minutos: "no es un número" }),
      sesion({ id: "repetido", minutos: 20 }),
    ],
    HOY,
  );

  assert.equal(totales.get(HOY), 20);
});

test("minutesByDay no deja que un duplicado futuro oculte al válido", () => {
  const totales = api.minutesByDay(
    [
      sesion({ id: "repetido", fecha: "2026-12-31", minutos: 90 }),
      sesion({ id: "repetido", fecha: HOY, minutos: 25 }),
    ],
    HOY,
  );

  assert.equal(totales.get(HOY), 25);
  assert.equal(totales.has("2026-12-31"), false);
});

test("minutesByDay conserva las entradas sin id utilizable", () => {
  const totales = api.minutesByDay(
    [
      sesion({ id: undefined, minutos: 10 }),
      sesion({ id: undefined, minutos: 5 }),
      sesion({ id: null, minutos: 1 }),
    ],
    HOY,
  );

  assert.equal(totales.get(HOY), 16);
});

test("minutesByDay excluye fechas futuras", () => {
  const totales = api.minutesByDay(
    [sesion({ id: "a", fecha: "2026-12-05", minutos: 40 })],
    HOY,
  );

  assert.equal(totales.size, 0);
});

test("minutesByDay incluye las sesiones anteriores al rango", () => {
  const totales = api.minutesByDay(
    [sesion({ id: "a", fecha: "2019-01-15", minutos: 40 })],
    HOY,
  );

  assert.equal(totales.get("2019-01-15"), 40);
});

test("minutesByDay ignora entradas corruptas y sigue con las buenas", () => {
  const totales = api.minutesByDay(
    [
      null,
      "texto",
      [],
      { fecha: "2026-02-30", minutos: 10 },
      { fecha: HOY, minutos: "10" },
      { fecha: HOY, minutos: 0 },
      sesion({ id: "buena", minutos: 12 }),
    ],
    HOY,
  );

  assert.equal(totales.size, 1);
  assert.equal(totales.get(HOY), 12);
});

test("cargarSesiones devuelve [] si localStorage lanza al leer", () => {
  const apiRoto = cargarApi({
    almacenamiento: {
      getItem() {
        throw new Error("almacenamiento no disponible");
      },
      setItem() {},
      removeItem() {},
    },
  });

  assert.deepEqual(Array.from(apiRoto.cargarSesiones()), []);
});

/* ---------------------------------------------------------------------------
   Niveles y mapa completo
   --------------------------------------------------------------------------- */

test("levelForMinutes aplica los cinco tramos fijos", () => {
  assert.equal(api.levelForMinutes(0.5), 1);
  assert.equal(api.levelForMinutes(1), 1);
  assert.equal(api.levelForMinutes(14), 1);
  assert.equal(api.levelForMinutes(14.999), 1);

  assert.equal(api.levelForMinutes(15), 2);
  assert.equal(api.levelForMinutes(29), 2);
  assert.equal(api.levelForMinutes(29.999), 2);

  assert.equal(api.levelForMinutes(30), 3);
  assert.equal(api.levelForMinutes(59), 3);
  assert.equal(api.levelForMinutes(59.999), 3);

  assert.equal(api.levelForMinutes(60), 4);
  assert.equal(api.levelForMinutes(1000), 4);
});

test("levelForMinutes devuelve 0 sin minutos o con valores no válidos", () => {
  [0, -1, NaN, Infinity, -Infinity, "30", null, undefined].forEach((valor) => {
    assert.equal(api.levelForMinutes(valor), 0, String(valor));
  });
});

test("buildHeatMap devuelve una estructura vacía si hoy no es válido", () => {
  const mapa = api.buildHeatMap([sesion()], "2026-02-30");

  assert.equal(mapa.start, "");
  assert.equal(mapa.end, "");
  assert.equal(mapa.weeks.length, 0);
  assert.equal(mapa.hasAnyValidSession, false);
  assert.equal(mapa.hasDataInRange, false);
});

test("buildHeatMap devuelve una estructura vacía si las sesiones no son array", () => {
  const mapa = api.buildHeatMap("texto", HOY);

  assert.equal(mapa.weeks.length, 0);
  assert.equal(mapa.hasAnyValidSession, false);
  assert.equal(mapa.hasDataInRange, false);
});

test("buildHeatMap pinta 52 semanas y termina hoy", () => {
  const mapa = api.buildHeatMap([], HOY);

  assert.equal(mapa.start, "2025-12-08");
  assert.equal(mapa.end, HOY);
  assert.equal(mapa.weeks.length, 52);
  assert.equal(mapa.weeks[0].length, 7);

  const ultima = mapa.weeks[51];
  assert.equal(ultima[ultima.length - 1].fecha, HOY);
  assert.equal(mapa.weeks.flat().length, 362);

  mapa.weeks.flat().forEach((celda) => {
    assert.equal(typeof celda.fecha, "string");
    assert.equal(typeof celda.minutos, "number");
    assert.ok(celda.nivel >= 0 && celda.nivel <= 4);
  });
});

test("buildHeatMap sin sesiones deja todo a nivel 0", () => {
  const mapa = api.buildHeatMap([], HOY);

  assert.equal(mapa.hasAnyValidSession, false);
  assert.equal(mapa.hasDataInRange, false);
  assert.ok(mapa.weeks.flat().every((celda) => celda.nivel === 0));
  assert.ok(mapa.weeks.flat().every((celda) => celda.minutos === 0));
});

test("buildHeatMap enciende el día de hoy", () => {
  const mapa = api.buildHeatMap([sesion({ minutos: 45 })], HOY);
  const celdas = mapa.weeks.flat();
  const hoy = celdas.find((celda) => celda.fecha === HOY);

  assert.equal(hoy.minutos, 45);
  assert.equal(hoy.nivel, 3);
  assert.equal(mapa.hasAnyValidSession, true);
  assert.equal(mapa.hasDataInRange, true);
  assert.equal(celdas.filter((celda) => celda.minutos > 0).length, 1);
});

test("buildHeatMap suma varias sesiones del mismo día y decide con el total", () => {
  const mapa = api.buildHeatMap(
    [
      sesion({ id: "a", minutos: 30 }),
      sesion({ id: "b", minutos: 30 }),
    ],
    HOY,
  );
  const hoy = mapa.weeks.flat().find((celda) => celda.fecha === HOY);

  assert.equal(hoy.minutos, 60);
  assert.equal(hoy.nivel, 4);
});

test("buildHeatMap pinta un total entre 0 y 1 como nivel 1", () => {
  const mapa = api.buildHeatMap([sesion({ minutos: 0.5 })], HOY);
  const hoy = mapa.weeks.flat().find((celda) => celda.fecha === HOY);

  assert.equal(hoy.minutos, 0.5);
  assert.equal(hoy.nivel, 1);
});

test("buildHeatMap pinta una sesión de hace meses dentro del rango", () => {
  const mapa = api.buildHeatMap(
    [sesion({ id: "a", fecha: "2026-06-15", minutos: 10 })],
    HOY,
  );
  const celda = mapa.weeks.flat().find((dia) => dia.fecha === "2026-06-15");

  assert.equal(celda.minutos, 10);
  assert.equal(celda.nivel, 1);
  assert.equal(mapa.hasDataInRange, true);
});

test("buildHeatMap no pinta sesiones anteriores al rango ni futuras", () => {
  const anterior = api.buildHeatMap(
    [sesion({ id: "a", fecha: "2020-01-01", minutos: 30 })],
    HOY,
  );
  const futura = api.buildHeatMap(
    [sesion({ id: "a", fecha: "2026-12-31", minutos: 30 })],
    HOY,
  );

  assert.equal(anterior.hasAnyValidSession, true);
  assert.equal(anterior.hasDataInRange, false);
  assert.ok(anterior.weeks.flat().every((celda) => celda.minutos === 0));

  assert.equal(futura.hasAnyValidSession, true);
  assert.equal(futura.hasDataInRange, false);
  assert.ok(futura.weeks.flat().every((celda) => celda.minutos === 0));
});

test("buildHeatMap cuenta como válida una sesión antigua aunque no se pinte", () => {
  const mapa = api.buildHeatMap(
    [
      sesion({ id: "a", fecha: "2020-01-01", minutos: 30 }),
      { fecha: HOY, minutos: "no" },
    ],
    HOY,
  );

  assert.equal(mapa.hasAnyValidSession, true);
  assert.equal(mapa.hasDataInRange, false);
});

/* ---------------------------------------------------------------------------
   Etiquetas de mes
   --------------------------------------------------------------------------- */

test("monthLabels etiqueta la primera columna con el mes de inicio", () => {
  const etiquetas = api.monthLabels(api.buildWeeks(HOY));

  assert.equal(etiquetas.length, 52);
  assert.equal(etiquetas[0], "dic");
});

test("monthLabels pone la etiqueta en la columna que contiene el día 1", () => {
  const etiquetas = api.monthLabels(api.buildWeeks(HOY));

  // El 1 de enero de 2026 cae en la cuarta columna (índice 3).
  assert.equal(etiquetas[3], "ene");
});

test("monthLabels desplaza la etiqueta si el día 1 choca con la primera columna", () => {
  const semanas = api.buildWeeks("2026-12-25");
  const etiquetas = api.monthLabels(semanas);

  // El rango empieza el lunes 29 de diciembre y esa columna contiene el 1 de enero.
  assert.equal(semanas[0][0], "2025-12-29");
  assert.equal(etiquetas[0], "dic");
  assert.equal(etiquetas[1], "ene");
});

test("monthLabels usa 'sept' y cubre diciembre y enero", () => {
  const etiquetas = api.monthLabels(api.buildWeeks(HOY));

  assert.ok(etiquetas.includes("sept"));
  assert.ok(etiquetas.includes("dic"));
  assert.ok(etiquetas.includes("ene"));
});

test("monthLabels mantiene febrero en año bisiesto", () => {
  const etiquetas = api.monthLabels(api.buildWeeks("2024-03-01"));

  assert.ok(etiquetas.includes("feb"));
  assert.ok(etiquetas.includes("mar"));
});

test("monthLabels nunca pone dos etiquetas en la misma columna", () => {
  ["2026-12-04", "2026-12-28", "2024-03-01", "2027-01-01"].forEach((dia) => {
    const etiquetas = api.monthLabels(api.buildWeeks(dia));

    assert.equal(etiquetas.length, 52);
    etiquetas.forEach((etiqueta) => {
      assert.ok(etiqueta === null || typeof etiqueta === "string");
    });
  });
});

test("monthLabels acepta las celdas que devuelve buildHeatMap", () => {
  const etiquetas = api.monthLabels(api.buildHeatMap([], HOY).weeks);

  assert.equal(etiquetas[0], "dic");
  assert.equal(etiquetas[3], "ene");
});

test("monthLabels devuelve 52 huecos si no hay semanas", () => {
  const etiquetas = api.monthLabels([]);

  assert.equal(etiquetas.length, 52);
  assert.ok(etiquetas.every((etiqueta) => etiqueta === null));
});

/* ---------------------------------------------------------------------------
   Textos de la franja
   --------------------------------------------------------------------------- */

test("formatMinutes usa coma decimal y no muestra falsos ceros", () => {
  assert.equal(api.formatMinutes(45), "45");
  assert.equal(api.formatMinutes(0.5), "0,5");
  assert.equal(api.formatMinutes(1.25), "1,25");
  assert.equal(api.formatMinutes(0.1 + 0.2), "0,3");
  assert.equal(api.formatMinutes(59.999), "60");
  assert.equal(api.formatMinutes(0.001), "<0,01");
  assert.equal(api.formatMinutes(0), "0");
  assert.equal(api.formatMinutes(-5), "0");
  assert.equal(api.formatMinutes(NaN), "0");
});

test("formatDayInfo produce el texto exacto de la franja", () => {
  assert.equal(
    api.formatDayInfo("2026-12-03", 45),
    "Jueves, 3 de diciembre de 2026 · 45 min",
  );
  assert.equal(
    api.formatDayInfo("2026-12-03", 0),
    "Jueves, 3 de diciembre de 2026 · Sin sesiones",
  );
  assert.equal(
    api.formatDayInfo("2026-12-03", 0.5),
    "Jueves, 3 de diciembre de 2026 · 0,5 min",
  );
});

test("formatDayLabel describe la celda para lectores de pantalla", () => {
  assert.equal(
    api.formatDayLabel("2026-12-03", 45),
    "Jueves, 3 de diciembre de 2026 · 45 min",
  );
  assert.equal(
    api.formatDayLabel("2026-12-03", 0),
    "Jueves, 3 de diciembre de 2026 · Sin sesiones",
  );
});

/* ---------------------------------------------------------------------------
   Navegación y accesibilidad
   --------------------------------------------------------------------------- */

test("moveDay suma y resta días", () => {
  const inicio = "2025-12-08";
  const fin = "2026-12-04";

  assert.equal(api.moveDay("2026-12-03", 1, inicio, fin), "2026-12-04");
  assert.equal(api.moveDay("2026-12-03", -1, inicio, fin), "2026-12-02");
  assert.equal(api.moveDay("2026-12-03", -7, inicio, fin), "2026-11-26");
  assert.equal(api.moveDay("2026-11-20", 7, inicio, fin), "2026-11-27");
});

test("moveDay recorta al rango del mapa", () => {
  const inicio = "2025-12-08";
  const fin = "2026-12-04";

  assert.equal(api.moveDay(fin, 1, inicio, fin), fin);
  assert.equal(api.moveDay(inicio, -1, inicio, fin), inicio);
  assert.equal(api.moveDay(inicio, -7, inicio, fin), inicio);
  assert.equal(api.moveDay(fin, 7, inicio, fin), fin);
});

test("moveDay cruza mes, año y 29 de febrero", () => {
  assert.equal(api.moveDay("2026-12-31", 1, "2026-01-01", "2027-12-31"), "2027-01-01");
  assert.equal(api.moveDay("2027-01-01", -1, "2026-01-01", "2027-12-31"), "2026-12-31");
  assert.equal(api.moveDay("2024-02-28", 1, "2024-01-01", "2024-12-31"), "2024-02-29");
  assert.equal(api.moveDay("2024-02-29", 1, "2024-01-01", "2024-12-31"), "2024-03-01");
});

test("moveDay devuelve cadena vacía si la fecha no es válida", () => {
  assert.equal(api.moveDay("2026-02-30", 1, "2026-01-01", "2026-12-31"), "");
});

test("cellId construye el id de la celda", () => {
  assert.equal(api.cellId("2026-12-04"), "mapa-dia-2026-12-04");
});

/* ---------------------------------------------------------------------------
   Lectura del almacenamiento
   --------------------------------------------------------------------------- */

function apiConAlmacen(valor) {
  return cargarApi({
    almacenamiento: {
      getItem() {
        return valor;
      },
      setItem() {},
      removeItem() {},
    },
  });
}

test("cargarSesiones devuelve el array guardado", () => {
  const apiGuardado = apiConAlmacen(
    JSON.stringify([{ id: "a", fecha: HOY, tema: "T", minutos: 10, creadoEn: 1 }]),
  );
  const sesiones = apiGuardado.cargarSesiones();

  assert.equal(sesiones.length, 1);
  assert.equal(sesiones[0].id, "a");
});

test("cargarSesiones trata como vacío un JSON válido que no es array", () => {
  ["{}", '"texto"', "42", "null"].forEach((valor) => {
    assert.equal(apiConAlmacen(valor).cargarSesiones().length, 0, valor);
  });
});

test("cargarSesiones devuelve [] con JSON roto o vacío", () => {
  ["{roto", "", "["].forEach((valor) => {
    assert.equal(apiConAlmacen(valor).cargarSesiones().length, 0, valor);
  });
});

/* ---------------------------------------------------------------------------
   Paleta: contraste entre los cinco niveles (RNF-5)
   --------------------------------------------------------------------------- */

function leerCss() {
  return fs.readFileSync(path.join(__dirname, "..", "..", "legacy", "styles.css"), "utf8");
}

function colorDe(css, nombre) {
  const patron = new RegExp("--" + nombre + ":\\s*(#[0-9a-fA-F]{6})");
  const encontrado = css.match(patron);
  assert.ok(encontrado, "Falta --" + nombre + " en styles.css");
  return encontrado[1];
}

function luminancia(color) {
  const canales = [1, 3, 5].map((inicio) => {
    const valor = parseInt(color.slice(inicio, inicio + 2), 16) / 255;
    return valor <= 0.04045
      ? valor / 12.92
      : Math.pow((valor + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * canales[0] + 0.7152 * canales[1] + 0.0722 * canales[2];
}

function contraste(a, b) {
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (oscuro + 0.05);
}

test("la paleta del mapa mantiene contraste entre los cinco niveles", () => {
  const css = leerCss();
  const niveles = [0, 1, 2, 3, 4].map((nivel) => colorDe(css, "dia-" + nivel));

  assert.equal(new Set(niveles).size, 5, "Los cinco niveles deben ser distintos");

  for (let i = 1; i < niveles.length; i += 1) {
    assert.ok(
      luminancia(niveles[i]) < luminancia(niveles[i - 1]),
      `El nivel ${i} debe ser más oscuro que el ${i - 1}`,
    );
    assert.ok(
      contraste(niveles[i - 1], niveles[i]) >= 1.4,
      `Contraste insuficiente entre nivel ${i - 1} y ${i}: ` +
        contraste(niveles[i - 1], niveles[i]).toFixed(2),
    );
  }
});

/* ---------------------------------------------------------------------------
   Objetivo semanal: validación del valor (spec 901, RF-1)
   --------------------------------------------------------------------------- */

test("parseObjetivo acepta enteros y normaliza ceros a la izquierda", () => {
  ["300", "0300"].forEach((texto) => {
    const resultado = api.parseObjetivo(texto);
    assert.equal(resultado.tipo, "valido", texto);
    assert.equal(resultado.valor, 300, texto);
  });

  const conEspacios = api.parseObjetivo(" 300 ");
  assert.equal(conEspacios.tipo, "valido");
  assert.equal(conEspacios.valor, 300);

  const maximo = api.parseObjetivo("10080");
  assert.equal(maximo.tipo, "valido");
  assert.equal(maximo.valor, 10080);
});

test("parseObjetivo rechaza fuera de rango, decimales, signos, letras y espacios internos", () => {
  ["0", "10081", "1.5", "1,5", "1e3", "+5", "-5", "abc", "12 3"].forEach(
    (texto) => {
      assert.equal(api.parseObjetivo(texto).tipo, "invalido", texto);
    },
  );
});

test("parseObjetivo trata como vacío el texto sin dígitos", () => {
  ["", "   "].forEach((texto) => {
    assert.equal(api.parseObjetivo(texto).tipo, "vacio", JSON.stringify(texto));
  });
});

test("esObjetivoValido solo acepta enteros entre 1 y 10 080", () => {
  assert.equal(api.esObjetivoValido(1), true);
  assert.equal(api.esObjetivoValido(10080), true);

  [0, 10081, 1.5, NaN, Infinity, "300", null].forEach((valor) => {
    assert.equal(api.esObjetivoValido(valor), false, String(valor));
  });
});

test("parseObjetivoGuardado devuelve el número guardado", () => {
  assert.equal(api.parseObjetivoGuardado("300"), 300);
  assert.equal(api.parseObjetivoGuardado("10080"), 10080);
});

test("parseObjetivoGuardado devuelve null con texto, nulos, ceros, decimales u objetos", () => {
  ['"300"', "null", "0", "1.5", '{"valor":300}', "no-json"].forEach((valor) => {
    assert.equal(api.parseObjetivoGuardado(valor), null, valor);
  });
});

/* ---------------------------------------------------------------------------
   Objetivo semanal: semana y porcentaje (spec 901, RF-3 y RF-4)
   --------------------------------------------------------------------------- */

test("inicioDeLaSemanaDe devuelve el lunes de la semana", () => {
  assert.equal(api.inicioDeLaSemanaDe("2026-11-30"), "2026-11-30");
  assert.equal(api.inicioDeLaSemanaDe("2026-12-02"), "2026-11-30");
  assert.equal(api.inicioDeLaSemanaDe("2026-12-06"), "2026-11-30");
  assert.equal(api.inicioDeLaSemanaDe("2026-11-29"), "2026-11-23");
});

test("inicioDeLaSemanaDe devuelve cadena vacía si la fecha no es válida", () => {
  ["2026-02-30", "", null].forEach((fecha) => {
    assert.equal(api.inicioDeLaSemanaDe(fecha), "", String(fecha));
  });
});

test("calcularMinutosSemana suma varias sesiones del mismo día", () => {
  const total = api.calcularMinutosSemana(
    [sesion({ id: "a", minutos: 30 }), sesion({ id: "b", minutos: 30 })],
    HOY,
  );

  assert.equal(total, 60);
});

test("calcularMinutosSemana suma decimales sin redondear", () => {
  const total = api.calcularMinutosSemana(
    [sesion({ id: "a", minutos: 0.1 }), sesion({ id: "b", minutos: 0.2 })],
    HOY,
  );

  assert.equal(total, 0.1 + 0.2);
});

test("calcularMinutosSemana cuenta el lunes y hoy, ambos incluidos", () => {
  const total = api.calcularMinutosSemana(
    [
      sesion({ id: "a", fecha: "2026-11-30", minutos: 15 }),
      sesion({ id: "b", fecha: "2026-12-03", minutos: 25 }),
    ],
    HOY,
  );

  assert.equal(total, 40);
});

test("calcularMinutosSemana no cuenta fechas futuras", () => {
  const total = api.calcularMinutosSemana(
    [sesion({ id: "a", fecha: "2026-12-05", minutos: 40 })],
    HOY,
  );

  assert.equal(total, 0);
});

test("calcularMinutosSemana no cuenta sesiones anteriores al lunes", () => {
  const total = api.calcularMinutosSemana(
    [sesion({ id: "a", fecha: "2026-11-29", minutos: 100 })],
    HOY,
  );

  assert.equal(total, 0);
});

test("calcularMinutosSemana ignora las fechas inválidas", () => {
  const total = api.calcularMinutosSemana(
    [sesion({ id: "a", fecha: "2026-02-30", minutos: 40 })],
    HOY,
  );

  assert.equal(total, 0);
});

test("calcularMinutosSemana ignora minutos negativos, cero, no finitos o texto", () => {
  [-5, 0, NaN, Infinity, -Infinity, "45"].forEach((minutos) => {
    assert.equal(
      api.calcularMinutosSemana([sesion({ id: "a", minutos })], HOY),
      0,
      String(minutos),
    );
  });
});

test("calcularMinutosSemana suma las entradas válidas e ignora el resto", () => {
  const total = api.calcularMinutosSemana(
    [
      null,
      "texto",
      sesion({ id: "a", minutos: -10 }),
      sesion({ id: "b", minutos: "no es un número" }),
      sesion({ id: "c", fecha: "2026-12-31", minutos: 50 }),
      sesion({ id: "d", fecha: "2026-11-20", minutos: 50 }),
      sesion({ id: "e", minutos: 12 }),
      sesion({ id: "f", fecha: "2026-12-01", minutos: 8 }),
    ],
    HOY,
  );

  assert.equal(total, 20);
});

test("calcularMinutosSemana suma todos los id duplicados", () => {
  const total = api.calcularMinutosSemana(
    [
      sesion({ id: "repetido", minutos: 30 }),
      sesion({ id: "repetido", minutos: 60 }),
    ],
    HOY,
  );

  assert.equal(total, 90);
});

test("calcularMinutosSemana devuelve 0 si hoy no es válido", () => {
  ["2026-02-30", "", null].forEach((today) => {
    assert.equal(
      api.calcularMinutosSemana([sesion({ minutos: 30 })], today),
      0,
      String(today),
    );
  });
});

test("calcularPorcentaje redondea hacia abajo y limita al 100", () => {
  assert.equal(api.calcularPorcentaje(145, 300), 48);
  assert.equal(api.calcularPorcentaje(300, 300), 100);
  assert.equal(api.calcularPorcentaje(320, 300), 100);
});

test("calcularPorcentaje no se deja engañar por el ruido binario", () => {
  // 87/300*100 es 28.999999999999996: sin corregir, Math.floor daría 28.
  assert.equal(api.calcularPorcentaje(87, 300), 29);
  assert.equal(api.calcularPorcentaje(171, 300), 57);
  assert.equal(api.calcularPorcentaje(174, 300), 58);
  // Diez sesiones de 0,1 min suman 0.9999999999999999.
  assert.equal(api.calcularPorcentaje(0.9999999999999999, 1), 100);
});

test("objetivoCumplido compara sin ruido binario", () => {
  assert.equal(api.objetivoCumplido(300, 300), true);
  assert.equal(api.objetivoCumplido(320, 300), true);
  assert.equal(api.objetivoCumplido(299, 300), false);
  // Diez sesiones de 0,1 min con objetivo 1: cumple aunque la suma sea 0.999...
  assert.equal(api.objetivoCumplido(0.9999999999999999, 1), true);
  assert.equal(api.objetivoCumplido(299.99999999999994, 300), true);
});

test("objetivoCumplido devuelve false con entradas no válidas", () => {
  [0, -1, 1.5, NaN, Infinity, "300", null].forEach((objetivo) => {
    assert.equal(api.objetivoCumplido(300, objetivo), false, String(objetivo));
  });

  [NaN, Infinity, -Infinity, "300", null, undefined].forEach((minutos) => {
    assert.equal(api.objetivoCumplido(minutos, 300), false, String(minutos));
  });
});

test("calcularPorcentaje devuelve 0 sin minutos o con un objetivo no válido", () => {
  assert.equal(api.calcularPorcentaje(0, 300), 0);
  assert.equal(api.calcularPorcentaje(0.5, 300), 0);

  [0, -1, 1.5, NaN, Infinity, "300", null].forEach((objetivo) => {
    assert.equal(api.calcularPorcentaje(145, objetivo), 0, String(objetivo));
  });
});

/* ---------------------------------------------------------------------------
   Objetivo semanal: persistencia (spec 901, RF-2)
   --------------------------------------------------------------------------- */

const CLAVE_OBJETIVO = "diarioDeEstudio.objetivoSemanal";

test("cargarObjetivo devuelve el número guardado", () => {
  assert.equal(apiConAlmacen("300").cargarObjetivo(), 300);
  assert.equal(apiConAlmacen("10080").cargarObjetivo(), 10080);
});

test("cargarObjetivo devuelve null con valores no válidos", () => {
  ["0", "1.5", "null", '"300"', "no-json"].forEach((valor) => {
    assert.equal(apiConAlmacen(valor).cargarObjetivo(), null, valor);
  });
});

test("cargarObjetivo devuelve null si no hay valor o si getItem lanza", () => {
  assert.equal(apiConAlmacen(null).cargarObjetivo(), null);

  const apiRoto = cargarApi({
    almacenamiento: {
      getItem() {
        throw new Error("almacenamiento no disponible");
      },
      setItem() {},
      removeItem() {},
    },
  });

  assert.equal(apiRoto.cargarObjetivo(), null);
});

test("cargarObjetivo no borra ni reescribe un valor guardado inválido", () => {
  let borrados = 0;
  let escrituras = 0;

  const apiInvalido = cargarApi({
    almacenamiento: {
      getItem() {
        return "no-json";
      },
      setItem() {
        escrituras += 1;
      },
      removeItem() {
        borrados += 1;
      },
    },
  });

  assert.equal(apiInvalido.cargarObjetivo(), null);
  assert.equal(borrados, 0);
  assert.equal(escrituras, 0);
});

test("guardarObjetivo escribe la clave y el número como JSON", () => {
  const llamadas = [];

  const apiGuarda = cargarApi({
    almacenamiento: {
      getItem() {
        return null;
      },
      setItem(clave, valor) {
        llamadas.push([clave, valor]);
      },
      removeItem() {},
    },
  });

  apiGuarda.guardarObjetivo(300);

  assert.deepEqual(llamadas, [[CLAVE_OBJETIVO, "300"]]);
});

test("guardarObjetivo propaga el error si setItem lanza", () => {
  const apiFalla = cargarApi({
    almacenamiento: {
      getItem() {
        return null;
      },
      setItem() {
        throw new Error("cuota agotada");
      },
      removeItem() {},
    },
  });

  assert.throws(() => apiFalla.guardarObjetivo(300), /cuota agotada/);
});

test("quitarObjetivo elimina la clave del objetivo", () => {
  const borradas = [];

  const apiQuita = cargarApi({
    almacenamiento: {
      getItem() {
        return null;
      },
      setItem() {},
      removeItem(clave) {
        borradas.push(clave);
      },
    },
  });

  apiQuita.quitarObjetivo();

  assert.deepEqual(borradas, [CLAVE_OBJETIVO]);
});

test("quitarObjetivo propaga el error si removeItem lanza", () => {
  const apiFalla = cargarApi({
    almacenamiento: {
      getItem() {
        return null;
      },
      setItem() {},
      removeItem() {
        throw new Error("no se pudo quitar");
      },
    },
  });

  assert.throws(() => apiFalla.quitarObjetivo(), /no se pudo quitar/);
});
