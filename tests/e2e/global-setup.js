// Se ejecuta una vez antes de la suite: deja limpios los límites de auth para
// que el recorrido completo no choque con ejecuciones anteriores.
import { limpiarLimites } from "./ayuda.js";

export default async function globalSetup() {
  await limpiarLimites();
}
