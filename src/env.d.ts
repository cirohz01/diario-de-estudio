/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    usuario: { id: string; email: string } | null;
    /** Identificador único de la petición (RNF-12), para logs y `X-Request-Id`. */
    peticionId: string;
  }
}
