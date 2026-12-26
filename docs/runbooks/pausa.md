# Runbook — Proyecto pausado por inactividad

El plan gratuito de Supabase pausa un proyecto tras **7 días sin uso**. En el
Diario de Estudio esto se evita con una petición diaria a `/api/salud` y se
detecta con una monitorización externa cada 5 minutos. Cubre RNF-5.

---

## Cómo detectarlo

- El monitor externo (UptimeRobot, plan gratuito) pide
  `https://estudiaza.win/api/salud` cada 5 minutos y avisa por correo si deja
  de responder 200. Ya está creado (por el usuario; la fecha no consta) y sus
  notificaciones se probaron el 2026-12-26 con *Send Test Notification*
  (correo recibido).
- El workflow `.github/workflows/monitor.yml` hace una petición diaria a las
  **03:30 UTC** a `https://estudiaza.win/api/salud` (secret `SALUD_URL`) y falla
  si no devuelve 200. GitHub avisa por correo. También sirve de keep-alive.
- Los dos proyectos Supabase están en Fráncfort: `prod`
  (`ohjchpjgjwphcqvfuyhc`) y `staging` (`ejnvrfwhtewkfijveiap`).
- `/api/salud` comprueba la base con una consulta mínima y responde
  `{ "ok": true }` sin datos personales.

Si la web carga pero `/api/salud` devuelve 503, la app puede estar viva y la
base no. Si la web no carga, revisa primero Cloudflare Workers y después Supabase.

---

## Qué hacer si el proyecto está pausado

1. **Confirma la pausa** en el panel de Supabase: el proyecto aparece como
   `Paused`. No borres el proyecto.
2. **Reactívalo** con *Restore project* (puede tardar unos minutos).
3. **Comprueba la salud**: abre `https://estudiaza.win/api/salud` y la propia
   app. Inicia sesión y mira que cargan las sesiones.
4. **Comprueba la última copia** en R2 y que el monitor Heartbeat de
   UptimeRobot no lleva más de 26 h sin ping. Si la pausa duró más de 24 h,
   revisa que no falte la copia de algún día.
5. **Avisa** a la persona responsable y anota la incidencia (fecha, duración,
   causa y si hubo pérdida de datos).
6. **No escribas ni importes nada** hasta confirmar que la base está completa.

La pausa no borra los datos, pero mientras dura la app no puede escribir. Al
volver, las sesiones nuevas se guardan con normalidad; no hay cola offline.

---

## Cómo evitarlo

- **Ping diario:** `monitor.yml` a las 03:30 UTC mantiene el proyecto activo
  aunque nadie entre.
- **Monitor cada 5 minutos:** UptimeRobot con alerta por correo, operativo en
  producción (notificaciones probadas el 2026-12-26).
- **No dependas del plan Free para un SLA:** no hay garantía de servicio. Si
  se necesita más, se para y se pregunta antes de pagar (RNF-13).

### Comprobar el keep-alive a mano

```bash
curl -fsS -m 15 "https://estudiaza.win/api/salud"
```

Debe responder `{"ok":true}`. Si falla, revisa la pausa y los logs del
proyecto en Supabase.

---

## Enlaces

- Copias: [`copias.md`](copias.md)
- Restauración: [`restauracion.md`](restauracion.md)
- Despliegue: [`despliegue.md`](despliegue.md)
