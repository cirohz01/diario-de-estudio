import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { CORREO_CONTACTO } from "../../src/lib/contacto.ts";

test("CORREO_CONTACTO es el correo real de privacidad del dominio", () => {
  assert.equal(CORREO_CONTACTO, "privacidad@estudiaza.win");
});

test("la lógica y la página de privacidad no conservan el correo provisional", async () => {
  const contacto = await readFile(
    new URL("../../src/lib/contacto.ts", import.meta.url),
    "utf8"
  );
  const privacidad = await readFile(
    new URL("../../src/pages/privacidad.astro", import.meta.url),
    "utf8"
  );
  assert.doesNotMatch(contacto, /diariodeestudio\.test/);
  assert.doesNotMatch(privacidad, /diariodeestudio\.test/);
  assert.match(privacidad, /CORREO_CONTACTO/);
});
