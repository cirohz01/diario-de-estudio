# AGENTS.md — Diario de Estudio

Web personal multiusuario para registrar sesiones de estudio y mantener la racha. Producto privado: cada usuario ve solo sus datos. Proyecto didáctico: el código debe poder entenderlo alguien que empieza a programar.

## Fase actual
- Fase 0 entregada: `docs/constitution.md` (v2), `docs/product-brief.md` y `specs/001-mvp-multiusuario/spec.md` (aprobada el 2026-12-10).
- ADR 001 aprobado: `docs/adr/001-arquitectura.md` (Supabase + Astro en Cloudflare Workers con Workers Builds + Resend + copias en R2; enmienda 2026-12-14, antes Cloudflare Pages). `plan.md` y `tasks.md` aprobados; **T1, T2 y T3 completadas** (base Astro, CI, esquema, RLS, límites, seed y auth con sesión de 30 días). No hay cuentas creadas. La interfaz del diario llega en T5–T6.
- Migración v1: manual y asistida (script + runbook); el autoimport desde la app es v1.1.
- La app estática (`legacy/index.html`, `legacy/styles.css`, `legacy/app.js`) se conserva como referencia funcional y legado. Sus specs están en `specs/900-heat-map/` y `specs/901-objetivo-semanal/`.

## Stack y arquitectura
- Aprobado en el ADR 001: Astro + TypeScript en Cloudflare Workers con Workers Builds (antes Cloudflare Pages; enmienda 2026-12-14), Supabase (Postgres + Auth + RLS), Resend y copias cifradas en R2.
- Principios fijos: auth de proveedor, servidor como autoridad, base de datos relacional, mínimo de dependencias, HTTPS y secretos fuera del repositorio.
- Textos de la interfaz en español. Diseño limpio, responsive y accesible.
- No crear cuentas en proveedores ni instalar dependencias sin aprobación.

## Datos
- Servidor: `usuarios`, `sesiones_estudio` y `objetivos` (ver Anexo A de la spec).
- `fecha` = fecha local `AAAA-MM-DD`; nunca UTC. Puede ser futura, pero no suma en los cálculos.
- `creadoEn` y `actualizadoEn` en UTC, y los pone el servidor.
- Autorización por usuario en cada consulta (RLS o equivalente). El `usuario_id` que envíe el cliente se ignora.
- `origen_id` guarda el `id` de la app antigua; es único por usuario y queda `null` en las sesiones nuevas.
- La migración de datos locales es manual y asistida: script local con `--dry-run`, nunca desde la UI ni con un endpoint público.
- Conflictos: última escritura gana, con `actualizadoEn` del servidor.
- Sin conexión no se escribe ni se encola nada.

## Fechas, racha, semana y mes (fácil equivocarse)
- Trabaja siempre con la fecha local del usuario. Nunca uses `toISOString()` ni `new Date("AAAA-MM-DD")`: se interpretan en UTC y desplazan el día.
- Racha actual = días consecutivos con al menos 1 sesión que terminan hoy. Si hoy no hay sesión pero ayer sí, la racha sigue viva y se cuenta desde ayer.
- Mejor racha = serie de días consecutivos más larga de todo el historial. Se calcula al renderizar, no se guarda, e incluye la racha en curso.
- Varias sesiones el mismo día cuentan como un solo día. Las fechas futuras no suman en ninguna de las dos rachas.
- Semana = lunes a domingo en hora local. Los minutos de la semana suman todas las sesiones del rango (varias el mismo día suman), sin contar fechas futuras.
- Mes = mes natural en hora local, del día 1 a hoy. Los días del mes cuentan fechas únicas con sesión (varias el mismo día cuentan una), sin fechas futuras.
- El servidor no infiere «hoy»; los cálculos van en el cliente con la fecha del dispositivo.

## Forma de trabajar
- SDD: spec → clarificación → plan y tareas → implementación → validación. Sin spec, plan y tareas aprobados no se toca código.
- Haz solo lo que se pide; cambios pequeños y enfocados.
- Pregunta antes de crear archivos, cambiar el formato de los datos o elegir proveedor.
- Al terminar, resume los cambios y las decisiones que deba revisar el usuario.

## Memoria
- Lee `MEMORY.md` al empezar y actualízalo al terminar.
- Mantenlo breve (~50 líneas): estado, decisiones con su porqué y errores a evitar.
- No guardes datos sensibles (claves, tokens, datos personales).
- Si una regla se convierte en permanente, propón moverla a este archivo.

## Comandos
- Tests de lógica pura y unitarios: `npm test` desde la raíz (90 del legado + 9 de auth y cookies).
- Tests de API/RLS/sesiones: `npm run test:api` con Supabase local arrancado (26 casos).
- Supabase local: `npx supabase start`, `npx supabase db reset`, `npx supabase stop`. Tras cambiar `config.jsonc` hay que parar y arrancar, no basta `db reset`.
- Migración (cuando exista el script): `node scripts/importar.js --email ... --archivo ... --dry-run`.

## Reglas
- Lee `docs/constitution.md` y la spec activa (`specs/001-mvp-multiusuario/`) antes de tocar código.
- `specs/900-*` y `specs/901-*` son históricas; no las edites salvo para corregir referencias.
- En el mapa de calor, el orden es validar la sesión, descartar fechas futuras y después deduplicar por `id`: una entrada inválida o futura no reserva el `id`.
- Nunca confíes en el cliente para identificar al usuario: derívalo del token verificado.
- Solo `service_role` ejecuta `consumir_limite` y la limpieza de sesiones; esa clave vive únicamente en el servidor.
- Un archivo de migración es dato personal: no se commitea, no se loguea y se borra tras importarlo.
- No metas secretos ni PII en logs, código o documentación.

## Verificación
- Lógica pura: `node --test` en verde antes de avanzar.
- Interfaz: Chrome DevTools, consola limpia, 375 px, 320 px, zoom 200 % y scroll del mapa.
- Autorización: prueba de que un usuario no puede leer ni escribir datos de otro en cada recurso.
- Sin conexión: aviso visible, escritura deshabilitada y revalidación al volver.
- Migración: `--dry-run`, importación en la cuenta correcta, reimportación sin duplicados y archivo borrado.
- Copias: restauración trimestral en staging, documentada con fecha y resultado.
