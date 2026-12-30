import { formatearFechaLocal, esFechaValida } from "../lib/fechas.js";
import {
  calcularRacha,
  calcularMejorRacha,
  calcularMinutosSemana,
  calcularDiasMes,
  formatearMinutos,
  textoDias,
} from "../lib/sesiones.js";
import {
  construirMapa,
  etiquetasMes,
  formatDayLabel,
  moverDia,
  elegirDiaActivo,
  cellId as idCelda,
} from "../lib/mapa.js";
import { parsearObjetivo, calcularPorcentaje, objetivoCumplido } from "../lib/objetivo.js";
import { validarSesionNueva, sesionNuevaEsValida } from "../lib/validacion.js";

const zona = document.getElementById("zona-diario");
const estadoCarga = document.getElementById("estado-carga");
const contenido = document.getElementById("contenido-diario");
const avisoConexion = document.getElementById("aviso-conexion");
const avisoEstado = document.getElementById("aviso-estado");
const avisoError = document.getElementById("aviso-error");
const avisoFormDeshabilitado = document.getElementById("aviso-form-deshabilitado");

const rachaNumero = document.getElementById("racha-numero");
const mejorRachaNumero = document.getElementById("mejor-racha-numero");
const minutosSemanaEl = document.getElementById("minutos-semana");
const diasMesEl = document.getElementById("dias-mes");

const campoObjetivo = /** @type {HTMLInputElement} */ (document.getElementById("objetivo"));
const botonGuardarObjetivo = /** @type {HTMLButtonElement} */ (document.getElementById("guardar-objetivo"));
const botonQuitarObjetivo = /** @type {HTMLButtonElement} */ (document.getElementById("quitar-objetivo"));
const errorObjetivo = document.getElementById("error-objetivo");
const objetivoPorcentaje = document.getElementById("objetivo-porcentaje");
const objetivoDetalle = document.getElementById("objetivo-detalle");
const objetivoBarra = document.getElementById("objetivo-barra");
const objetivoBarraRelleno = document.getElementById("objetivo-barra-relleno");

const mapaMeses = document.getElementById("mapa-meses");
const mapaRejilla = document.getElementById("mapa-rejilla");
const mapaFranja = document.getElementById("mapa-franja");
const mapaVacio = document.getElementById("mapa-vacio");
const mapaScroll = document.getElementById("mapa-scroll");

const formulario = /** @type {HTMLFormElement} */ (document.getElementById("formulario-sesion"));
const campoFecha = /** @type {HTMLInputElement} */ (document.getElementById("fecha"));
const campoTema = /** @type {HTMLInputElement} */ (document.getElementById("tema"));
const campoMinutos = /** @type {HTMLInputElement} */ (document.getElementById("minutos"));
const botonGuardarSesion = /** @type {HTMLButtonElement} */ (document.getElementById("guardar-sesion"));
const avisoFutura = document.getElementById("aviso-futura");

const listaSesiones = document.getElementById("lista-sesiones");
const sesionesVacias = document.getElementById("sesiones-vacias");

const botonCerrar = document.getElementById("cerrar-sesion");

/** @type {{ id: string, fecha: string, tema: string, minutos: number }[]} */
let sesiones = [];
/** @type {number | null} */
let objetivo = null;
let cargado = false;

// El mapa se repinta tras cada escritura. Estas dos variables conservan el día
// activo y la posición del scroll entre repintes (RF-9).
/** @type {string | null} */
let diaActivo = null;
let scrollInicialHecho = false;

// Aviso de sesión caducada al entrar (RF-5). El middleware no añade este
// parámetro a las respuestas 401 de la API.
const ENTRAR_CADUCADA = "/entrar?sesion=caducada";

function hoyLocal() {
  return formatearFechaLocal(new Date());
}

function mostrarAviso(el, texto) {
  if (!el) return;
  el.textContent = texto;
  el.hidden = !texto;
}

function limpiarAvisos() {
  mostrarAviso(avisoEstado, "");
  mostrarAviso(avisoError, "");
}

function mostrarError(texto) {
  mostrarAviso(avisoEstado, "");
  if (avisoError) avisoError.className = "aviso-estado aviso-estado--error";
  mostrarAviso(avisoError, texto);
}

function mostrarExito(texto) {
  mostrarAviso(avisoError, "");
  if (avisoEstado) avisoEstado.className = "aviso-estado aviso-estado--exito";
  mostrarAviso(avisoEstado, texto);
}

function estaSinConexion() {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

function aplicarEstadoConexion() {
  const offline = estaSinConexion();
  if (avisoConexion) avisoConexion.hidden = !offline;
  if (avisoFormDeshabilitado) avisoFormDeshabilitado.hidden = !offline;

  const controles = [campoFecha, campoTema, campoMinutos, botonGuardarSesion, campoObjetivo, botonGuardarObjetivo, botonQuitarObjetivo];
  for (const c of controles) {
    if (c) c.disabled = offline;
  }

  if (contenido && cargado) {
    contenido.style.opacity = offline ? "0.85" : "";
  }
}

function generarId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const h = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

async function pedirDiario() {
  const r = await fetch("/api/diario", { headers: { accept: "application/json" } });
  if (r.status === 401) {
    window.location.assign(ENTRAR_CADUCADA);
    return null;
  }
  let cuerpo = null;
  try {
    cuerpo = await r.json();
  } catch {
    cuerpo = null;
  }
  if (!r.ok || !cuerpo || cuerpo.ok !== true) {
    throw new Error((cuerpo && cuerpo.mensaje) || "No se ha podido cargar el diario.");
  }
  return cuerpo;
}

function renderizar() {
  const hoy = hoyLocal();
  const minutosSemana = calcularMinutosSemana(sesiones, hoy);
  const diasMes = calcularDiasMes(sesiones, hoy);

  if (rachaNumero) rachaNumero.textContent = String(calcularRacha(sesiones, hoy));
  if (mejorRachaNumero) mejorRachaNumero.textContent = String(calcularMejorRacha(sesiones, hoy));
  if (minutosSemanaEl) minutosSemanaEl.textContent = formatearMinutos(minutosSemana);
  if (diasMesEl) diasMesEl.textContent = textoDias(diasMes);

  renderizarObjetivo(minutosSemana);
  renderizarMapa(hoy);
  renderizarLista();
}

function renderizarObjetivo(minutosSemana) {
  if (!objetivoPorcentaje || !objetivoDetalle) return;
  const minutos = typeof minutosSemana === "number" ? minutosSemana : 0;

  /** Muestra u oculta la barra y ajusta su valor accesible (RF-10). */
  const pintarBarra = (porcentaje, visible) => {
    if (objetivoBarra) {
      objetivoBarra.hidden = !visible;
      objetivoBarra.setAttribute("aria-valuenow", String(porcentaje));
      objetivoBarra.setAttribute("aria-valuetext", `${porcentaje} %`);
    }
    if (objetivoBarraRelleno) {
      objetivoBarraRelleno.style.width = visible ? `${Math.min(porcentaje, 100)}%` : "0%";
    }
  };

  if (objetivo === null) {
    objetivoPorcentaje.textContent = "Sin objetivo";
    objetivoDetalle.textContent = "Define cuántos minutos quieres estudiar esta semana.";
    if (botonQuitarObjetivo) botonQuitarObjetivo.hidden = true;
    pintarBarra(0, false);
    return;
  }
  if (botonQuitarObjetivo) botonQuitarObjetivo.hidden = false;
  const porcentaje = calcularPorcentaje(minutos, objetivo);
  objetivoPorcentaje.textContent = `${porcentaje} %`;
  const cumplido = objetivoCumplido(minutos, objetivo);
  const detalle = `${formatearMinutos(minutos)} de ${formatearMinutos(objetivo)} min`;
  objetivoDetalle.textContent = cumplido ? `${detalle}. Objetivo cumplido.` : `${detalle}.`;
  pintarBarra(porcentaje, true);
}

function nombreNivel(nivel) {
  if (nivel === 0) return "sin actividad";
  if (nivel === 1) return "actividad baja";
  if (nivel === 2) return "actividad media";
  if (nivel === 3) return "actividad alta";
  return "actividad muy alta";
}

function irAlExtremoDerecho(el) {
  const rtl = getComputedStyle(el).direction === "rtl";
  el.scrollLeft = rtl ? 0 : el.scrollWidth;
}

// La primera carga debe enseñar la semana actual (RF-9). El mapa se pinta con
// el contenido aún oculto (`hidden`), así que el scroll se coloca cuando el
// contenedor ya tiene ancho.
function asegurarScrollInicial() {
  if (scrollInicialHecho || !mapaScroll || mapaScroll.clientWidth === 0) return;
  irAlExtremoDerecho(mapaScroll);
  scrollInicialHecho = true;
}

function renderizarMapa(hoy) {
  if (!mapaRejilla || !mapaMeses) return;
  const mapa = construirMapa(sesiones, hoy);
  const etiquetas = etiquetasMes(mapa.weeks);
  const diaPrevio = diaActivo;
  const scrollPrevio = mapaScroll ? mapaScroll.scrollLeft : 0;

  mapaMeses.innerHTML = "";
  for (const etiqueta of etiquetas) {
    const span = document.createElement("span");
    span.textContent = etiqueta || "";
    mapaMeses.appendChild(span);
  }

  mapaRejilla.innerHTML = "";

  mapa.weeks.forEach((semana) => {
    const col = document.createElement("div");
    col.className = "semana";
    col.setAttribute("role", "row");
    for (const celda of semana) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `dia dia--nivel-${celda.nivel}`;
      btn.id = idCelda(celda.fecha);
      btn.dataset.fecha = celda.fecha;
      btn.dataset.minutos = String(celda.minutos);
      btn.dataset.nivel = String(celda.nivel);
      btn.setAttribute("role", "gridcell");
      btn.tabIndex = celda.fecha === mapa.end ? 0 : -1;
      const etiqueta = `${formatDayLabel(celda.fecha, celda.minutos)}. ${nombreNivel(celda.nivel)}.`;
      btn.setAttribute("aria-label", etiqueta);
      btn.title = formatDayLabel(celda.fecha, celda.minutos);
      btn.addEventListener("click", () => activarDia(celda.fecha, true));
      btn.addEventListener("focus", () => activarDia(celda.fecha, false));
      col.appendChild(btn);
    }
    mapaRejilla.appendChild(col);
  });

  if (mapaVacio) mapaVacio.hidden = mapa.hasAnyValidSession;

  // Al repintar, se conserva el día activo y el scroll; si el día ya no está,
  // se vuelve a hoy y al extremo derecho.
  const destino = elegirDiaActivo(diaPrevio, mapa.start, mapa.end) || hoy;
  activarDia(destino, false);

  if (scrollInicialHecho && mapaScroll) {
    if (destino === diaPrevio) {
      mapaScroll.scrollLeft = scrollPrevio;
    } else {
      irAlExtremoDerecho(mapaScroll);
    }
  }
}

function activarDia(fecha, moverFoco) {
  if (!esFechaValida(fecha) || !mapaRejilla) return;
  diaActivo = fecha;

  const botones = mapaRejilla.querySelectorAll(".dia");
  botones.forEach((b) => {
    const el = /** @type {HTMLElement} */ (b);
    const esActivo = el.dataset.fecha === fecha;
    el.classList.toggle("dia--activo", esActivo);
    el.tabIndex = esActivo ? 0 : -1;
    el.setAttribute("aria-selected", esActivo ? "true" : "false");
  });

  const activo = /** @type {HTMLElement | null} */ (mapaRejilla.querySelector(`[data-fecha="${fecha}"]`));
  if (activo) {
    const minutos = Number(activo.dataset.minutos || "0");
    if (mapaFranja) mapaFranja.textContent = formatDayLabel(fecha, minutos);
    if (moverFoco) {
      // Con teclado, se desplaza lo justo para que la celda se vea, sin saltos.
      activo.focus({ preventScroll: true });
      activo.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }
}

function manejarTecladoMapa(evento) {
  const tecla = evento.key;
  const direcciones = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
  if (!direcciones.includes(tecla)) return;

  const objetivoEl = evento.target;
  if (!(objetivoEl instanceof HTMLElement) || !objetivoEl.classList.contains("dia")) return;

  const mapa = construirMapa(sesiones, hoyLocal());
  const inicio = mapa.start;
  const fin = mapa.end;
  const actual = objetivoEl.dataset.fecha || fin;
  let siguiente = actual;

  if (tecla === "ArrowLeft") siguiente = moverDia(actual, -1, inicio, fin);
  if (tecla === "ArrowRight") siguiente = moverDia(actual, 1, inicio, fin);
  if (tecla === "ArrowUp") siguiente = moverDia(actual, -7, inicio, fin);
  if (tecla === "ArrowDown") siguiente = moverDia(actual, 7, inicio, fin);

  if (siguiente && siguiente !== actual) {
    evento.preventDefault();
    activarDia(siguiente, true);
  }
}

function fechaLegibleCorta(fecha) {
  // fecha AAAA-MM-DD válida: construir Date local a partir de sus partes.
  const [a, m, d] = fecha.split("-").map(Number);
  const dt = new Date(a, m - 1, d);
  const texto = dt.toLocaleDateString("es-ES", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function renderizarLista() {
  if (!listaSesiones || !sesionesVacias) return;
  listaSesiones.innerHTML = "";

  if (sesiones.length === 0) {
    sesionesVacias.hidden = false;
    return;
  }
  sesionesVacias.hidden = true;

  for (const s of sesiones) {
    const li = document.createElement("li");
    li.className = "sesion";

    const cab = document.createElement("div");
    cab.className = "sesion-cabecera";

    const tema = document.createElement("span");
    tema.className = "sesion-tema";
    tema.textContent = s.tema;

    const minutos = document.createElement("span");
    minutos.className = "sesion-minutos";
    minutos.textContent = `${formatearMinutos(s.minutos)} min`;

    cab.append(tema, minutos);

    const fecha = document.createElement("span");
    fecha.className = "sesion-fecha";
    fecha.textContent = fechaLegibleCorta(s.fecha);

    li.append(cab, fecha);
    listaSesiones.appendChild(li);
  }
}

function limpiarErroresFormulario() {
  for (const id of ["error-fecha", "error-tema", "error-minutos"]) {
    const el = document.getElementById(id);
    if (el) el.textContent = "";
  }
}

function mostrarErroresFormulario(errores) {
  const mapa = { fecha: "error-fecha", tema: "error-tema", minutos: "error-minutos" };
  /** @type {HTMLElement | null} */
  let primerCampo = null;
  for (const [campo, id] of Object.entries(mapa)) {
    const el = document.getElementById(id);
    if (el) el.textContent = errores[campo] || "";
    if (errores[campo] && !primerCampo) {
      primerCampo = document.getElementById(campo);
    }
  }
  if (primerCampo) primerCampo.focus();
}

function normalizarNumero(valor) {
  if (typeof valor !== "string") return NaN;
  const limpio = valor.trim().replace(",", ".");
  if (limpio === "") return NaN;
  return Number(limpio);
}

async function guardarSesion(evento) {
  evento.preventDefault();
  limpiarAvisos();
  limpiarErroresFormulario();

  if (estaSinConexion()) {
    mostrarError("Sin conexión. No puedes guardar cambios hasta que vuelvas a conectarte.");
    return;
  }

  const fecha = campoFecha.value;
  const tema = campoTema.value;
  const minutos = normalizarNumero(campoMinutos.value);

  const datos = { fecha, tema, minutos };
  const errores = validarSesionNueva(datos);
  if (!sesionNuevaEsValida(errores)) {
    mostrarErroresFormulario(errores);
    return;
  }

  botonGuardarSesion.disabled = true;
  try {
    const id = generarId();
    const r = await fetch("/api/sesiones", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ id, fecha, tema: tema.trim(), minutos }),
    });

    if (r.status === 401) {
      window.location.assign(ENTRAR_CADUCADA);
      return;
    }

    let cuerpo = null;
    try { cuerpo = await r.json(); } catch { cuerpo = null; }

    if (r.status === 422 && cuerpo && cuerpo.errores) {
      mostrarErroresFormulario(cuerpo.errores);
      return;
    }

    if (r.status === 429) {
      const espera = cuerpo && cuerpo.reintentar_en ? ` Espera ${cuerpo.reintentar_en} segundos.` : "";
      mostrarError(`Has hecho demasiados cambios en poco tiempo.${espera}`);
      return;
    }

    if (!r.ok || !cuerpo || cuerpo.ok !== true) {
      mostrarError((cuerpo && cuerpo.mensaje) || "No se ha podido guardar la sesión.");
      return;
    }

    const guardada = cuerpo.sesion;
    const existe = sesiones.some((s) => s.id === guardada.id);
    if (!existe) {
      sesiones = [guardada, ...sesiones];
    } else {
      sesiones = sesiones.map((s) => (s.id === guardada.id ? guardada : s));
    }

    renderizar();
    formulario.reset();
    campoFecha.value = hoyLocal();
    if (avisoFutura) avisoFutura.hidden = true;
    mostrarExito(r.status === 201 ? "Sesión guardada." : "La sesión ya estaba guardada.");
    campoTema.focus();
  } catch {
    mostrarError("No se ha podido guardar la sesión. Comprueba tu conexión e inténtalo de nuevo.");
  } finally {
    botonGuardarSesion.disabled = estaSinConexion();
  }
}

function actualizarAvisoFutura() {
  if (!avisoFutura) return;
  const valor = campoFecha.value;
  avisoFutura.hidden = !(esFechaValida(valor) && valor > hoyLocal());
}

async function guardarObjetivoClick() {
  limpiarAvisos();
  if (errorObjetivo) errorObjetivo.textContent = "";

  if (estaSinConexion()) {
    mostrarError("Sin conexión. No puedes guardar cambios hasta que vuelvas a conectarte.");
    return;
  }

  const valor = parsearObjetivo(campoObjetivo.value);
  if (valor === null) {
    const msg = "Escribe un número entero entre 1 y 10080.";
    if (errorObjetivo) errorObjetivo.textContent = msg;
    campoObjetivo.focus();
    return;
  }

  botonGuardarObjetivo.disabled = true;
  try {
    const r = await fetch("/api/objetivo", {
      method: "PUT",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ minutos: valor }),
    });

    if (r.status === 401) { window.location.assign(ENTRAR_CADUCADA); return; }
    let cuerpo = null;
    try { cuerpo = await r.json(); } catch { cuerpo = null; }

    if (r.status === 422) {
      const msg = (cuerpo && cuerpo.errores && cuerpo.errores.minutos) || "El objetivo no es válido.";
      if (errorObjetivo) errorObjetivo.textContent = msg;
      campoObjetivo.focus();
      return;
    }
    if (r.status === 429) {
      mostrarError("Has hecho demasiados cambios en poco tiempo. Espera un minuto.");
      return;
    }
    if (!r.ok || !cuerpo || cuerpo.ok !== true) {
      mostrarError((cuerpo && cuerpo.mensaje) || "No se ha podido guardar el objetivo.");
      return;
    }

    objetivo = cuerpo.objetivo.minutos;
    campoObjetivo.value = String(objetivo);
    renderizar();
    mostrarExito("Objetivo guardado.");
  } catch {
    mostrarError("No se ha podido guardar el objetivo. Comprueba tu conexión.");
  } finally {
    botonGuardarObjetivo.disabled = estaSinConexion();
  }
}

async function quitarObjetivoClick() {
  limpiarAvisos();
  if (errorObjetivo) errorObjetivo.textContent = "";

  if (estaSinConexion()) {
    mostrarError("Sin conexión. No puedes guardar cambios hasta que vuelvas a conectarte.");
    return;
  }

  botonQuitarObjetivo.disabled = true;
  try {
    const r = await fetch("/api/objetivo", { method: "DELETE" });
    if (r.status === 401) { window.location.assign(ENTRAR_CADUCADA); return; }
    if (r.status === 429) {
      mostrarError("Has hecho demasiados cambios en poco tiempo. Espera un minuto.");
      return;
    }
    if (!r.ok && r.status !== 204) {
      mostrarError("No se ha podido quitar el objetivo.");
      return;
    }
    objetivo = null;
    campoObjetivo.value = "";
    renderizar();
    mostrarExito("Objetivo quitado.");
  } catch {
    mostrarError("No se ha podido quitar el objetivo. Comprueba tu conexión.");
  } finally {
    botonQuitarObjetivo.disabled = estaSinConexion();
  }
}

async function cargar() {
  limpiarAvisos();
  if (zona) zona.setAttribute("aria-busy", "true");
  if (estadoCarga) {
    estadoCarga.hidden = false;
    estadoCarga.textContent = "Cargando tu diario…";
  }
  if (contenido) contenido.hidden = true;

  try {
    const cuerpo = await pedirDiario();
    if (!cuerpo) return;
    sesiones = Array.isArray(cuerpo.sesiones) ? cuerpo.sesiones : [];
    objetivo = cuerpo.objetivo && typeof cuerpo.objetivo.minutos === "number" ? cuerpo.objetivo.minutos : null;
    cargado = true;

    if (objetivo !== null) campoObjetivo.value = String(objetivo);
    campoFecha.value = hoyLocal();
    renderizar();

    if (estadoCarga) estadoCarga.hidden = true;
    if (contenido) contenido.hidden = false;
    asegurarScrollInicial();
    if (zona) zona.setAttribute("aria-busy", "false");
    aplicarEstadoConexion();
  } catch {
    if (zona) zona.setAttribute("aria-busy", "false");
    if (estadoCarga) {
      estadoCarga.hidden = false;
      estadoCarga.textContent = "No se ha podido cargar el diario.";
    }
    mostrarError("No se ha podido cargar tu diario. Comprueba tu conexión y vuelve a intentarlo.");
    let reintentar = document.getElementById("reintentar-carga");
    if (!reintentar && estadoCarga) {
      reintentar = document.createElement("button");
      reintentar.id = "reintentar-carga";
      reintentar.type = "button";
      reintentar.className = "boton boton--secundario";
      reintentar.style.width = "auto";
      reintentar.textContent = "Reintentar";
      reintentar.addEventListener("click", () => {
        reintentar.remove();
        cargar();
      });
      estadoCarga.insertAdjacentElement("afterend", reintentar);
    }
  }
}

async function recargarSilencioso() {
  if (estaSinConexion()) return;
  try {
    const cuerpo = await pedirDiario();
    if (!cuerpo) return;
    sesiones = Array.isArray(cuerpo.sesiones) ? cuerpo.sesiones : [];
    objetivo = cuerpo.objetivo && typeof cuerpo.objetivo.minutos === "number" ? cuerpo.objetivo.minutos : null;
    if (objetivo !== null) campoObjetivo.value = String(objetivo);
    else campoObjetivo.value = "";
    renderizar();
  } catch {
    // silencio: mantenemos los datos ya mostrados
  }
}

function conectarEventos() {
  formulario.addEventListener("submit", guardarSesion);
  campoFecha.addEventListener("change", actualizarAvisoFutura);
  campoFecha.addEventListener("input", actualizarAvisoFutura);
  botonGuardarObjetivo.addEventListener("click", guardarObjetivoClick);
  botonQuitarObjetivo.addEventListener("click", quitarObjetivoClick);
  if (mapaRejilla) mapaRejilla.addEventListener("keydown", manejarTecladoMapa);

  if (botonCerrar) {
    botonCerrar.addEventListener("click", async () => {
      botonCerrar.disabled = true;
      try {
        const respuesta = await fetch("/api/auth/logout", { method: "POST" });
        if (!respuesta.ok) throw new Error("La sesión sigue abierta");
        window.location.assign("/entrar");
      } catch {
        botonCerrar.disabled = false;
        mostrarError("No se ha podido cerrar la sesión. Comprueba tu conexión.");
      }
    });
  }

  window.addEventListener("online", () => {
    aplicarEstadoConexion();
    limpiarAvisos();
    mostrarExito("Conexión recuperada. Actualizando tus datos…");
    recargarSilencioso().then(() => {
      if (avisoEstado && avisoEstado.textContent === "Conexión recuperada. Actualizando tus datos…") {
        mostrarExito("Conexión recuperada.");
      }
    });
  });

  window.addEventListener("offline", () => {
    aplicarEstadoConexion();
    // El aviso persistente #aviso-conexion ya informa; evitamos duplicar role="alert".
    limpiarAvisos();
  });

  window.addEventListener("focus", () => {
    if (cargado) recargarSilencioso();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && cargado) recargarSilencioso();
  });
}

aplicarEstadoConexion();
conectarEventos();
cargar();
