/* ---------------------------------------------------------------------------
   Diario de Estudio
   ---------------------------------------------------------------------------
   Todo el estado vive en un array de sesiones guardado en localStorage.
   Cada sesión tiene esta forma:
     { id, fecha: "YYYY-MM-DD", tema, minutos, creadoEn }
   --------------------------------------------------------------------------- */

// Clave con la que guardamos las sesiones en el navegador.
const CLAVE = "diarioDeEstudio.sesiones";

// Clave propia del objetivo semanal, distinta de la de las sesiones.
const CLAVE_OBJETIVO = "diarioDeEstudio.objetivoSemanal";

// Referencias a los elementos del HTML que vamos a usar.
const formulario = document.getElementById("formulario");
const campoFecha = document.getElementById("fecha");
const campoTema = document.getElementById("tema");
const campoMinutos = document.getElementById("minutos");
const rachaNumero = document.getElementById("racha-numero");
const mejorRachaNumero = document.getElementById("mejor-racha-numero");
const minutosSemana = document.getElementById("minutos-semana");
const diasMes = document.getElementById("dias-mes");
const listaSesiones = document.getElementById("lista-sesiones");
const mensajeVacio = document.getElementById("sin-sesiones");
const mapaScroll = document.getElementById("mapa-scroll");
const mapaMeses = document.getElementById("mapa-meses");
const mapaRejilla = document.getElementById("mapa-rejilla");
const mapaFranja = document.getElementById("mapa-franja");
const mapaVacio = document.getElementById("mapa-vacio");
const formularioObjetivo = document.getElementById("formulario-objetivo");
const campoObjetivo = document.getElementById("objetivo-minutos");
const objetivoError = document.getElementById("objetivo-error");
const objetivoInvitacion = document.getElementById("objetivo-invitacion");
const objetivoProgreso = document.getElementById("objetivo-progreso");
const objetivoTexto = document.getElementById("objetivo-texto");
const objetivoBarra = document.getElementById("objetivo-barra");
const objetivoRelleno = document.getElementById("objetivo-relleno");
const objetivoEstado = document.getElementById("objetivo-estado");

/* ---------------------------------------------------------------------------
   Utilidades de fechas
   Trabajamos siempre con la fecha local del usuario (nunca con UTC).
   --------------------------------------------------------------------------- */

// Convierte un objeto Date en un texto "YYYY-MM-DD" con la fecha local.
function formatearFecha(fecha) {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return anio + "-" + mes + "-" + dia;
}

// Devuelve la fecha de hoy como "YYYY-MM-DD" en hora local.
function fechaDeHoy() {
  return formatearFecha(new Date());
}

// Devuelve el día anterior a un texto "YYYY-MM-DD".
function diaAnterior(fechaTexto) {
  const partes = fechaTexto.split("-");
  const anio = Number(partes[0]);
  const mes = Number(partes[1]);
  const dia = Number(partes[2]);

  // new Date(año, mes, día) se interpreta en hora local.
  const fecha = new Date(anio, mes - 1, dia);
  fecha.setDate(fecha.getDate() - 1);
  return formatearFecha(fecha);
}

// Convierte "2026-12-02" en algo legible: "Miércoles, 2 de diciembre de 2026".
function fechaLegible(fechaTexto) {
  const partes = fechaTexto.split("-");
  const fecha = new Date(Number(partes[0]), Number(partes[1]) - 1, Number(partes[2]));

  const texto = fecha.toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/* ---------------------------------------------------------------------------
   Mapa de calor: lógica pura de fechas y rango
   ---------------------------------------------------------------------------
   Estas funciones no tocan el DOM ni localStorage y reciben "hoy" como
   parámetro. Así se pueden probar con node --test.
   --------------------------------------------------------------------------- */

// Comprueba que el texto es una fecha real "AAAA-MM-DD" en hora local.
function isValidDate(texto) {
  if (typeof texto !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    return false;
  }

  const partes = texto.split("-");
  const anio = Number(partes[0]);
  const mes = Number(partes[1]);
  const dia = Number(partes[2]);

  // new Date(año, mes, día) se interpreta en hora local.
  const fecha = new Date(anio, mes - 1, dia);

  return (
    fecha.getFullYear() === anio &&
    fecha.getMonth() === mes - 1 &&
    fecha.getDate() === dia
  );
}

// Convierte "AAAA-MM-DD" en un Date local, o null si la fecha no existe.
function parseLocalDate(texto) {
  if (!isValidDate(texto)) {
    return null;
  }

  const partes = texto.split("-").map(Number);
  return new Date(partes[0], partes[1] - 1, partes[2]);
}

// Suma días a una fecha local y la devuelve como "AAAA-MM-DD".
function addDays(fechaTexto, dias) {
  const fecha = parseLocalDate(fechaTexto);

  if (fecha === null) {
    return "";
  }

  fecha.setDate(fecha.getDate() + dias);
  return formatearFecha(fecha);
}

// Lunes de la semana de "hoy" menos 51 semanas: el inicio del mapa.
function rangeStart(today) {
  const fecha = parseLocalDate(today);

  if (fecha === null) {
    return "";
  }

  const diasDesdeElLunes = (fecha.getDay() + 6) % 7;
  fecha.setDate(fecha.getDate() - diasDesdeElLunes - 51 * 7);
  return formatearFecha(fecha);
}

// 52 semanas de lunes a domingo, cortando la última en "hoy".
function buildWeeks(today) {
  const inicio = rangeStart(today);
  const fecha = parseLocalDate(inicio);

  if (fecha === null) {
    return [];
  }

  const semanas = [];

  for (let semana = 0; semana < 52; semana += 1) {
    const dias = [];

    for (let dia = 0; dia < 7; dia += 1) {
      const texto = formatearFecha(fecha);

      if (texto <= today) {
        dias.push(texto);
      }

      fecha.setDate(fecha.getDate() + 1);
    }

    semanas.push(dias);
  }

  return semanas;
}

// Abreviatura del mes en español, con "sept" como pide la spec.
function monthShort(fechaTexto) {
  const meses = [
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
  const fecha = parseLocalDate(fechaTexto);

  if (fecha === null) {
    return "";
  }

  return meses[fecha.getMonth()];
}

/* ---------------------------------------------------------------------------
   Mapa de calor: sesiones y minutos por día
   --------------------------------------------------------------------------- */

// Una sesión cuenta para el mapa si es un objeto con fecha real y minutos > 0.
function isValidSession(sesion) {
  return (
    sesion !== null &&
    typeof sesion === "object" &&
    !Array.isArray(sesion) &&
    isValidDate(sesion.fecha) &&
    typeof sesion.minutos === "number" &&
    Number.isFinite(sesion.minutos) &&
    sesion.minutos > 0
  );
}

// Un id sirve para deduplicar si es una cadena no vacía o un número finito.
function isUsableId(id) {
  return (
    (typeof id === "string" && id !== "") ||
    (typeof id === "number" && Number.isFinite(id))
  );
}

// Minutos totales de cada día, con las reglas de RF-3 y RF-11.
// Orden deliberado: validar, descartar futuras y después deduplicar.
function minutesByDay(sesiones, today) {
  const totales = new Map();

  if (!Array.isArray(sesiones) || !isValidDate(today)) {
    return totales;
  }

  const idsVistos = new Set();

  sesiones.forEach(function (sesion) {
    if (!isValidSession(sesion)) {
      return;
    }

    // Las fechas futuras se guardan, pero no cuentan para el mapa.
    if (sesion.fecha > today) {
      return;
    }

    if (isUsableId(sesion.id)) {
      if (idsVistos.has(sesion.id)) {
        return;
      }
      idsVistos.add(sesion.id);
    }

    const previo = totales.get(sesion.fecha) || 0;
    totales.set(sesion.fecha, previo + sesion.minutos);
  });

  return totales;
}

/* ---------------------------------------------------------------------------
   Mapa de calor: niveles y estructura de 52 semanas
   --------------------------------------------------------------------------- */

// Tramo fijo de intensidad (RF-4). Un total positivo menor que 1 es nivel 1.
function levelForMinutes(minutos) {
  if (
    typeof minutos !== "number" ||
    !Number.isFinite(minutos) ||
    minutos <= 0
  ) {
    return 0;
  }

  if (minutos < 15) {
    return 1;
  }
  if (minutos < 30) {
    return 2;
  }
  if (minutos < 60) {
    return 3;
  }
  return 4;
}

// Estructura completa del mapa: rango, semanas, celdas y banderas de estado.
function buildHeatMap(sesiones, today) {
  if (!isValidDate(today) || !Array.isArray(sesiones)) {
    return {
      start: "",
      end: "",
      weeks: [],
      hasAnyValidSession: false,
      hasDataInRange: false,
    };
  }

  const totales = minutesByDay(sesiones, today);
  const semanasBase = buildWeeks(today);
  let hasDataInRange = false;

  const weeks = semanasBase.map(function (semana) {
    return semana.map(function (fecha) {
      const minutos = totales.get(fecha) || 0;

      if (minutos > 0) {
        hasDataInRange = true;
      }

      return {
        fecha: fecha,
        minutos: minutos,
        nivel: levelForMinutes(minutos),
      };
    });
  });

  return {
    start: rangeStart(today),
    end: today,
    weeks: weeks,
    hasAnyValidSession: sesiones.some(isValidSession),
    hasDataInRange: hasDataInRange,
  };
}

/* ---------------------------------------------------------------------------
   Mapa de calor: meses, textos y navegación
   --------------------------------------------------------------------------- */

// Acepta tanto una fecha "AAAA-MM-DD" como una celda { fecha, minutos, nivel }.
function cellDate(valor) {
  if (typeof valor === "string") {
    return valor;
  }

  if (
    valor !== null &&
    typeof valor === "object" &&
    typeof valor.fecha === "string"
  ) {
    return valor.fecha;
  }

  return "";
}

// Una etiqueta de mes por columna. Si el día 1 choca con la primera columna,
// la etiqueta de ese mes pasa a la columna siguiente.
function monthLabels(semanas) {
  const etiquetas = new Array(52).fill(null);

  if (!Array.isArray(semanas) || semanas.length === 0) {
    return etiquetas;
  }

  const primera = cellDate(semanas[0] && semanas[0][0]);

  if (!isValidDate(primera)) {
    return etiquetas;
  }

  etiquetas[0] = monthShort(primera);

  semanas.forEach(function (semana, indice) {
    if (!Array.isArray(semana)) {
      return;
    }

    semana.forEach(function (valor) {
      const fecha = cellDate(valor);

      // Solo el día 1 de cada mes lleva etiqueta.
      if (!isValidDate(fecha) || fecha.slice(-2) !== "01") {
        return;
      }

      const mes = monthShort(fecha);

      if (!mes || (indice === 0 && mes === etiquetas[0])) {
        return;
      }

      if (etiquetas[indice] === null) {
        etiquetas[indice] = mes;
      } else if (etiquetas[indice] !== mes && indice + 1 < etiquetas.length) {
        // Conflicto de la primera columna: la etiqueta se desplaza.
        etiquetas[indice + 1] = mes;
      }
    });
  });

  return etiquetas;
}

// Formato de minutos solo para mostrar: máx. 2 decimales y coma decimal.
function formatMinutes(minutos) {
  if (
    typeof minutos !== "number" ||
    !Number.isFinite(minutos) ||
    minutos <= 0
  ) {
    return "0";
  }

  if (minutos < 0.01) {
    return "<0,01";
  }

  const redondeado = Math.round(minutos * 100) / 100;
  return String(redondeado).replace(".", ",");
}

// Texto de la franja: fecha completa y minutos, o «Sin sesiones».
function formatDayInfo(fecha, minutos) {
  if (!isValidDate(fecha)) {
    return "";
  }

  const base = fechaLegible(fecha);

  if (
    typeof minutos !== "number" ||
    !Number.isFinite(minutos) ||
    minutos <= 0
  ) {
    return base + " · Sin sesiones";
  }

  return base + " · " + formatMinutes(minutos) + " min";
}

// Texto accesible de cada celda.
function formatDayLabel(fecha, minutos) {
  return formatDayInfo(fecha, minutos);
}

// Mueve un día dentro del rango del mapa, sin salirse por los extremos.
function moveDay(fecha, delta, inicio, fin) {
  if (!isValidDate(fecha)) {
    return "";
  }

  const nuevo = addDays(fecha, delta);

  if (!isValidDate(inicio) || !isValidDate(fin)) {
    return nuevo;
  }

  if (nuevo < inicio) {
    return inicio;
  }
  if (nuevo > fin) {
    return fin;
  }
  return nuevo;
}

// Id de la celda, para aria-activedescendant.
function cellId(fecha) {
  return "mapa-dia-" + fecha;
}

/* ---------------------------------------------------------------------------
   Guardar y leer las sesiones
   --------------------------------------------------------------------------- */

function cargarSesiones() {
  let guardado = null;

  // Si el navegador bloquea localStorage, la app sigue funcionando.
  try {
    guardado = localStorage.getItem(CLAVE);
  } catch (error) {
    return [];
  }

  if (!guardado) {
    return [];
  }

  try {
    const datos = JSON.parse(guardado);
    return Array.isArray(datos) ? datos : [];
  } catch (error) {
    // Si lo guardado estuviera dañado, empezamos de cero sin romper la página.
    return [];
  }
}

function guardarSesiones(sesiones) {
  localStorage.setItem(CLAVE, JSON.stringify(sesiones));
}

/* ---------------------------------------------------------------------------
   Cálculo de la racha
   ---------------------------------------------------------------------------
   - Un día cuenta si tiene al menos una sesión.
   - La racha son los días consecutivos que terminan hoy.
   - Si hoy todavía no hay sesión, la racha sigue viva desde ayer.
   --------------------------------------------------------------------------- */

function calcularRacha(sesiones) {
  // Un Set con los días que tienen al menos una sesión.
  const diasConSesion = new Set(sesiones.map(function (sesion) {
    return sesion.fecha;
  }));

  let dia = fechaDeHoy();

  // Si hoy aún no hemos estudiado, empezamos a contar desde ayer.
  if (!diasConSesion.has(dia)) {
    dia = diaAnterior(dia);
  }

  let racha = 0;

  // Vamos hacia atrás mientras encontremos días con sesión.
  while (diasConSesion.has(dia)) {
    racha = racha + 1;
    dia = diaAnterior(dia);
  }

  return racha;
}

/* ---------------------------------------------------------------------------
   Cálculo de la mejor racha
   ---------------------------------------------------------------------------
   - Es la serie de días consecutivos con sesión más larga de toda la historia.
   - Se calcula con las sesiones guardadas: no se guarda en localStorage.
   - Las fechas futuras no cuentan, igual que en la racha actual.
   --------------------------------------------------------------------------- */

function calcularMejorRacha(sesiones) {
  const hoy = fechaDeHoy();

  // Días únicos con al menos una sesión, sin fechas futuras.
  const diasUnicos = new Set();

  sesiones.forEach(function (sesion) {
    if (sesion.fecha <= hoy) {
      diasUnicos.add(sesion.fecha);
    }
  });

  // De la fecha más antigua a la más reciente.
  const dias = Array.from(diasUnicos).sort();

  let mejor = 0;
  let serie = 0;
  let diaPrevio = "";

  dias.forEach(function (dia) {
    // Si este día sigue al anterior, la serie continúa; si no, empieza otra.
    if (diaPrevio !== "" && diaAnterior(dia) === diaPrevio) {
      serie = serie + 1;
    } else {
      serie = 1;
    }

    if (serie > mejor) {
      mejor = serie;
    }

    diaPrevio = dia;
  });

  return mejor;
}

/* ---------------------------------------------------------------------------
   Minutos estudiados esta semana
   ---------------------------------------------------------------------------
   - La semana va de lunes a domingo, en hora local.
   - Se suman todas las sesiones del rango: varias el mismo día suman.
   - Las fechas futuras no cuentan.
   --------------------------------------------------------------------------- */

// Lunes de la semana de una fecha "AAAA-MM-DD", o "" si la fecha no es válida.
function inicioDeLaSemanaDe(today) {
  const fecha = parseLocalDate(today);

  if (fecha === null) {
    return "";
  }

  // getDay() devuelve 0 para domingo y 6 para sábado.
  // Con esta cuenta el lunes vale 0 y el domingo 6.
  const diasDesdeElLunes = (fecha.getDay() + 6) % 7;

  fecha.setDate(fecha.getDate() - diasDesdeElLunes);
  return formatearFecha(fecha);
}

// Suma los minutos de las sesiones válidas entre el lunes y hoy, ambos incluidos.
function calcularMinutosSemana(sesiones, today) {
  if (!Array.isArray(sesiones) || !isValidDate(today)) {
    return 0;
  }

  const lunes = inicioDeLaSemanaDe(today);

  let total = 0;

  sesiones.forEach(function (sesion) {
    // Descartamos lo inválido antes de mirar el rango.
    if (!isValidSession(sesion)) {
      return;
    }

    // Las fechas "AAAA-MM-DD" se pueden comparar como texto.
    if (sesion.fecha >= lunes && sesion.fecha <= today) {
      total = total + sesion.minutos;
    }
  });

  return total;
}

/* ---------------------------------------------------------------------------
   Objetivo semanal: validación y porcentaje (lógica pura)
   ---------------------------------------------------------------------------
   Nada de DOM ni localStorage: reciben y devuelven datos y se prueban con
   node --test. El objetivo es un número entero de minutos entre 1 y 10 080
   (7 días × 24 h).
   --------------------------------------------------------------------------- */

const OBJETIVO_MINIMO = 1;
const OBJETIVO_MAXIMO = 10080;

// true solo para enteros finitos dentro del rango permitido.
function esObjetivoValido(valor) {
  return (
    typeof valor === "number" &&
    Number.isInteger(valor) &&
    valor >= OBJETIVO_MINIMO &&
    valor <= OBJETIVO_MAXIMO
  );
}

// Convierte lo escrito en el campo en { tipo: "valido", valor }, "vacio" o "invalido".
function parseObjetivo(texto) {
  const limpio = String(texto).trim();

  if (limpio === "") {
    return { tipo: "vacio" };
  }

  // Solo dígitos: nada de decimales, signos, letras ni espacios internos.
  if (!/^\d+$/.test(limpio)) {
    return { tipo: "invalido" };
  }

  // Number normaliza los ceros a la izquierda: "0300" vale 300.
  const valor = Number(limpio);

  if (!esObjetivoValido(valor)) {
    return { tipo: "invalido" };
  }

  return { tipo: "valido", valor: valor };
}

// Lee el número guardado en localStorage. Cualquier error o valor no válido → null.
function parseObjetivoGuardado(guardado) {
  if (typeof guardado !== "string") {
    return null;
  }

  try {
    const valor = JSON.parse(guardado);
    return esObjetivoValido(valor) ? valor : null;
  } catch (error) {
    return null;
  }
}

// Porcentaje entero hacia abajo, limitado al 100 %. Sin objetivo válido o sin
// minutos válidos devuelve 0.
function calcularPorcentaje(minutos, objetivo) {
  if (!esObjetivoValido(objetivo)) {
    return 0;
  }

  if (
    typeof minutos !== "number" ||
    !Number.isFinite(minutos) ||
    minutos <= 0
  ) {
    return 0;
  }

  // Dividir y multiplicar por 100 deja ruido binario: 87/300*100 es
  // 28.999999999999996. Redondeamos a 6 decimales antes de truncar para que
  // el porcentaje sea el que ve el usuario, no un decimal menos.
  const porcentaje = Math.floor(Number(((minutos / objetivo) * 100).toFixed(6)));
  return Math.min(porcentaje, 100);
}

// true cuando los minutos alcanzan el objetivo. La tolerancia 1e-9 absorbe el
// ruido de sumar decimales (diez veces 0,1 min da 0.9999999999999999).
function objetivoCumplido(minutos, objetivo) {
  if (!esObjetivoValido(objetivo)) {
    return false;
  }

  if (typeof minutos !== "number" || !Number.isFinite(minutos)) {
    return false;
  }

  return minutos >= objetivo - 1e-9;
}

/* ---------------------------------------------------------------------------
   Objetivo semanal: persistencia
   ---------------------------------------------------------------------------
   Lee, guarda y quita el objetivo en localStorage con su clave propia.
   Un valor inválido se trata como ausente pero no se borra ni se reescribe.
   --------------------------------------------------------------------------- */

// Lee el objetivo guardado. Sin valor, error de lectura o valor inválido → null.
function cargarObjetivo() {
  let guardado = null;

  try {
    guardado = localStorage.getItem(CLAVE_OBJETIVO);
  } catch (error) {
    return null;
  }

  if (guardado === null) {
    return null;
  }

  return parseObjetivoGuardado(guardado);
}

// Guarda el objetivo. Si la escritura falla, el error se propaga al formulario.
function guardarObjetivo(valor) {
  localStorage.setItem(CLAVE_OBJETIVO, JSON.stringify(valor));
}

// Quita el objetivo eliminando su clave. Si falla, el error se propaga.
function quitarObjetivo() {
  localStorage.removeItem(CLAVE_OBJETIVO);
}

/* ---------------------------------------------------------------------------
   Objetivo semanal: pintar el campo y el progreso
   ---------------------------------------------------------------------------
   El campo solo se sincroniza al arrancar (y al guardar), no en cada render,
   para no pisar lo que el usuario está escribiendo.
   --------------------------------------------------------------------------- */

function sincronizarCampoObjetivo(objetivo) {
  campoObjetivo.value = objetivo === null ? "" : String(objetivo);
}

function renderizarObjetivo(objetivo, minutos) {
  if (objetivo === null) {
    // Sin objetivo: invitación a fijarlo, sin barra ni porcentaje.
    objetivoInvitacion.hidden = false;
    objetivoProgreso.hidden = true;
    objetivoEstado.hidden = true;
    return;
  }

  objetivoInvitacion.hidden = true;
  objetivoProgreso.hidden = false;

  const porcentaje = calcularPorcentaje(minutos, objetivo);
  const texto =
    formatMinutes(minutos) +
    " de " +
    formatMinutes(objetivo) +
    " min · " +
    porcentaje +
    " %";

  objetivoTexto.textContent = texto;
  objetivoRelleno.style.width = porcentaje + "%";
  objetivoBarra.setAttribute("aria-valuemax", String(objetivo));
  // Redondeamos a 2 decimales para que el lector de pantalla no anuncie ruido
  // binario (0.9999999999999999) y coincida con el texto visible.
  const minutosParaAria = Number(Math.min(minutos, objetivo).toFixed(2));
  objetivoBarra.setAttribute("aria-valuenow", String(minutosParaAria));
  objetivoBarra.setAttribute("aria-valuetext", texto);
  objetivoEstado.hidden = !objetivoCumplido(minutos, objetivo);
}

/* ---------------------------------------------------------------------------
   Días estudiados este mes
   ---------------------------------------------------------------------------
   - Mes natural en hora local: del día 1 hasta hoy.
   - Varias sesiones el mismo día cuentan como un solo día.
   - Las fechas futuras no cuentan.
   --------------------------------------------------------------------------- */

function inicioDelMes() {
  const hoy = new Date();
  // Día 1 del mes actual, construido en hora local.
  return formatearFecha(new Date(hoy.getFullYear(), hoy.getMonth(), 1));
}

function calcularDiasDelMes(sesiones) {
  const inicio = inicioDelMes();
  const hoy = fechaDeHoy();

  // Un Set guarda cada día una sola vez.
  const dias = new Set();

  sesiones.forEach(function (sesion) {
    if (sesion.fecha >= inicio && sesion.fecha <= hoy) {
      dias.add(sesion.fecha);
    }
  });

  return dias.size;
}

// "1 día" / "2 días"
function textoDias(dias) {
  return dias + (dias === 1 ? " día" : " días");
}

/* ---------------------------------------------------------------------------
   Dibujar la lista de sesiones
   --------------------------------------------------------------------------- */

// Ordena de la más reciente a la más antigua.
// Si dos sesiones son del mismo día, primero la que se apuntó después.
function compararSesiones(a, b) {
  if (a.fecha !== b.fecha) {
    return a.fecha < b.fecha ? 1 : -1;
  }
  return b.creadoEn - a.creadoEn;
}

// Crea el elemento <li> de una sesión.
function crearItem(sesion) {
  const item = document.createElement("li");
  item.className = "sesion";

  const info = document.createElement("div");
  info.className = "sesion-info";

  const tema = document.createElement("p");
  tema.className = "sesion-tema";
  tema.textContent = sesion.tema;

  const fecha = document.createElement("p");
  fecha.className = "sesion-fecha";
  fecha.textContent = fechaLegible(sesion.fecha);

  const minutos = document.createElement("span");
  minutos.className = "sesion-minutos";
  minutos.textContent = sesion.minutos + " min";

  info.append(tema, fecha);
  item.append(info, minutos);
  return item;
}

function pintarLista(sesiones) {
  const ordenadas = sesiones.slice().sort(compararSesiones);

  // Vaciamos la lista antes de volver a dibujarla.
  listaSesiones.innerHTML = "";

  // Mostramos el aviso solo cuando no hay ninguna sesión.
  mensajeVacio.hidden = ordenadas.length > 0;

  ordenadas.forEach(function (sesion) {
    listaSesiones.appendChild(crearItem(sesion));
  });
}

/* ---------------------------------------------------------------------------
   Mapa de calor: pintado, consulta y teclado
   --------------------------------------------------------------------------- */

const TEXTO_REPOSO = "Selecciona un día para ver su fecha y minutos";

// Estado de la interfaz del mapa (no interviene en los cálculos).
let currentMap = null;
let activeDate = null;
let dayElements = new Map();
let mapHasRendered = false;

// Activa un día: un solo activo a la vez y franja actualizada.
function activateDay(fecha, desplazar) {
  const boton = dayElements.get(fecha);

  if (!boton) {
    return;
  }

  if (activeDate !== null && dayElements.has(activeDate)) {
    dayElements.get(activeDate).classList.remove("dia--activo");
  }

  activeDate = fecha;
  boton.classList.add("dia--activo");
  mapaScroll.setAttribute("aria-activedescendant", boton.id);
  mapaFranja.textContent = formatDayInfo(fecha, Number(boton.dataset.minutos));

  if (desplazar) {
    boton.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}

// Vuelve al estado de reposo de la franja.
function resetActiveDay() {
  if (activeDate !== null && dayElements.has(activeDate)) {
    dayElements.get(activeDate).classList.remove("dia--activo");
  }

  activeDate = null;
  mapaScroll.removeAttribute("aria-activedescendant");
  mapaFranja.textContent = TEXTO_REPOSO;
}

// Pinta meses, semanas y celdas a partir de la estructura pura.
function renderMap(sesiones, today) {
  const desplazamientoPrevio = mapaScroll.scrollLeft;

  currentMap = buildHeatMap(sesiones, today);

  mapaMeses.replaceChildren();
  mapaRejilla.replaceChildren();

  if (currentMap.weeks.length === 0) {
    dayElements = new Map();
    resetActiveDay();
    mapaVacio.hidden = false;
    return;
  }

  // Fila de meses: una etiqueta (o hueco) por columna.
  const fragmentoMeses = document.createDocumentFragment();

  monthLabels(currentMap.weeks).forEach(function (etiqueta) {
    const celdaMes = document.createElement("span");
    celdaMes.textContent = etiqueta || "";
    fragmentoMeses.appendChild(celdaMes);
  });

  mapaMeses.appendChild(fragmentoMeses);

  // Semanas y celdas: 52 columnas de lunes a domingo.
  dayElements = new Map();
  const fragmentoRejilla = document.createDocumentFragment();

  currentMap.weeks.forEach(function (semana) {
    const fila = document.createElement("div");
    fila.className = "semana";
    fila.setAttribute("role", "row");

    semana.forEach(function (celda) {
      const boton = document.createElement("button");
      boton.type = "button";
      boton.className = "dia dia--nivel-" + celda.nivel;
      boton.id = cellId(celda.fecha);
      boton.dataset.fecha = celda.fecha;
      boton.dataset.minutos = String(celda.minutos);
      boton.setAttribute("role", "gridcell");
      boton.setAttribute("tabindex", "-1");
      boton.setAttribute(
        "aria-label",
        formatDayLabel(celda.fecha, celda.minutos),
      );

      dayElements.set(celda.fecha, boton);
      fila.appendChild(boton);
    });

    fragmentoRejilla.appendChild(fila);
  });

  mapaRejilla.appendChild(fragmentoRejilla);

  // El aviso de vacío depende de que exista alguna sesión válida (RF-12).
  mapaVacio.hidden = currentMap.hasAnyValidSession;

  if (activeDate !== null && dayElements.has(activeDate)) {
    activateDay(activeDate, false);
  } else {
    resetActiveDay();
  }

  // Primera pintada: lo más reciente a la vista. Después, no moverse.
  if (mapHasRendered) {
    mapaScroll.scrollLeft = desplazamientoPrevio;
  } else {
    mapaScroll.scrollLeft = mapaScroll.scrollWidth;
  }

  mapHasRendered = true;
}

/* --- Ratón y táctil --- */

mapaRejilla.addEventListener("pointerover", function (evento) {
  if (evento.pointerType && evento.pointerType !== "mouse") {
    return;
  }

  const boton = evento.target.closest(".dia");

  if (boton) {
    activateDay(boton.dataset.fecha, false);
  }
});

mapaRejilla.addEventListener("pointerdown", function (evento) {
  const boton = evento.target.closest(".dia");

  if (!boton) {
    return;
  }

  activateDay(boton.dataset.fecha, false);
  mapaScroll.focus({ preventScroll: true });
  evento.preventDefault();
});

// Respaldo para clics generados sin puntero (lectores de pantalla).
mapaRejilla.addEventListener("click", function (evento) {
  const boton = evento.target.closest(".dia");

  if (boton) {
    activateDay(boton.dataset.fecha, false);
  }
});

// Tocar o hacer clic fuera del mapa vuelve al reposo.
document.addEventListener("pointerdown", function (evento) {
  if (!mapaScroll.contains(evento.target)) {
    resetActiveDay();
  }
});

/* --- Teclado --- */

mapaScroll.addEventListener("focus", function () {
  if (activeDate === null && currentMap !== null) {
    activateDay(currentMap.end, false);
  }
});

mapaScroll.addEventListener("focusout", function (evento) {
  if (evento.relatedTarget && mapaScroll.contains(evento.relatedTarget)) {
    return;
  }

  resetActiveDay();
});

mapaScroll.addEventListener("keydown", function (evento) {
  const deltas = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -7,
    ArrowDown: 7,
  };

  if (!(evento.key in deltas)) {
    return;
  }

  evento.preventDefault();

  if (currentMap === null || currentMap.weeks.length === 0) {
    return;
  }

  const base = activeDate === null ? currentMap.end : activeDate;
  const nuevo = moveDay(base, deltas[evento.key], currentMap.start, currentMap.end);

  if (nuevo) {
    activateDay(nuevo, true);
  }
});

/* ---------------------------------------------------------------------------
   Dibujar toda la página
   --------------------------------------------------------------------------- */

function renderizar() {
  const sesiones = cargarSesiones();
  const today = fechaDeHoy();
  const racha = calcularRacha(sesiones);
  rachaNumero.textContent = racha;
  // El subrayado de rotulador solo aparece cuando hay racha.
  rachaNumero.classList.toggle("racha-cifra--vacia", racha === 0);
  mejorRachaNumero.textContent = calcularMejorRacha(sesiones);
  const minutos = calcularMinutosSemana(sesiones, today);
  minutosSemana.textContent = formatMinutes(minutos);
  renderizarObjetivo(cargarObjetivo(), minutos);
  diasMes.textContent = textoDias(calcularDiasDelMes(sesiones));
  pintarLista(sesiones);
  renderMap(sesiones, today);
}

/* ---------------------------------------------------------------------------
   Guardar una sesión nueva
   --------------------------------------------------------------------------- */

formulario.addEventListener("submit", function (evento) {
  evento.preventDefault();

  const fecha = campoFecha.value;
  const tema = campoTema.value.trim();
  const minutos = Number(campoMinutos.value);

  // El navegador ya valida los campos obligatorios, pero comprobamos igualmente.
  if (!fecha || !tema || !Number.isFinite(minutos) || minutos <= 0) {
    return;
  }

  const nuevaSesion = {
    id: String(Date.now()) + Math.random().toString(36).slice(2, 7),
    fecha: fecha,
    tema: tema,
    minutos: minutos,
    creadoEn: Date.now(),
  };

  const sesiones = cargarSesiones();
  sesiones.push(nuevaSesion);
  guardarSesiones(sesiones);

  // Dejamos el formulario listo para la siguiente sesión.
  formulario.reset();
  campoFecha.value = fechaDeHoy();
  campoTema.focus();

  renderizar();
});

/* ---------------------------------------------------------------------------
   Guardar o quitar el objetivo desde el formulario
   ---------------------------------------------------------------------------
   El mensaje de error se muestra con textContent y hidden, sin alert() ni
   validación nativa (el formulario lleva novalidate).
   --------------------------------------------------------------------------- */

// Mensajes en español, tal como los pide la spec.
const MENSAJE_OBJETIVO_INVALIDO =
  "Escribe un número entero de minutos entre 1 y 10 080.";
const MENSAJE_OBJETIVO_ERROR =
  "No se pudo guardar el objetivo. Inténtalo de nuevo.";

function mostrarErrorObjetivo(mensaje) {
  objetivoError.textContent = mensaje;
  objetivoError.hidden = false;
}

function limpiarErrorObjetivo() {
  objetivoError.textContent = "";
  objetivoError.hidden = true;
}

formularioObjetivo.addEventListener("submit", function (evento) {
  evento.preventDefault();

  const resultado = parseObjetivo(campoObjetivo.value);

  if (resultado.tipo === "invalido") {
    // Conservamos el texto para que se pueda corregir; el objetivo no cambia.
    mostrarErrorObjetivo(MENSAJE_OBJETIVO_INVALIDO);
    return;
  }

  if (resultado.tipo === "vacio") {
    try {
      quitarObjetivo();
    } catch (error) {
      mostrarErrorObjetivo(MENSAJE_OBJETIVO_ERROR);
      // El objetivo anterior sigue vigente: lo devolvemos al campo.
      sincronizarCampoObjetivo(cargarObjetivo());
      return;
    }

    limpiarErrorObjetivo();
    campoObjetivo.value = "";
    renderizar();
    return;
  }

  try {
    guardarObjetivo(resultado.valor);
  } catch (error) {
    // Se mantiene el objetivo anterior y el texto que escribió el usuario.
    mostrarErrorObjetivo(MENSAJE_OBJETIVO_ERROR);
    return;
  }

  limpiarErrorObjetivo();
  // Normalizamos ceros a la izquierda y espacios.
  campoObjetivo.value = String(resultado.valor);
  renderizar();
});

/* ---------------------------------------------------------------------------
   Arranque de la página
   --------------------------------------------------------------------------- */

// La fecha del formulario empieza en hoy (pero se puede cambiar).
campoFecha.value = fechaDeHoy();

// El campo del objetivo muestra lo que hubiera guardado.
sincronizarCampoObjetivo(cargarObjetivo());

// Dibujamos la racha y la lista con lo que hubiera guardado.
renderizar();
