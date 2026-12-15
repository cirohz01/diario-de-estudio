// Red de seguridad: si un test falla antes de su propio `afterAll`, se borran
// igualmente las sesiones con tema "E2E ", las cuentas `e2e-...@ejemplo.test`
// y los contadores técnicos de `public.limites` que dejan los tests.
import { conectar } from "../ayuda/base-datos.js";

export default async function globalTeardown() {
  const cliente = await conectar();
  try {
    await cliente.query(
      "delete from public.sesiones_estudio where tema like 'E2E %'",
    );
    await cliente.query(
      "delete from public.recuperaciones where email like 'e2e-%@ejemplo.test'",
    );
    await cliente.query(
      "delete from auth.users where email like 'e2e-%@ejemplo.test'",
    );
    await cliente.query(
      `delete from public.limites
        where clave like 'login%'
           or clave like 'recuperar%'
           or clave like 'recuperacion%'
           or clave like 'alta%'
           or clave like 'reenvio%'
           or clave like 'escritura%'`,
    );
  } finally {
    await cliente.end();
  }
}
