# Runbook — Copias de seguridad

Cómo se copia la base del Diario de Estudio, dónde se guarda, cómo se
comprueba y qué hacer si falla. Cubre RNF-6 (RPO y RTO ≤ 24 h).

> **El volcado es un dato personal.** Va cifrado, nunca se guarda dentro del
> repositorio y no se comparte por correo ni por chat.

---

## Qué se copia, cuándo y dónde

| Concepto | Valor |
|---|---|
| Frecuencia | Todos los días a las **03:00 UTC** y a mano con `workflow_dispatch`. |
| Contenido | Esquema de `public` + datos de `public` y `auth` (para restaurar cuentas). |
| Formato | Un único `AAAA-MM-DD.sql`, cifrado con `age` → `AAAA-MM-DD.sql.age`. |
| Clave en R2 | `prod/AAAA-MM-DD.sql.age` (fecha UTC). Las copias antiguas de staging en la raíz del bucket (p. ej. `2026-12-22.sql.age`) son históricas y quedan hasta que las borre el ciclo de vida. |
| Destino | Bucket **privado** de Cloudflare R2. |
| Retención | **90 días** (ciclo de vida configurado en R2), con **Bucket Lock de 89 días** (bloqueo 1 día menor para que el borrado de los 90 días pueda ocurrir). |
| Alerta | Monitor **Heartbeat** de UptimeRobot: avisa por correo si pasan **26 h sin ping**. |
| RPO / RTO | 24 h / 24 h. |

El workflow es `.github/workflows/backup.yml` y está activo: la copia diaria
se sube a R2. Si se repite el mismo día no se sobrescribe la copia existente y
el workflow termina en verde (ver «Idempotencia diaria y Bucket Lock»).

### Secretos de GitHub Actions

Ninguno está en el repositorio. Se crean en *Settings → Secrets and variables
→ Actions*:

| Secreto | Para qué |
|---|---|
| `SUPABASE_DB_URL` | Cadena de conexión de producción (solo servidor). |
| `AGE_RECIPIENT` | Clave **pública** de `age`. La privada nunca se sube. |
| `R2_ENDPOINT` | `https://<cuenta-r2>.r2.cloudflarestorage.com` (bucket EU: `https://<cuenta-r2>.eu.r2.cloudflarestorage.com`) |
| `R2_ACCESS_KEY_ID` | Credencial de R2 con permiso de escritura. |
| `R2_SECRET_ACCESS_KEY` | Secreto de esa credencial. |
| `R2_BUCKET` | Nombre del bucket privado. |
| `UPTIMEROBOT_HEARTBEAT_URL` | URL de ping del monitor Heartbeat de UptimeRobot. |

Formato exacto de R2: `R2_ENDPOINT` es
`https://<32-hex-de-la-cuenta>.r2.cloudflarestorage.com` (32 caracteres
hexadecimales, en minúsculas o mayúsculas, **sin barra final, ni ruta, ni
comillas**; se copia de Cloudflare → R2 → bucket → Settings → S3 API). Los
buckets con **jurisdicción** llevan un segmento extra: los de **EU** usan
`https://<32-hex-de-la-cuenta>.eu.r2.cloudflarestorage.com` y los de FedRAMP
`.fedramp.r2.cloudflarestorage.com` (no se admiten otros segmentos). Copia el
endpoint exacto que muestre *Settings → S3 API* del bucket: si no coincide con
su jurisdicción, la subida falla. `R2_BUCKET` es
solo el nombre del bucket (minúsculas, números, punto y guion; 3 a 63
caracteres; sin `s3://` ni `/`). `R2_ACCESS_KEY_ID` y `R2_SECRET_ACCESS_KEY`
son el token de API de R2 en **hexadecimal puro** (32 y 64 caracteres hex
respectivamente), copiado del panel de R2 **sin espacios ni saltos de línea**.
El workflow valida todo esto (sin mostrar los valores, solo longitudes) en el
paso «Comprobar la configuración de R2 (sin mostrar secretos)» antes de «Subir
a R2».

El bucket privado `diario-de-estudio-copias` (jurisdicción EU) con lifecycle de
90 días y Bucket Lock de 89 días ya está creado en el panel de R2, y el monitor
Heartbeat de UptimeRobot también (creado por el usuario; la fecha no consta). Las
copias de producción se guardan en `prod/AAAA-MM-DD.sql.age`. Procedimiento de
creación, por si hay que repetirlo, abajo.

### Crear el monitor Heartbeat (dead-man's switch)

En UptimeRobot (plan gratuito), **Monitor → Add New Monitor**:

- **Monitor Type:** `Heartbeat`.
- **Interval:** 1 día (alerta pasadas **26 h** sin ping).
- **URL de ping:** la que da UptimeRobot para el monitor; se guarda como
  secret `UPTIMEROBOT_HEARTBEAT_URL` en GitHub (Settings → Secrets and
  variables → Actions).
- **Contacto de alertas:** tu correo, con las notificaciones activadas
  (prueba el envío desde el propio panel con *Send Test Notification*).

El monitor HTTP de UptimeRobot cada 5 minutos apuntando a `/api/salud` es
**otra cosa distinta** y se configura aparte (ver `pausa.md` y `despliegue.md`);
el de producción apunta a `https://estudiaza.win/api/salud` (creado por el
usuario; la fecha no consta; notificación probada el 2026-12-26).

### Cómo funciona el workflow

1. Comprueba el formato de `SUPABASE_DB_URL` con Node (`new URL`) y muestra
   solo protocolo, usuario, host, puerto, base de datos y si hay contraseña y
   su longitud (nunca el valor). Falla si la URL no se puede parsear, si el
   protocolo no es `postgresql:`/`postgres:`, si el host no es de Supabase o
   si el usuario del pooler no es `postgres.<ref>`.
2. Instala el cliente de PostgreSQL (`postgresql-client`) con `apt`.
3. Instala **age 1.4.0** desde el release oficial de GitHub
   (`age-v1.4.0-linux-amd64.tar.gz`), verifica su `sha256`
   (`63d2f666efd5456eff86c956449ecb322f2b6eb6c5a5af4714ebb318650867cd`),
   lo extrae en `$RUNNER_TEMP/age` y añade ese directorio al `PATH`
   (lleva `age`, `age-keygen` y los plugins, incluido `age-plugin-pq`). El
   paso «Comprobar age» imprime `age --version` para ver que es 1.4.0. **No**
   se usa el paquete `age` de `apt`: en Ubuntu puede ser una versión antigua
   que no entiende las claves post-cuánticas `age1pq…` de age 1.4 (las
   interpreta como un plugin `pq` que no encuentra).
4. Instala la CLI de Supabase con la acción oficial
   `supabase/setup-cli@v3` y versión `^3.6` (CLI 3.x: `db dump --db-url`
   funciona; en v4 ese flag cambia) y comprueba `supabase --version`.
5. Prueba la conexión con `psql "$SUPABASE_DB_URL" -X -v ON_ERROR_STOP=1 -tAc "SELECT 1;"`
   (si la autenticación falla, el job para aquí con el error claro).
6. Vuelca el esquema y los datos con `supabase db dump` (dos archivos) y los
   junta en `copia.sql`.
7. Comprueba que el archivo no está vacío y que contiene `CREATE TABLE` y
   `COPY`.
8. Cifra con `age -r "$AGE_RECIPIENT"` → `copia.sql.age` (se sube como
   `prod/AAAA-MM-DD.sql.age`).
9. Comprueba la configuración de R2 sin mostrar secretos: `R2_ENDPOINT` debe
   ser `https://<32-hex>.r2.cloudflarestorage.com` o, con jurisdicción,
   `https://<32-hex>.eu.r2.cloudflarestorage.com` (`.fedramp.` para FedRAMP),
   con protocolo `https:`, sin
   espacios, comillas, plantillas (`<…>`), barra final, ruta, query ni hash;
   `R2_BUCKET` no puede estar vacío ni llevar espacios, `s3://` o `/`, solo
   admite `[a-z0-9.-]` y debe medir entre 3 y 63 caracteres; las credenciales
   no pueden estar vacías, no pueden llevar espacios, saltos de línea ni
   caracteres de control y deben ser hexadecimales puras (32 o 64 caracteres).
   Muestra solo el host y longitudes.
10. Comprueba si la copia de hoy de producción ya existe en R2 con
    `aws s3api head-object` sobre `prod/AAAA-MM-DD.sql.age` (fecha UTC del
    día). Guarda en las salidas del paso `fecha` y `existe` (`true`/`false`):
    si existe, registra «La copia de hoy de producción ya existe en R2
    (prod/AAAA-MM-DD.sql.age, protegida por Bucket Lock); no se sobrescribe.»;
    si no, «No hay copia de hoy de producción en R2 (prod/AAAA-MM-DD.sql.age);
    se subirá.».
11. Sube el `.age` a R2 con `aws s3 cp` **solo si no existía** la copia de hoy
    (`if: steps.copia_hoy.outputs.existe != 'true'`), a la clave
    `prod/AAAA-MM-DD.sql.age` con la misma fecha comprobada en el paso
    anterior.
12. Borra los temporales con `if: always()`, incluso si algo falla.
13. Si todo ha ido bien (también cuando la copia de hoy ya existía y no se
    subió nada), hace ping a la URL del monitor Heartbeat de UptimeRobot al
    final del job (`if: success()`). Si algo falla, no hay ping y el aviso de
    fallo (`if: failure()`) lo indica.

Si el workflow no corre o falla, a las 26 h sin ping UptimeRobot manda un
correo (el aviso de fallo lo da igualmente el Heartbeat al faltar el ping).

### Idempotencia diaria y Bucket Lock

El bucket de R2 es privado y tiene **jurisdicción EU**. Su configuración real
en Cloudflare (R2 → bucket → Settings) es:

- **Object Lifecycle Rules:** regla `eliminar-copias-90-dias` → *Delete
  objects*, habilitada, a los **90 días**.
- **Bucket Lock Rules:** regla `eliminar-copias-90-dias` → *All objects*,
  *Lock Duration* de **89 días**, habilitada. El bloqueo dura un día menos que
  el ciclo de vida para que el borrado de los 90 días pueda ejecutarse: un
  objeto bloqueado no se puede borrar ni sobrescribir mientras dura el
  bloqueo.
- **Default Multipart Abort Rule:** habilitada.

La copia diaria de **producción** se llama `prod/AAAA-MM-DD.sql.age` (fecha
UTC del día del cron). Las copias de **staging** anteriores al cambio de clave
están en la raíz del bucket (p. ej. `2026-12-22.sql.age`): son históricas, el
workflow no las toca y se borrarán solas con el ciclo de vida de 90 días
cuando expire su Bucket Lock (no intentes borrarlas antes). Una vez subida,
Bucket Lock impide reemplazarla el mismo día. Por eso el workflow es
idempotente por día y por clave:

- Si la copia de hoy (`prod/AAAA-MM-DD.sql.age`) ya existe, no se sube nada, se
  borran los temporales y se envía el ping al Heartbeat: relanzar el workflow
  el mismo día es seguro y termina en verde.
- Si no existe, se sube con la fecha comprobada en la misma clave `prod/…`.
- Si dos ejecuciones coinciden y ambas ven que la copia no existe, la segunda
  subida falla con `ObjectLockedByBucketPolicy`: es una carrera rara, el job
  queda en rojo con ese mensaje y UptimeRobot no recibe ping en esa ejecución.
  Relanzar es seguro (la copia del día ya existe y el relanzamiento termina en
  verde).

No se deben borrar copias antes de los 90 días: Bucket Lock lo impide y el
ciclo de vida se encarga automáticamente cuando el bloqueo ya ha expirado.

### Probar el aviso del Heartbeat

> **Estado (2026-12-26): prueba de notificación hecha y registrada.** El
> usuario probó *Send Test Notification* en el monitor Heartbeat y en el
> monitor HTTP de producción, y recibió el correo en ambos. Cualquier prueba
> posterior se anota aquí con fecha y resultado, sin datos personales.

> **Prueba de ausencia de ping (2026-12-27, confirmada por el usuario):** la
> fecha del último ping del Heartbeat coincidía con la copia diaria; al bajar el
> intervalo llegó el correo de caída; después, una ejecución manual del workflow
> terminó en verde. La cuenta de UptimeRobot está en el plan **Solo** (10
> monitores), con renovación el **2027-01-21**, no en el plan gratuito.

1. Comprueba que el correo de contacto tiene las notificaciones activas en
   UptimeRobot (*Send Test Notification*).
2. Fuerza un ciclo de alerta: en el monitor Heartbeat, baja temporalmente el
   **Interval** a unos minutos (o pausa el monitor) y espera sin ping a que
   pase el plazo; debe llegar el correo «monitor down». Después vuelve a
   poner el intervalo en 1 día y lanza `workflow_dispatch` para reanudar los
   pings.
3. Alternativa sin tocar el intervalo: deja de ejecutar el workflow durante
   26 h (no lo hagas en producción si no es imprescindible) y comprueba que
   llega el correo.

---

## Segunda copia de la clave privada

Sin la clave privada ninguna copia se puede restaurar. Además del archivo del
equipo, se guarda una segunda copia en un gestor de contraseñas, nunca en el
repositorio ni en un chat.

> **2026-12-27 (confirmado por el usuario):** clave guardada en el gestor de
> contraseñas; con esa copia se descifró la copia más reciente de R2 sin dejar
> datos en claro, y se borró el `.age` descargado. Esto comprueba la clave, no
> sustituye al ensayo de restauración.

---

## Comprobar una copia a mano

Necesitas las credenciales de R2, la **clave privada** de `age` guardada
fuera del repositorio y **age ≥ 1.4** para descifrar (ver abajo). No subas la
clave a GitHub ni a la nube.

> **Versión de age:** en age 1.4 las claves que genera `age-keygen` son
> post-cuánticas por defecto (`age1pq…`). El workflow instala **age 1.4.0**
> oficial (tarball fijado con `sha256`); el paquete `age` de `apt` puede ser
> anterior y fallar con `failed to wrap key for recipient #0: pq plugin:
> couldn't start plugin: exec: "age-plugin-pq": executable file not found in
> $PATH`. Para descifrar en tu equipo usa también **age 1.4.0** (o superior)
> del release oficial de GitHub, no el de `apt`.

### 1. ¿Existe la copia de hoy?

```bash
# Bucket con jurisdicción EU: el endpoint lleva .eu.
aws s3 ls "s3://<bucket>/prod/" \
  --endpoint-url "https://<cuenta-r2>.eu.r2.cloudflarestorage.com"
```

Debe aparecer `prod/AAAA-MM-DD.sql.age` con la fecha de hoy (UTC) y un tamaño
razonable (no 0 bytes). El nombre usa la fecha UTC porque el cron corre a las
03:00 UTC. Los objetos sueltos en la raíz del bucket (`AAAA-MM-DD.sql.age`) son
copias antiguas de staging: no son la copia de producción.

### 2. Descifrarla y comprobarla

```bash
# Descarga la copia del día (cambia la fecha si hace falta)
# Bucket con jurisdicción EU: --endpoint-url "https://<cuenta-r2>.eu.r2.cloudflarestorage.com"
aws s3 cp "s3://<bucket>/prod/AAAA-MM-DD.sql.age" "./copia.sql.age" \
  --endpoint-url "https://<cuenta-r2>.eu.r2.cloudflarestorage.com"

# Descifra con la clave privada (ruta solo de tu equipo)
age -d -i "C:\ruta\clave-privada-age.txt" -o "copia.sql" "copia.sql.age"

# Debe contener esquema y datos; no imprimas el contenido en público
test -s copia.sql
grep -c 'CREATE TABLE' copia.sql
grep -c 'COPY' copia.sql
```

Si `age -d` falla, la copia está corrupta o la clave no es la correcta:
**no la borres todavía** y avisa. Si el archivo no existe, revisa la sección
siguiente.

### 3. Borra el `.sql` descargado

Cuando termines de comprobar, borra `copia.sql` y `copia.sql.age` del equipo.
Si has restaurado en staging, sigue `docs/runbooks/restauracion.md`.

---

## Si algo falla

1. **Mira la pestaña Actions** del repositorio: el paso que falló dice si fue
   la conexión, el volcado, `age` o la subida a R2.
   Si la subida falla con `aws: [ERROR]: Invalid endpoint`, mira el paso
   «Comprobar la configuración de R2 (sin mostrar secretos)»: `R2_ENDPOINT`
   suele llevar una plantilla (`<cuenta>`), comillas, espacios, una barra final
   o la ruta del bucket. Debe ser exactamente
   `https://<32-hex-de-la-cuenta>.r2.cloudflarestorage.com` (o
   `https://<32-hex-de-la-cuenta>.eu.r2.cloudflarestorage.com` si el bucket
   tiene jurisdicción EU); `R2_BUCKET` es
   solo el nombre del bucket.
   Si la subida falla con **`An error occurred (AccessDenied) when calling the
   PutObject operation: Access Denied`** en «Subir a R2», el endpoint, el
   bucket y el token no coinciden:
   - **Endpoint:** que sea el del bucket (Cloudflare → R2 → bucket → *Settings
     → S3 API*). Si el bucket tiene **jurisdicción EU**, el endpoint lleva
     `.eu.` (`https://<32-hex-de-la-cuenta>.eu.r2.cloudflarestorage.com`); sin
     `.eu.` apunta a la jurisdicción por defecto y R2 responde `AccessDenied`
     en `PutObject`. Un bucket FedRAMP usa `.fedramp.`. Corrige `R2_ENDPOINT`
     y relanza *Run workflow*.
   - **Bucket:** que `R2_BUCKET` sea el nombre exacto del bucket (sin espacios,
     sin `s3://`, sin `/`, respetando mayúsculas/minúsculas tal como lo
     muestra R2).
   - **Token:** que el token de API (`R2_ACCESS_KEY_ID` /
     `R2_SECRET_ACCESS_KEY`) tenga permiso **Object Read & Write** y esté
     **aplicado a ese bucket** (en Cloudflare: *R2 → Manage API Tokens* →
     token → *Applied to*). Un token aplicado a otro bucket o con solo lectura
     da `AccessDenied`. Si hay que recrearlo, borra el antiguo y actualiza
     ambos secretos.
   Si la subida falla con **`An error occurred (ObjectLockedByBucketPolicy)
   when calling the PutObject operation: The object is locked by the bucket
   policy`** en «Subir a R2», la clave de hoy (`prod/AAAA-MM-DD.sql.age`) ya
   existe
   en el bucket y Bucket Lock la protege: no se puede sobrescribir. Suele ser
   una carrera con otra ejecución del mismo día (o una copia del día ya
   subida). **No intentes borrar ni reemplazar la copia** (Bucket Lock lo
   impide y no se deben borrar copias antes de 90 días); relanza el workflow
   con *Run workflow*: el paso «Comprobar si la copia de hoy ya existe» verá
   la copia, omitirá la subida y el job terminará en verde.
   Si la subida falla con `AWS_ERROR_HTTP_INVALID_HEADER_VALUE: Invalid header
   value` (exit 1), el `Authorization` que firma `aws s3 cp` es inválido: casi
   siempre `R2_ACCESS_KEY_ID` o `R2_SECRET_ACCESS_KEY` llevan un espacio, un
   salto de línea o un carácter no hexadecimal pegado por error. El paso
   «Comprobar la configuración de R2 (sin mostrar secretos)» lo detecta antes
   de subir e indica qué secreto falla y su longitud, sin mostrar el valor.
   Corrige el secret copiándolo de nuevo desde Cloudflare → R2 → Manage API
   Tokens (sin espacios ni saltos de línea). Si el token no se puede recuperar
   o no se ve el secreto, crea uno nuevo con permiso de escritura sobre el
   bucket (Object Read & Write), actualiza ambos secretos y **revoca el
   anterior**; después lanza *Run workflow* (`workflow_dispatch`).
2. **Revisa los secretos**: que existan y que `AGE_RECIPIENT` sea una clave
   pública válida (en age 1.4 empieza por `age1pq…`). Si el paso «Cifrar con
   age» falla con `pq plugin: couldn't start plugin: exec: "age-plugin-pq"`,
   es que se está usando un `age` antiguo (p. ej. el de `apt`) con una clave
   post-cuántica: el workflow debe instalar **age 1.4.0** oficial y poner su
   directorio en el `PATH` (lleva `age-plugin-pq`).
3. **Relanza el workflow** con *Run workflow* (`workflow_dispatch`).
4. **Si no hay copia nueva en 26 h**, habrá llegado el aviso del monitor
   Heartbeat de UptimeRobot. Genera una copia manual desde un equipo con acceso:
   `node scripts/copia.js` (con `AGE_RECIPIENT` definido) y súbela con
   `aws s3 cp` siguiendo los mismos nombres.
5. **Nunca pegues el contenido del volcado ni la cadena de conexión** en un
   issue, chat o correo. Basta con el mensaje de error y la hora.

### Si falla la autenticación del volcado

Síntoma típico:

```
pg_dump: error: connection to server at "aws-0-….pooler.supabase.com" (…), port 5432 failed: FATAL:  password authentication failed for user "postgres"
```

- **El mensaje nombra `user "postgres"` aunque la URL sea correcta.** Supabase
  (Supavisor) lo llama así internamente aunque el usuario de la cadena sea
  `postgres.<ref-del-proyecto>`. Si el usuario no llevara el `<ref>`, el error
  sería otro: `no tenant identifier provided`. Es decir, el mensaje indica que
  la contraseña recibida no coincide con la de la base, no que falte el ref.
- **Lanza una ejecución manual después de cambiar el secret.** Las ejecuciones
  ya programadas no usan el valor nuevo. Ve a *Actions → Copia diaria cifrada →
  Run workflow* y comprueba en la ejecución nueva que el evento es
  `workflow_dispatch`, no una ejecución programada antigua.
- **Usa la cadena del Session pooler**: `postgresql://postgres.<ref>:<contraseña>@aws-0-<región>.pooler.supabase.com:5432/postgres`.
  El puerto **5432** es el Session pooler (válido para `pg_dump`); el 6543 es
  el de modo transacción y no sirve para volcar.
- **Caracteres especiales en la contraseña:** si tiene `@ : / ? # [ ] % &` o
  espacios, hay que **percent-encodearlos** (`@` → `%40`, `#` → `%23`, etc.) o,
  más simple, resetear la contraseña en Supabase usando **solo letras y
  números**. Un `/` o un `#` sin codificar rompe la URL; un salto de línea o un
  espacio al copiar también.
- **Mira el paso «Comprobar la URL de conexión (sin mostrar secretos)»**: antes
  de volcar, el workflow imprime protocolo, usuario, host, puerto y base de
  datos, y si hay contraseña y cuántos caracteres tiene (nunca el valor). Ahí
  se ve si la URL llegó bien formada (usuario `postgres.<ref>`, host
  `…pooler.supabase.com`, puerto 5432). Si el paso falla, su mensaje dice qué
  parte está mal.
- Tras corregir el secret, vuelve a lanzar *Run workflow* y comprueba que la
  copia aparece en R2.

---

## Copia manual desde el equipo (desarrollo o emergencia)

`scripts/copia.js` genera el mismo volcado sin depender de GitHub.

```bash
# Copia sin cifrar solo si no tienes age instalado (queda un aviso claro)
node scripts/copia.js --sin-cifrar

# Copia cifrada: necesita age en PATH y la clave pública
set AGE_RECIPIENT=age1...
node scripts/copia.js
```

- Por defecto guarda en la carpeta temporal del sistema
  (`%TEMP%\diario-copias` en Windows), **nunca dentro del repositorio**.
- Si le pasas `--salida` dentro del proyecto, el script se niega.
- Si no hay `age` o falta `AGE_RECIPIENT`, genera el `.sql` y avisa de qué
  falta; no falla en silencio.
- En este equipo **no está instalado `age`** en el PATH (comprobado en T8); el
  usuario generó su clave con age 1.4 en Windows. Para cifrar o descifrar aquí
  hace falta **age ≥ 1.4** oficial (mismas claves `age1pq…`). El workflow
  instala age 1.4.0 fijado con checksum. No se añade como dependencia npm.

---

## Export manual mensual y export de datos de un usuario

RNF-6 pide un export que no dependa de R2. Se hace **el día 1 de cada mes**.

### Recordatorio

- **Mecanismo elegido:** recordatorio recurrente en el **calendario de la
  persona responsable**, el día 1 de cada mes.
- **Próximo recordatorio:** **2027-01-01**.
- **Estado (2026-12-22):** no consta ningún export mensual realizado todavía;
  el primero será el **2027-01-01**.
- Si un mes no hay copia, no se inventa: se anota la incidencia y se genera una
  copia manual.

### Copia completa mensual fuera del proveedor

- **Quién:** la persona responsable del proyecto.
- **Dónde:** un disco externo cifrado o un medio offline, en un sitio distinto
  del proveedor. Nunca en el repositorio, en el correo ni en una carpeta
  sincronizada sin cifrar.
- **Qué se guarda:** el `.age` del día 1 (o la copia válida más reciente).
- **Cuánto se conserva:** como máximo los **3 últimos**, y **ninguno más de 90
  días**, igual que promete `/privacidad` para las copias (decisión del usuario,
  2026-12-27; antes eran 12). Al guardar cada export se anota en el calendario
  su borrado a los 90 días.

Procedimiento:

1. Descarga el `.age` más reciente de R2 (ver arriba).
2. Comprueba que se descifra con `age -d` y que contiene `CREATE TABLE` y
   `COPY`. Vuelve a borrar el `.sql` en claro.
3. Copia el `.age` al medio externo cifrado.
4. Borra del medio los exports que hayan cumplido 90 días.

### Export de datos de un usuario (a petición o de la cuenta responsable)

Se usa para atender acceso o portabilidad (`derechos.md` §5) o para el export
manual mensual de la cuenta de la persona responsable. Incluye **solo**:

- la fila de `public.usuarios` (`id`, `email`, `email_verificado`, `creadoEn`);
- todas sus filas de `public.sesiones_estudio` (`id`, `fecha`, `tema`,
  `minutos`, `creadoEn`, `actualizadoEn`, `origen_id`);
- su fila de `public.objetivos` (`minutos`, `actualizadoEn`), si existe.

**No incluye** contraseña ni hashes, tokens, sesiones de `auth`, identidades,
`public.limites` ni `public.recuperaciones`.

Pasos (no pegues la cadena de conexión ni el contenido del export en logs,
issues, chats ni en el repositorio):

1. Localiza el usuario por su correo verificado:

   ```sql
   select id, email, "email_verificado", "creadoEn"
   from public.usuarios
   where lower(email) = lower('<correo-de-la-cuenta>');
   ```

   Con `psql "$SUPABASE_DB_URL" -X -v ON_ERROR_STOP=1 -c "<consulta>"` o
   `npx supabase db query --remote --read-only --yes "<consulta>"` (este último
   usa el proyecto enlazado: comprueba antes si es `staging` o `prod`).

2. Genera el JSON en un archivo temporal **fuera del repositorio**
   (`%TEMP%` en Windows, `$TMPDIR` en Linux/macOS), con el mismo formato del
   Anexo C (`diario-de-estudio/export` v1):

   ```bash
   psql "$SUPABASE_DB_URL" -X -v ON_ERROR_STOP=1 -tA \
     -v uid='<uuid-del-usuario>' \
     -o "$TEMP/diario-export-<uuid>.json" <<'SQL'
   select jsonb_pretty(jsonb_build_object(
     'formato', 'diario-de-estudio/export',
     'version', 1,
     'exportadoEn', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
     'usuario', (
       select jsonb_build_object('id', id, 'email', email,
         'emailVerificado', "email_verificado", 'creadoEn', "creadoEn")
       from public.usuarios where id = :'uid'::uuid
     ),
     'sesiones', coalesce((
       select jsonb_agg(to_jsonb(s) order by s.fecha, s."creadoEn")
       from (
         select id, fecha, tema, minutos, "creadoEn", "actualizadoEn", origen_id
         from public.sesiones_estudio where usuario_id = :'uid'::uuid
       ) s
     ), '[]'::jsonb),
     'objetivoSemanal', (
       select minutos from public.objetivos where usuario_id = :'uid'::uuid
     )
   ));
   SQL

   test -s "$TEMP/diario-export-<uuid>.json"
   ```

   Alternativa por panel para volúmenes pequeños: Supabase → **Table Editor** →
   descargar CSV de `public.usuarios` (la fila con ese `id`),
   `public.sesiones_estudio` (filtrando por `usuario_id`) y
   `public.objetivos` (filtrando por `usuario_id`). No descargues
   `auth.users` ni las tablas técnicas `limites`/`recuperaciones`.

3. Entrega:
   - **Solicitud del titular:** verifica antes la identidad (`derechos.md`
     §3) y envía el JSON como adjunto al correo verificado, o deja un archivo
     temporal cifrado con `age -p "$TEMP/diario-export-<uuid>.json"` y
     comunica la contraseña por otro canal privado. Nunca en enlace público.
   - **Export mensual propio:** cifra con `age -r "$AGE_RECIPIENT"` y copia el
     `.age` al medio externo cifrado (mismo plazo: máximo 90 días), o guarda la
     copia completa del apartado anterior.
4. Borra el JSON en claro (y el `.age` temporal si no se conserva) del equipo y
   del canal de entrega en cuanto se confirme la recepción.

### Registro de exports (sin datos personales)

En el repositorio solo se anota fecha, motivo y resultado; el destinatario y
cualquier detalle van en una hoja privada fuera del repositorio. Plantilla:

| Fecha | Motivo | Contenido | Verificado | Entrega | Quién | Notas |
|---|---|---|---|---|---|---|
| 2026-12-22 | — | — | — | — | — | Sin exports todavía; el primero será el 2027-01-01 |

Prohibido en el repositorio: correo o nombre del titular, contenido de sus
sesiones o capturas del export.

---

## Enlaces

- Restauración y ensayo trimestral: [`restauracion.md`](restauracion.md)
- Proyecto pausado: [`pausa.md`](pausa.md)
- Despliegue: [`despliegue.md`](despliegue.md)
- Migración manual: [`migracion.md`](migracion.md)
