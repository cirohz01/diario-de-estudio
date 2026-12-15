# Runbook — Migración manual desde la app antigua

Esta guía sirve para pasar tus sesiones y tu objetivo semanal de la app
antigua (la que guardaba los datos en el navegador) a tu cuenta en el Diario
de Estudio nuevo. Se hace **a mano y con calma**, en tu equipo, sin subir
nada a internet.

> **El archivo de exportación es un dato personal.** Contiene tus sesiones.
> No lo envíes por correo, no lo subas a un repositorio y bórralo en cuanto
> termines (paso 6).

---

## Antes de empezar (prerrequisitos)

1. **Tu cuenta nueva existe y está verificada.** Regístrate y confirma el
   correo desde el enlace que te llega. La importación **no crea cuentas**:
   si la cuenta no existe o no está verificada, el script se detiene.
2. **Tienes acceso al navegador donde usabas la app antigua**, en el mismo
   equipo, porque los datos viven en el `localStorage` de ese navegador.
3. **La base de datos de destino está disponible**:
   - En local: Supabase arrancado (`npx supabase start`).
   - En staging o producción: la cadena de conexión a esa base en la variable
     de entorno `SUPABASE_DB_URL` (ver la nota de conexión al final).
4. Node.js instalado (el proyecto ya lo usa). Ejecuta los comandos desde la
   carpeta del proyecto (`diario-de-estudio/`).

---

## Paso 1 — Exportar los datos de la app antigua

1. Abre la **app antigua** en el navegador donde la usabas.
2. Pulsa **F12** para abrir las herramientas de desarrollo y entra en la
   pestaña **Consola**.
3. Abre el archivo `scripts/exportar.js` del proyecto, **copia todo su
   contenido** y pégalo en la consola. Pulsa **Enter**.
4. Se descargará un archivo llamado **`diario-de-estudio-export.json`**, casi
   siempre en la carpeta **Descargas**.

Comprueba que el archivo existe. No lo abras ni lo compartas si no hace falta.
El script solo lee tu `localStorage` local: no envía nada a internet.

El archivo tiene dos claves: `sesiones` (la lista de sesiones) y
`objetivoSemanal` (tu objetivo semanal, o `null` si no tenías). El importador
acepta también la clave antigua `objetivo` por si guardaste una exportación
anterior.

---

## Paso 2 — Simulación con `--dry-run` (no escribe nada)

Primero comprueba qué haría la importación, sin tocar la base. Sustituye la
ruta por la de tu archivo (usa comillas si la ruta tiene espacios):

```bash
node scripts/importar.js --email ana@ejemplo.test --archivo "C:\ruta\diario-de-estudio-export.json" --dry-run
```

> Cambia `ana@ejemplo.test` por el correo **real** de tu cuenta nueva.

El informe muestra algo así:

```
Simulación (dry-run), no se ha escrito nada:
  Cuenta: ana@ejemplo.test
  Sesiones en el archivo: 120
  Importadas: 118
  Omitidas (ya existían): 0
  Inválidas (no importadas): 2
  Objetivo: importado
```

Qué significa cada línea:

- **Sesiones en el archivo:** cuántas entradas trae el JSON.
- **Importadas:** cuántas se van a insertar (o se insertarían).
- **Omitidas:** cuántas ya existían de una importación anterior; no se duplican.
- **Inválidas:** entradas que no cumplen las reglas (fecha irreal, tema vacío o
  minutos que no son un número mayor que 0). No se importan.
- **Objetivo:** qué pasará con el objetivo semanal (`importado`, `conservado`
  o `ninguno`).

Si el número de inválidas te extraña, revisa esas entradas en la app antigua;
no se puede adivinar qué querían decir.

---

## Paso 3 — Importación real

Cuando la simulación tenga buena pinta, ejecuta el mismo comando **sin**
`--dry-run`:

```bash
node scripts/importar.js --email ana@ejemplo.test --archivo "C:\ruta\diario-de-estudio-export.json"
```

### Si tu cuenta ya tiene objetivo semanal

Si la cuenta nueva ya tiene un objetivo y el archivo también trae uno, el
script **se detiene sin escribir nada** y te pide elegir. Añade una de estas
dos opciones:

- `--objetivo=conservar`: mantiene el objetivo que ya tenías en la cuenta.
- `--objetivo=importar`: usa el objetivo del archivo antiguo.

Ejemplo:

```bash
node scripts/importar.js --email ana@ejemplo.test --archivo "C:\ruta\diario-de-estudio-export.json" --objetivo=conservar
```

Al terminar, el informe empieza por «Importación terminada:» con los mismos
recuentos que en la simulación. Si algo falla, el mensaje es claro y no se
escribe nada a medias.

---

## Paso 4 — Comprobar en la app

Entra en el Diario de Estudio nuevo y revisa:

- **Número de sesiones:** debe coincidir con las importadas más las que ya
  tuvieras.
- **Racha actual y mejor racha:** deben parecerse a las de la app antigua.
- **Esta semana y este mes:** los minutos y los días deben cuadrar.
- **Objetivo:** el que hayas elegido conservar o importar.
- **Fechas futuras:** si tenías alguna sesión con fecha futura, aparece en la
  lista pero **no suma** en la racha, la semana ni el mes. Es lo esperado.

---

## Paso 5 — Reimportación segura

Si dudas si ya importaste, puedes volver a lanzar **el mismo comando**. Es
seguro: no duplica nada. El informe mostrará:

```
Importación terminada:
  ...
  Importadas: 0
  Omitidas (ya existían): 120
```

«Importadas: 0» y «omitidas = todas» confirman que ya estaba todo. La clave es
el `origen_id`: cada sesión conserva el identificador original (o un hash
estable si no lo tenía) y la base no deja repetirlo en la misma cuenta.

---

## Paso 6 — Borrar el archivo (obligatorio)

Cuando ya lo veas todo bien:

1. **Borra** `diario-de-estudio-export.json` de Descargas (y de la Papelera).
2. **No lo dejes** en el escritorio, en la nube ni en un repositorio.
3. **No lo commitees** ni lo compartas con nadie.
4. Si quieres, limpia el **historial del portapapeles** y cierra la pestaña de
   la consola donde pegaste el script.

Es un dato personal: si se pierde, siempre puedes volver a exportar desde la
app antigua mientras siga disponible.

---

## Nota de conexión

El script se conecta a la base de datos de destino así:

- **En local**, por defecto, usa
  `postgresql://postgres:postgres@127.0.0.1:54322/postgres` (la base que
  levanta `npx supabase start`).
- Para apuntar a **staging o producción**, define `SUPABASE_DB_URL` con la
  cadena de conexión de ese proyecto **solo en tu equipo**:

  ```bash
  # Windows (PowerShell)
  $env:SUPABASE_DB_URL = "postgresql://..."
  # Windows (cmd) o Bash
  set SUPABASE_DB_URL=postgresql://...
  ```

- Usa la **clave de servicio** (o la cadena de conexión de Postgres) **solo en
  tu equipo**. Nunca la pongas en una página web, en el navegador, en el
  repositorio ni en un chat.

Consejo: si tienes staging, prueba primero la importación allí con una cuenta
de prueba y borra esos datos después. En local, `npx supabase db reset`
devuelve la base de pruebas a su estado inicial.
