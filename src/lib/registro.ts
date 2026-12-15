// Registro (logs) estructurado mínimo para RNF-12: una línea JSON por petición.
// Nunca se registran cuerpos, query strings, cookies, emails ni el contenido de
// las sesiones. Solo el identificador de petición, el método, la ruta sin
// parámetros, el estado HTTP y la duración.

export type LineaPeticion = {
  id: string;
  metodo: string;
  ruta: string;
  estado: number;
  ms: number;
};

export function registrarPeticion(linea: LineaPeticion): void {
  console.log(JSON.stringify({ nivel: "info", ...linea }));
}

export function registrarErrorPeticion(linea: LineaPeticion): void {
  // Sin traza ni mensaje del error: podrían contener datos del usuario.
  console.error(JSON.stringify({ nivel: "error", ...linea }));
}
