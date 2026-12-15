/**
 * Importación manual y asistida de sesiones del Diario de Estudio (T7).
 *
 * Lee un JSON exportado desde la app antigua y lo inserta en la cuenta indicada.
 * - NO crea cuentas. La cuenta debe existir y estar verificada.
 * - Idempotente: reimportar no duplica (clave: usuario_id + origen_id).
 * - --dry-run no escribe nada.
 * - Nunca imprime el contenido de las sesiones ni el JSON.
 *
 * Uso:
 *   node scripts/importar.js --email ana@ejemplo.test --archivo export.json --dry-run
 *   node scripts/importar.js --email ana@ejemplo.test --archivo export.json
 *   node scripts/importar.js --email ana@ejemplo.test --archivo export.json --objetivo=conservar|importar
 */

import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import pg from "pg";
import { validarSesionNueva, sesionNuevaEsValida } from "../src/lib/validacion.js";

const CADENA_POR_DEFECTO = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

function errorUsuario(mensaje) {
  const err = new Error(mensaje);
  err.codigo = "IMPORTACION";
  return err;
}

function normalizarEmail(valor) {
  return typeof valor === "string" ? valor.trim().toLowerCase() : "";
}

function esObjetivoValido(valor) {
  return typeof valor === "number" && Number.isInteger(valor) && valor >= 1 && valor <= 10080;
}

// Rango razonable para un `creadoEn` migrado (Anexo C de la spec): desde el
// 1 de enero de 2000 hasta un día después de ahora. La app antigua guarda el
// instante como número de milisegundos; el formato versionado admite también
// una cadena ISO 8601. Fuera de rango o ilegible se descarta y el servidor
// pone el momento de la importación.
const INSTANTE_MINIMO = Date.parse("2000-01-01T00:00:00Z");
const UN_DIA_MS = 24 * 60 * 60 * 1000;

/**
 * Devuelve el instante como cadena ISO si es válido y está en rango; si no,
 * `null` (el servidor pondrá su propio valor).
 *
 * @param {unknown} valor Número de milisegundos o cadena ISO 8601.
 * @returns {string | null}
 */
function normalizarInstante(valor) {
  let ms;
  if (typeof valor === "number" && Number.isFinite(valor)) {
    ms = valor;
  } else if (typeof valor === "string" && valor.trim() !== "") {
    ms = Date.parse(valor);
  } else {
    return null;
  }
  if (!Number.isFinite(ms)) return null;
  if (ms < INSTANTE_MINIMO || ms > Date.now() + UN_DIA_MS) return null;
  return new Date(ms).toISOString();
}

function hashOrigen(sesion) {
  const crudo = [
    sesion && sesion.fecha !== undefined ? sesion.fecha : "",
    sesion && sesion.tema !== undefined ? sesion.tema : "",
    sesion && sesion.minutos !== undefined ? sesion.minutos : "",
    sesion && sesion.creadoEn !== undefined ? sesion.creadoEn : "",
  ].join("|");
  return "hash:" + createHash("sha256").update(crudo, "utf8").digest("hex");
}

function origenIdDe(sesion) {
  if (sesion && typeof sesion.id === "string" && sesion.id.trim() !== "") {
    return sesion.id;
  }
  return hashOrigen(sesion || {});
}

/**
 * Lee el objetivo semanal del archivo. El Anexo C lo documenta como
 * `objetivoSemanal`; el exportador antiguo escribía `objetivo`. Se aceptan
 * ambas claves, con preferencia por `objetivo` si existe.
 *
 * @param {Record<string, unknown>} obj
 * @returns {number | null}
 */
function leerObjetivo(obj) {
  if (typeof obj.objetivo === "number") return obj.objetivo;
  if (typeof obj.objetivoSemanal === "number") return obj.objetivoSemanal;
  return null;
}

function extraerDatos(datos) {
  // Número suelto => solo objetivo.
  if (typeof datos === "number") {
    return { sesiones: [], objetivo: datos, formato: "numero" };
  }
  // Array crudo => solo sesiones.
  if (Array.isArray(datos)) {
    return { sesiones: datos, objetivo: null, formato: "array" };
  }
  if (datos && typeof datos === "object") {
    const obj = /** @type {Record<string, unknown>} */ (datos);
    // Formato versionado oficial.
    if (obj.formato === "diario-de-estudio/export") {
      if (obj.version !== 1) {
        throw errorUsuario(`Versión de exportación no compatible: ${String(obj.version)}.`);
      }
      const sesiones = Array.isArray(obj.sesiones) ? obj.sesiones : [];
      return { sesiones, objetivo: leerObjetivo(obj), formato: "export-v1" };
    }
    // Objeto genérico: admite { sesiones, objetivo | objetivoSemanal }.
    const sesiones = Array.isArray(obj.sesiones) ? obj.sesiones : [];
    return { sesiones, objetivo: leerObjetivo(obj), formato: "objeto" };
  }
  throw errorUsuario("El archivo de importación no tiene un formato reconocido.");
}

async function obtenerUsuario(cliente, email) {
  const normalizado = normalizarEmail(email);
  if (!normalizado) {
    throw errorUsuario("Falta el email de la cuenta destino (--email).");
  }
  const res = await cliente.query(
    "select id, email, email_verificado from public.usuarios where lower(email) = lower($1) limit 1",
    [normalizado],
  );
  if (res.rowCount === 0) {
    throw errorUsuario(`La cuenta "${normalizado}" no existe. Crea y verifica la cuenta antes de importar.`);
  }
  const usuario = res.rows[0];
  if (usuario.email_verificado !== true) {
    throw errorUsuario(`La cuenta "${normalizado}" no está verificada. Verifícala antes de importar.`);
  }
  return { id: usuario.id, email: usuario.email };
}

function resolverObjetivo({ objetivoActual, objetivoImportado, modoObjetivo }) {
  if (objetivoImportado === null || objetivoImportado === undefined) {
    return { accion: "ninguno", valor: null };
  }
  if (!esObjetivoValido(objetivoImportado)) {
    throw errorUsuario(
      `El objetivo del archivo no es válido (${String(objetivoImportado)}). Debe ser un entero entre 1 y 10080.`
    );
  }
  if (objetivoActual === null) {
    return { accion: "importado", valor: objetivoImportado };
  }
  if (!modoObjetivo) {
    throw errorUsuario(
      `La cuenta ya tiene un objetivo semanal (${objetivoActual} min). ` +
        "Indica qué hacer con --objetivo=conservar (mantener el actual) o --objetivo=importar (usar el del archivo). " +
        "No se ha escrito nada."
    );
  }
  if (modoObjetivo === "conservar") {
    return { accion: "conservado", valor: objetivoActual };
  }
  if (modoObjetivo === "importar") {
    return { accion: "importado", valor: objetivoImportado };
  }
  throw errorUsuario("El valor de --objetivo debe ser 'conservar' o 'importar'.");
}

/**
 * Inserta las sesiones de la migración preservando su `creadoEn` original.
 *
 * El trigger `preparar_sesion` (0001_esquema.sql) fuerza `creadoEn = now()` en
 * cada INSERT, porque el servidor manda sobre las fechas de las sesiones
 * nuevas. La migración es la excepción: queremos conservar cuándo se creó cada
 * sesión en la app antigua. Para ello desactivamos ese trigger solo mientras
 * duran las inserciones, dentro de una transacción, y lo volvemos a activar.
 * La base no queda nunca sin el trigger: si algo falla, el `rollback to
 * savepoint` anula también el `disable trigger`.
 *
 * @param {import('pg').Client} cliente
 * @param {string} usuarioId
 * @param {Array<{ id: string, origen_id: string, fecha: string, tema: string, minutos: number, creadoEn: string|null }>} filas
 * @returns {Promise<{ importadas: number, omitidas: number }>}
 */
async function insertarSesiones(cliente, usuarioId, filas) {
  let importadas = 0;
  let omitidas = 0;

  await cliente.query("savepoint importacion_sesiones");
  try {
    await cliente.query(
      "alter table public.sesiones_estudio disable trigger preparar_sesion",
    );
    for (const v of filas) {
      let res;
      if (v.creadoEn) {
        res = await cliente.query(
          `insert into public.sesiones_estudio (id, usuario_id, fecha, tema, minutos, origen_id, "creadoEn")
           values ($1, $2, $3, $4, $5, $6, $7)
           on conflict (usuario_id, origen_id) do nothing`,
          [v.id, usuarioId, v.fecha, v.tema, v.minutos, v.origen_id, v.creadoEn],
        );
      } else {
        res = await cliente.query(
          `insert into public.sesiones_estudio (id, usuario_id, fecha, tema, minutos, origen_id)
           values ($1, $2, $3, $4, $5, $6)
           on conflict (usuario_id, origen_id) do nothing`,
          [v.id, usuarioId, v.fecha, v.tema, v.minutos, v.origen_id],
        );
      }
      if (res.rowCount === 1) importadas += 1;
      else omitidas += 1;
    }
    await cliente.query(
      "alter table public.sesiones_estudio enable trigger preparar_sesion",
    );
    await cliente.query("release savepoint importacion_sesiones");
  } catch (err) {
    await cliente.query("rollback to savepoint importacion_sesiones");
    throw err;
  }

  return { importadas, omitidas };
}

/**
 * Importa sesiones/objetivo en una cuenta existente.
 * Función pura respecto a la conexión: NO abre ni cierra el cliente.
 *
 * Cuando `dryRun` es false y hay sesiones válidas, debe llamarse dentro de una
 * transacción (el CLI y los tests lo hacen): las inserciones usan un savepoint.
 *
 * @param {{ cliente: import('pg').Client, email: string, datos: unknown, objetivo?: 'conservar'|'importar'|null, dryRun?: boolean }} opciones
 */
export async function importar({ cliente, email, datos, objetivo: modoObjetivo = null, dryRun = false }) {
  if (!cliente) throw errorUsuario("Falta la conexión a la base de datos.");
  const usuario = await obtenerUsuario(cliente, email);
  const { sesiones, objetivo: objetivoImportado } = extraerDatos(datos);

  const objetivoActualRes = await cliente.query(
    "select minutos from public.objetivos where usuario_id = $1",
    [usuario.id],
  );
  const objetivoActual = objetivoActualRes.rowCount > 0 ? Number(objetivoActualRes.rows[0].minutos) : null;
  const decisionObjetivo = resolverObjetivo({ objetivoActual, objetivoImportado, modoObjetivo });

  let importadas = 0;
  let omitidas = 0;
  let invalidas = 0;

  // Recolectamos filas válidas para insertar (o solo contarlas en dry-run).
  const validas = [];
  for (const sesion of sesiones) {
    const candidata = {
      fecha: sesion?.fecha,
      tema: typeof sesion?.tema === "string" ? sesion.tema : sesion?.tema,
      minutos: sesion?.minutos,
    };
    const errores = validarSesionNueva(candidata);
    if (!sesionNuevaEsValida(errores)) {
      invalidas += 1;
      continue;
    }
    const tema = String(sesion.tema).trim();
    const creadoEnValido = normalizarInstante(sesion?.creadoEn);
    validas.push({
      id: randomUUID(),
      origen_id: origenIdDe(sesion),
      fecha: sesion.fecha,
      tema,
      minutos: sesion.minutos,
      creadoEn: creadoEnValido,
    });
  }

  if (!dryRun) {
    if (validas.length > 0) {
      const res = await insertarSesiones(cliente, usuario.id, validas);
      importadas = res.importadas;
      omitidas = res.omitidas;
    }

    if (decisionObjetivo.accion === "importado") {
      await cliente.query(
        `insert into public.objetivos (usuario_id, minutos)
         values ($1, $2)
         on conflict (usuario_id) do update set minutos = excluded.minutos`,
        [usuario.id, decisionObjetivo.valor],
      );
    }
  } else {
    // dry-run: calcular cuántas serían nuevas sin escribir.
    for (const v of validas) {
      const existe = await cliente.query(
        "select 1 from public.sesiones_estudio where usuario_id = $1 and origen_id = $2 limit 1",
        [usuario.id, v.origen_id],
      );
      if (existe.rowCount > 0) omitidas += 1;
      else importadas += 1;
    }
    // no escribir objetivo en dry-run
  }

  return {
    dryRun,
    email: usuario.email,
    total: sesiones.length,
    importadas,
    omitidas,
    invalidas,
    objetivo: decisionObjetivo.accion,
  };
}

function leerArgs(argv) {
  const args = { email: null, archivo: null, dryRun: false, objetivo: null };
  for (const a of argv) {
    if (a === "--dry-run") args.dryRun = true;
    else if (a.startsWith("--email=")) args.email = a.slice("--email=".length);
    else if (a.startsWith("--archivo=")) args.archivo = a.slice("--archivo=".length);
    else if (a.startsWith("--objetivo=")) args.objetivo = a.slice("--objetivo=".length);
    else if (a === "--help" || a === "-h") args.help = true;
  }
  // Soporta también "--email valor" / "--archivo valor"
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--email" && argv[i + 1]) args.email = argv[i + 1];
    if (argv[i] === "--archivo" && argv[i + 1]) args.archivo = argv[i + 1];
    if (argv[i] === "--objetivo" && argv[i + 1]) args.objetivo = argv[i + 1];
  }
  return args;
}

function mostrarUso() {
  console.log(`Uso:
  node scripts/importar.js --email <correo> --archivo <ruta.json> [--dry-run] [--objetivo=conservar|importar]

Opciones:
  --email      Correo de la cuenta destino (debe existir y estar verificada).
  --archivo    Ruta al JSON exportado desde la app antigua.
  --dry-run    No escribe nada: muestra qué se importaría.
  --objetivo   Si la cuenta ya tiene objetivo: conservar | importar.
  --help       Muestra esta ayuda.

Conexión: usa SUPABASE_DB_URL o, por defecto, la base local
(postgresql://postgres:postgres@127.0.0.1:54322/postgres).`);
}

async function main() {
  const args = leerArgs(process.argv.slice(2));
  if (args.help) {
    mostrarUso();
    return;
  }
  if (!args.email || !args.archivo) {
    mostrarUso();
    throw errorUsuario("Faltan argumentos obligatorios: --email y --archivo.");
  }

  const archivo = path.resolve(args.archivo);
  let contenido;
  try {
    contenido = await fs.readFile(archivo, "utf8");
  } catch {
    throw errorUsuario(`No se ha podido leer el archivo: ${archivo}`);
  }

  let datos;
  try {
    datos = JSON.parse(contenido);
  } catch {
    throw errorUsuario("El archivo no contiene JSON válido.");
  }

  const cadena = process.env.SUPABASE_DB_URL || CADENA_POR_DEFECTO;
  const cliente = new pg.Client({ connectionString: cadena });
  await cliente.connect();
  try {
    // Todo dentro de una transacción: si algo falla, no se escribe a medias y
    // el trigger que protege `creadoEn` vuelve a quedar activo.
    await cliente.query("begin");
    let res;
    try {
      res = await importar({
        cliente,
        email: args.email,
        datos,
        objetivo: args.objetivo,
        dryRun: args.dryRun,
      });
      await cliente.query("commit");
    } catch (err) {
      await cliente.query("rollback").catch(() => {});
      throw err;
    }

    console.log(res.dryRun ? "Simulación (dry-run), no se ha escrito nada:" : "Importación terminada:");
    console.log(`  Cuenta: ${res.email}`);
    console.log(`  Sesiones en el archivo: ${res.total}`);
    console.log(`  Importadas: ${res.importadas}`);
    console.log(`  Omitidas (ya existían): ${res.omitidas}`);
    console.log(`  Inválidas (no importadas): ${res.invalidas}`);
    console.log(`  Objetivo: ${res.objetivo}`);
    if (!res.dryRun) {
      console.log("Recuerda borrar el archivo de exportación del equipo cuando termines.");
    }
  } finally {
    await cliente.end();
  }
}

const esEntradaDirecta = (() => {
  if (!process.argv[1]) return false;
  try {
    return import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
  } catch {
    return false;
  }
})();

if (esEntradaDirecta) {
  main().catch((err) => {
    const msg = err && err.codigo === "IMPORTACION" ? err.message : "Error inesperado durante la importación.";
    console.error("Error: " + msg);
    process.exit(1);
  });
}
