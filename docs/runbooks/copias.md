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
| Destino | Bucket **privado** de Cloudflare R2. |
| Retención | **90 días** (ciclo de vida configurado en R2). |
| Alerta | Monitor **Heartbeat** de UptimeRobot: avisa por correo si pasan **26 h sin ping**. |
| RPO / RTO | 24 h / 24 h. |

El workflow es `.github/workflows/backup.yml`. En T8 se ha escrito, pero **no
se ha activado**: no hay repositorio, cuenta de R2 ni secretos todavía. Eso se
hace en T10.

### Secretos de GitHub Actions

Ninguno está en el repositorio. Se crean en *Settings → Secrets and variables
→ Actions*:

| Secreto | Para qué |
|---|---|
| `SUPABASE_DB_URL` | Cadena de conexión de producción (solo servidor). |
| `AGE_RECIPIENT` | Clave **pública** de `age`. La privada nunca se sube. |
| `R2_ENDPOINT` | `https://<cuenta-r2>.r2.cloudflarestorage.com` |
| `R2_ACCESS_KEY_ID` | Credencial de R2 con permiso de escritura. |
| `R2_SECRET_ACCESS_KEY` | Secreto de esa credencial. |
| `R2_BUCKET` | Nombre del bucket privado. |
| `UPTIMEROBOT_HEARTBEAT_URL` | URL de ping del monitor Heartbeat de UptimeRobot. |

Además, en T10 hay que crear el bucket privado con ciclo de vida de 90 días en
el panel de R2 y el monitor Heartbeat de UptimeRobot (ver abajo).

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
**otra cosa distinta** y se configura aparte (ver `pausa.md` y `despliegue.md`).

### Cómo funciona el workflow

1. Instala `age` y el cliente de PostgreSQL en el runner.
2. Vuelca el esquema y los datos con `supabase db dump` (dos archivos) y los
   junta en `copia.sql`.
3. Comprueba que el archivo no está vacío y que contiene `CREATE TABLE` y
   `COPY`.
4. Cifra con `age -r "$AGE_RECIPIENT"` → `AAAA-MM-DD.sql.age`.
5. Sube el `.age` a R2 con `aws s3 cp`.
6. Borra los temporales con `if: always()`, incluso si algo falla.
7. Si la copia se subió bien, hace ping a la URL del monitor Heartbeat de
   UptimeRobot al final del job. Si algo falla, no hay ping.

Si el workflow no corre o falla, a las 26 h sin ping UptimeRobot manda un
correo (el aviso de fallo lo da igualmente el Heartbeat al faltar el ping).

### Probar el aviso del Heartbeat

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

## Comprobar una copia a mano

Necesitas las credenciales de R2 y la **clave privada** de `age` guardada
fuera del repositorio. No la subas a GitHub ni a la nube.

### 1. ¿Existe la copia de hoy?

```bash
aws s3 ls "s3://<bucket>/" \
  --endpoint-url "https://<cuenta-r2>.r2.cloudflarestorage.com"
```

Debe aparecer `AAAA-MM-DD.sql.age` con la fecha de hoy (UTC) y un tamaño
razonable (no 0 bytes). El nombre usa la fecha UTC porque el cron corre a las
03:00 UTC.

### 2. Descifrarla y comprobarla

```bash
# Descarga la copia del día (cambia la fecha si hace falta)
aws s3 cp "s3://<bucket>/AAAA-MM-DD.sql.age" "./copia.sql.age" \
  --endpoint-url "https://<cuenta-r2>.r2.cloudflarestorage.com"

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
2. **Revisa los secretos**: que existan y que `AGE_RECIPIENT` sea una clave
   pública válida.
3. **Relanza el workflow** con *Run workflow* (`workflow_dispatch`).
4. **Si no hay copia nueva en 26 h**, habrá llegado el aviso del monitor
   Heartbeat de UptimeRobot. Genera una copia manual desde un equipo con acceso:
   `node scripts/copia.js` (con `AGE_RECIPIENT` definido) y súbela con
   `aws s3 cp` siguiendo los mismos nombres.
5. **Nunca pegues el contenido del volcado ni la cadena de conexión** en un
   issue, chat o correo. Basta con el mensaje de error y la hora.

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
- En este equipo **no está instalado `age`** (comprobado en T8). El workflow de
  CI sí lo instala. No se añade como dependencia npm.

---

## Export manual mensual (fuera del proveedor)

RNF-6 pide un export que no dependa de R2. Se hace **el día 1 de cada mes**.

- **Quién:** la persona responsable del proyecto.
- **Dónde:** un disco externo cifrado o un medio offline, en un sitio distinto
  del proveedor. Nunca en el repositorio, en el correo ni en una carpeta
  sincronizada sin cifrar.
- **Qué se guarda:** el `.age` del día 1 (o la copia válida más reciente).
- **Cuánto se conserva:** los **12 últimos exports mensuales**.

Procedimiento:

1. Descarga el `.age` más reciente de R2 (ver arriba).
2. Comprueba que se descifra con `age -d` y que contiene `CREATE TABLE` y
   `COPY`. Vuelve a borrar el `.sql` en claro.
3. Copia el `.age` al medio externo cifrado.
4. Anota el registro:

| Mes | Fecha | Archivo | Descifra OK | Dónde | Quién |
|---|---|---|---|---|---|
| 2026-12 | 2026-12-01 | `2026-12-01.sql.age` | Sí / No | Disco cifrado A | — |

Si un mes no hay copia, no se inventa: se anota la incidencia y se genera una
copia manual.

---

## Enlaces

- Restauración y ensayo trimestral: [`restauracion.md`](restauracion.md)
- Proyecto pausado: [`pausa.md`](pausa.md)
- Despliegue previsto (T10): [`despliegue.md`](despliegue.md)
- Migración manual: [`migracion.md`](migracion.md)
