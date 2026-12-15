// Utilidades compartidas por los tests que hablan con Supabase local.

import pg from "pg";

export const ANA = "11111111-1111-4111-8111-111111111111";
export const BRUNO = "22222222-2222-4222-8222-222222222222";

export const API_URL =
  process.env.SUPABASE_API_URL ?? "http://127.0.0.1:54321";

// Clave pública de demostración que imprime la CLI de Supabase en local.
export const CLAVE_ANONIMA =
  process.env.SUPABASE_ANON_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";

const CADENA =
  process.env.SUPABASE_DB_URL ??
  "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

export async function conectar() {
  const cliente = new pg.Client({ connectionString: CADENA });
  await cliente.connect();
  return cliente;
}

// Ejecuta dentro de una transacción que siempre se deshace: los tests no dejan
// datos y no dependen del orden entre archivos.
export async function enTransaccion(cliente, fn) {
  await cliente.query("begin");
  try {
    return await fn();
  } finally {
    await cliente.query("rollback");
  }
}

// Ejecuta un caso aislado: un error no aborta el resto de la transacción.
export async function enSavepoint(cliente, fn) {
  await cliente.query("savepoint caso");
  try {
    return await fn();
  } finally {
    await cliente.query("rollback to savepoint caso");
  }
}

// Imita lo que hace PostgREST con un usuario autenticado: rol `authenticated`
// y las claims del JWT disponibles para auth.uid().
export async function comoUsuario(cliente, id) {
  await cliente.query("set local role authenticated");
  await cliente.query(
    `select set_config('request.jwt.claims', $1, true),
            set_config('request.jwt.claim.sub', $2, true)`,
    [JSON.stringify({ sub: id, role: "authenticated" }), id],
  );
}

export async function comoAnonimo(cliente) {
  await cliente.query("set local role anon");
}

export async function errorDe(promesa) {
  try {
    await promesa;
  } catch (error) {
    return error;
  }
  throw new Error("Se esperaba un error y la operación terminó bien");
}
