/**
 * Copia diaria de la base del Diario de Estudio (T8).
 *
 * Genera un único archivo `.sql` con el esquema y los datos (incluye `auth`
 * para poder restaurar las cuentas) y, si `age` está disponible, lo cifra
 * antes de guardarlo. El volcado es un dato personal: nunca se imprime su
 * contenido y no debe guardarse dentro del repositorio.
 *
 * Uso:
 *   node scripts/copia.js
 *   node scripts/copia.js --salida "C:\copias"
 *   node scripts/copia.js --sin-cifrar
 *   node scripts/copia.js --base "postgresql://..."
 *
 * Variables:
 *   SUPABASE_DB_URL  Cadena de conexión (por defecto, la base local).
 *   AGE_RECIPIENT    Clave pública de `age` para cifrar (nunca la privada).
 *
 * El binario `age` no es una dependencia npm: si no está instalado, el script
 * genera el `.sql` y avisa de que la copia queda sin cifrar.
 */

import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const RAIZ_REPO = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CADENA_POR_DEFECTO = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

function errorCopia(mensaje) {
  const err = new Error(mensaje);
  err.codigo = "COPIA";
  return err;
}

/**
 * Nombre del archivo de copia a partir de la fecha LOCAL del equipo.
 *
 * No usa `toISOString()`: esa función convierte a UTC y, cerca de medianoche,
 * puede devolver el día anterior o el siguiente.
 *
 * @param {Date} fecha
 * @returns {string} `AAAA-MM-DD.sql`
 */
export function nombreArchivo(fecha = new Date()) {
  if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) {
    throw new TypeError("nombreArchivo necesita una fecha válida.");
  }
  const anio = String(fecha.getFullYear()).padStart(4, "0");
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${anio}-${mes}-${dia}.sql`;
}

/**
 * Lee los argumentos del CLI.
 *
 * @param {string[]} argv argumentos sin `node` ni la ruta del script
 * @returns {{ salida: string|null, sinCifrar: boolean, base: string|null, ayuda: boolean }}
 */
export function validarArgs(argv = []) {
  const args = { salida: null, sinCifrar: false, base: null, ayuda: false };

  const valorTras = (i, nombre) => {
    const siguiente = argv[i + 1];
    if (siguiente === undefined || siguiente.startsWith("--")) {
      throw errorCopia(`Falta el valor de ${nombre}.`);
    }
    return siguiente;
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--sin-cifrar") {
      args.sinCifrar = true;
    } else if (arg === "--help" || arg === "-h") {
      args.ayuda = true;
    } else if (arg === "--salida") {
      args.salida = valorTras(i, "--salida");
      i += 1;
    } else if (arg.startsWith("--salida=")) {
      args.salida = arg.slice("--salida=".length);
      if (!args.salida) throw errorCopia("--salida necesita una ruta.");
    } else if (arg === "--base") {
      args.base = valorTras(i, "--base");
      i += 1;
    } else if (arg.startsWith("--base=")) {
      args.base = arg.slice("--base=".length);
      if (!args.base) throw errorCopia("--base necesita una cadena de conexión.");
    } else {
      throw errorCopia(`Argumento desconocido: ${arg}`);
    }
  }

  return args;
}

/**
 * Decide si el volcado debe cifrarse.
 *
 * @param {{ hayAge: boolean, recipient: string|null|undefined, sinCifrar?: boolean }} opciones
 * @returns {{ cifrar: boolean, motivo: "cifrar"|"sin-cifrar"|"sin-age"|"sin-clave" }}
 */
export function decidirCifrado({ hayAge, recipient, sinCifrar = false }) {
  if (sinCifrar) return { cifrar: false, motivo: "sin-cifrar" };
  if (!hayAge) return { cifrar: false, motivo: "sin-age" };
  if (typeof recipient !== "string" || recipient.trim() === "") {
    return { cifrar: false, motivo: "sin-clave" };
  }
  return { cifrar: true, motivo: "cifrar" };
}

/**
 * ¿La ruta está dentro de la raíz indicada (o es la propia raíz)?
 *
 * Sirve para impedir que un volcado con datos personales acabe dentro del
 * repositorio, donde podría commitearse por error.
 *
 * @param {string} ruta
 * @param {string} raiz
 * @returns {boolean}
 */
export function esRutaDentroDe(ruta, raiz) {
  if (typeof ruta !== "string" || typeof raiz !== "string" || !ruta || !raiz) {
    return false;
  }
  // En Windows las rutas no distinguen mayúsculas de minúsculas.
  const normalizar = (valor) =>
    process.platform === "win32" ? path.resolve(valor).toLowerCase() : path.resolve(valor);
  const destino = normalizar(ruta);
  const base = normalizar(raiz);
  const relativa = path.relative(base, destino);
  return relativa === "" || (!relativa.startsWith("..") && !path.isAbsolute(relativa));
}

/**
 * Resuelve el directorio de salida y rechaza rutas dentro del repositorio.
 *
 * @param {{ salida?: string|null, raizRepo?: string, tempDir?: string }} opciones
 * @returns {string}
 */
export function resolverSalida({ salida = null, raizRepo = RAIZ_REPO, tempDir = os.tmpdir() } = {}) {
  const directorio = salida
    ? path.resolve(salida)
    : path.join(path.resolve(tempDir), "diario-copias");
  if (esRutaDentroDe(directorio, raizRepo)) {
    throw errorCopia(
      "La copia no puede guardarse dentro del repositorio: contiene datos personales. " +
        "Usa un directorio fuera del proyecto (por ejemplo, la carpeta temporal del sistema).",
    );
  }
  return directorio;
}

/**
 * Comprueba que el volcado parece completo y con datos.
 *
 * @param {string} contenido
 * @returns {boolean}
 */
export function volcadoValido(contenido) {
  if (typeof contenido !== "string" || contenido.trim() === "") return false;
  return /\bCREATE TABLE\b/i.test(contenido) && /\bCOPY\b/i.test(contenido);
}

function mostrarUso() {
  console.log(`Uso:
  node scripts/copia.js [--salida <directorio>] [--sin-cifrar] [--base <url>]

Opciones:
  --salida      Directorio donde guardar la copia. Por defecto, la carpeta
                temporal del sistema (nunca dentro del repositorio).
  --sin-cifrar  Genera el .sql sin cifrar aunque age esté disponible.
  --base        Cadena de conexión de Postgres. También vale SUPABASE_DB_URL.
  --help        Muestra esta ayuda.

Cifrado:
  Usa el binario age y la clave pública de la variable AGE_RECIPIENT.
  Si age o AGE_RECIPIENT no están disponibles, genera el .sql y avisa.`);
}

function existeComando(comando) {
  const res = spawnSync(comando, ["--version"], { stdio: "ignore", windowsHide: true });
  return res.error === undefined && res.status === 0;
}

/**
 * Elige cómo volcar: la CLI de Supabase del proyecto (preferida) o pg_dump.
 * @param {string} base
 */
function planDeVolcado(base) {
  const cliLocal = path.join(RAIZ_REPO, "node_modules", "supabase", "dist", "supabase.js");
  if (existsSync(cliLocal)) {
    return {
      tipo: "supabase-cli",
      esquema: [process.execPath, [cliLocal, "db", "dump", "--db-url", base]],
      datos: [
        process.execPath,
        [
          cliLocal,
          "db",
          "dump",
          "--db-url",
          base,
          "--data-only",
          "--use-copy",
          "--schema",
          "auth,public",
        ],
      ],
    };
  }
  if (existeComando("pg_dump")) {
    return {
      tipo: "pg_dump",
      esquema: ["pg_dump", ["--dbname", base, "--schema=public", "--no-owner", "--no-privileges"]],
      datos: [
        "pg_dump",
        [
          "--dbname",
          base,
          "--data-only",
          "--schema=public",
          "--schema=auth",
          "--no-owner",
          "--no-privileges",
        ],
      ],
    };
  }
  throw errorCopia(
    "No se ha encontrado la CLI de Supabase ni pg_dump. " +
      "Ejecuta `npm install` en el proyecto o instala el cliente de PostgreSQL.",
  );
}

function ejecutar(comando, argumentos, { salida = "inherit" } = {}) {
  const res = spawnSync(comando, argumentos, {
    stdio: [salida === "inherit" ? "inherit" : "ignore", salida, "inherit"],
    windowsHide: true,
  });
  if (res.error) {
    throw errorCopia(`No se ha podido ejecutar ${comando}: ${res.error.message}`);
  }
  if (res.status !== 0) {
    throw errorCopia(`${comando} terminó con código ${res.status}.`);
  }
  return res;
}

function tamanoEnKb(bytes) {
  return Math.max(1, Math.round(bytes / 1024));
}

async function generarCopia(args) {
  const base = args.base || process.env.SUPABASE_DB_URL || CADENA_POR_DEFECTO;
  const directorio = resolverSalida({ salida: args.salida });
  await fs.mkdir(directorio, { recursive: true });

  const nombre = nombreArchivo(new Date());
  const destino = path.join(directorio, nombre);
  const esquemaTemporal = path.join(directorio, `.${nombre}.esquema.tmp`);
  const datosTemporal = path.join(directorio, `.${nombre}.datos.tmp`);
  const plan = planDeVolcado(base);

  const conexionConfigurada = Boolean(args.base || process.env.SUPABASE_DB_URL);
  console.log(`Generando copia con ${plan.tipo}...`);
  console.log(
    "Conexión: " + (conexionConfigurada ? "definida en la configuración" : "base local por defecto"),
  );

  let volcadoCompleto = false;
  try {
    ejecutar(plan.esquema[0], [...plan.esquema[1], "-f", esquemaTemporal]);
    ejecutar(plan.datos[0], [...plan.datos[1], "-f", datosTemporal]);

    await fs.writeFile(destino, await fs.readFile(esquemaTemporal));
    await fs.appendFile(destino, await fs.readFile(datosTemporal));

    const contenido = await fs.readFile(destino, "utf8");
    if (!volcadoValido(contenido)) {
      throw errorCopia(
        "El volcado no parece completo (falta CREATE TABLE o COPY). " +
          "No se ha cifrado ni se ha subido nada.",
      );
    }
    volcadoCompleto = true;
  } finally {
    await fs.rm(esquemaTemporal, { force: true });
    await fs.rm(datosTemporal, { force: true });
    if (!volcadoCompleto) await fs.rm(destino, { force: true });
  }

  const hayAge = existeComando("age");
  const decision = decidirCifrado({
    hayAge,
    recipient: process.env.AGE_RECIPIENT,
    sinCifrar: args.sinCifrar,
  });

  let archivoFinal = destino;
  if (decision.cifrar) {
    archivoFinal = destino + ".age";
    await fs.rm(archivoFinal, { force: true });
    try {
      ejecutar("age", [
        "-r",
        String(process.env.AGE_RECIPIENT).trim(),
        "-o",
        archivoFinal,
        destino,
      ]);
      const stats = await fs.stat(archivoFinal);
      if (stats.size === 0) throw errorCopia("age ha generado un archivo vacío.");
    } catch (err) {
      // Si age falla, no se conserva ni el .sql ni un .age a medias.
      await fs.rm(archivoFinal, { force: true });
      throw err;
    } finally {
      // El .sql contiene datos personales: no debe quedarse en el disco aunque
      // el cifrado falle. Si algo va mal, mejor no conservar nada que dejarlo
      // en claro.
      await fs.rm(destino, { force: true });
    }
  }

  const stats = await fs.stat(archivoFinal);
  console.log("Copia terminada:");
  console.log(`  Archivo: ${archivoFinal}`);
  console.log(`  Tamaño: ${tamanoEnKb(stats.size)} KB`);
  console.log(`  Cifrado: ${decision.cifrar ? "sí, con age" : "no"}`);

  if (!decision.cifrar) {
    const motivo = {
      "sin-cifrar": "se ha pedido --sin-cifrar",
      "sin-age": "no se ha encontrado el binario age en PATH",
      "sin-clave": "falta la variable AGE_RECIPIENT con la clave pública",
    }[decision.motivo];
    console.log(`\nAVISO: la copia no está cifrada porque ${motivo}.`);
    if (decision.motivo === "sin-age") {
      console.log("  Instala age en el equipo o cifra el .sql antes de moverlo.");
    }
    if (decision.motivo === "sin-clave") {
      console.log("  Define AGE_RECIPIENT con tu clave pública y vuelve a ejecutar.");
    }
    console.log("  Guarda este archivo fuera del repositorio y no lo compartas.");
  } else {
    console.log("  Sube el .age a R2 con el workflow o guárdalo fuera del repositorio.");
  }
}

async function main() {
  const args = validarArgs(process.argv.slice(2));
  if (args.ayuda) {
    mostrarUso();
    return;
  }
  await generarCopia(args);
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
    const mensaje =
      err && err.codigo === "COPIA" ? err.message : "Error inesperado durante la copia.";
    console.error("Error: " + mensaje);
    process.exit(1);
  });
}
