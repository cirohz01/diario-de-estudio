// Validación de los datos de autenticación, compartida por los endpoints.

export type Errores = Record<string, string>;

export const LARGO_MINIMO_PASSWORD = 8;
// El proveedor de cifrado solo usa los primeros 72 bytes de una contraseña.
export const BYTES_MAXIMOS_PASSWORD = 72;
export const MENSAJE_PASSWORD =
  "La contraseña debe tener entre 8 y 72 caracteres. Las tildes, la «ñ» y los emojis cuentan por más de uno.";
export const LARGO_MAXIMO_EMAIL = 254;

export function normalizarEmail(valor: unknown): string {
  return typeof valor === "string" ? valor.trim().toLowerCase() : "";
}

export function emailValido(email: string): boolean {
  if (email.length === 0 || email.length > LARGO_MAXIMO_EMAIL) return false;
  if (email.includes(" ")) return false;
  const partes = email.split("@");
  if (partes.length !== 2) return false;
  const [usuario, dominio] = partes;
  return usuario.length > 0 && dominio.includes(".") && !dominio.startsWith(".");
}

export function passwordValida(password: string): boolean {
  return (
    password.length >= LARGO_MINIMO_PASSWORD &&
    new TextEncoder().encode(password).length <= BYTES_MAXIMOS_PASSWORD
  );
}

export function validarAlta(datos: Record<string, unknown>): {
  ok: boolean;
  email: string;
  password: string;
  errores: Errores;
} {
  const email = normalizarEmail(datos.email);
  const password = typeof datos.password === "string" ? datos.password : "";
  const errores: Errores = {};

  if (!emailValido(email)) {
    errores.email = "Escribe un email válido.";
  }
  if (!passwordValida(password)) {
    errores.password = MENSAJE_PASSWORD;
  }
  if (datos.edad !== true) {
    errores.edad = "Debes confirmar que tienes al menos 14 años.";
  }
  if (datos.privacidad !== true) {
    errores.privacidad = "Debes aceptar la política de privacidad y los términos del servicio.";
  }

  return { ok: Object.keys(errores).length === 0, email, password, errores };
}

// Base ficticia para resolver el destino sin depender del dominio actual.
const ORIGEN_BASE_DESTINO = "http://ejemplo.invalid";

// Devuelve una ruta interna segura o "/". Rechaza caracteres de control,
// rutas que no empiezan por una sola barra y cualquier destino cuyo origen
// resuelto (según el parser WHATWG) no coincida con el de la base.
export function destinoInterno(valor: string | null | undefined): string {
  if (typeof valor !== "string" || valor.length === 0) return "/";
  // Caracteres de control C0 (U+0000–U+001F) y DEL (U+007F).
  if (/[\u0000-\u001f\u007f]/.test(valor)) return "/";
  if (
    !valor.startsWith("/") ||
    valor.startsWith("//") ||
    valor.startsWith("/\\")
  ) {
    return "/";
  }

  try {
    const base = new URL(ORIGEN_BASE_DESTINO);
    const resuelto = new URL(valor, base);
    if (resuelto.origin !== base.origin) return "/";
  } catch {
    return "/";
  }

  return valor;
}

// Traduce los errores de Supabase Auth a mensajes en español sin filtrar
// detalles técnicos ni revelar si una cuenta existe.
export function mensajeDeAuth(codigo: string | undefined): string {
  switch (codigo) {
    case "invalid_credentials":
      return "El email o la contraseña no son correctos.";
    case "email_not_confirmed":
      return "Todavía no has confirmado tu email.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Has hecho demasiadas solicitudes. Espera unos minutos.";
    case "weak_password":
      return MENSAJE_PASSWORD;
    case "same_password":
      return "La contraseña nueva debe ser distinta de la anterior.";
    default:
      return "No se ha podido completar la operación. Inténtalo de nuevo.";
  }
}
