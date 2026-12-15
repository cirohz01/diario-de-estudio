---
name: sdd
description: Flujo Spec-Driven Development del Diario de Estudio: spec, clarificación, plan, tareas, implementación y validación. Úsala cuando el coordinator, planner, implementer o reviewer actúen dentro de este flujo.
---

# SDD — Diario de Estudio

Flujo para cambios que merecen spec. Para cambios pequeños, usar `/feature`.

## Roles

- **coordinator**: dirige el flujo, habla con el usuario y transmite contexto. No edita código.
- **planner**: redacta `spec.md`, `plan.md` y `tasks.md`. Solo escribe en `specs/`.
- **reviewer**: revisa specs (QA) y valida la implementación RF por RF. No edita nada.
- **implementer**: ejecuta UNA tarea aprobada, con tests primero. No rediseña.

Los subagentes no ven la conversación. El coordinator les pasa: fase, petición original, decisiones del usuario, rutas relevantes y resultado de la fase anterior.

## Fases

1. **Spec** — `planner` crea `specs/NNN-nombre/spec.md` (NNN = siguiente número libre). Si hay ambigüedad, devuelve máximo 5 preguntas; el coordinator las hace al usuario de una en una.
2. **Clarificación** — `reviewer` revisa la spec como QA (solo detecta). `planner` corrige si hace falta. **PARAR hasta aprobación del usuario.**
3. **Plan y tareas** — `planner` crea `plan.md` y `tasks.md` desde la spec aprobada. **PARAR hasta aprobación del usuario.**
4. **Implementación** — `implementer` ejecuta una tarea a la vez (T1, T2…), en orden. Tras cada tarea: `node --test` en verde. Si falla, parar y avisar.
5. **Validación** — `reviewer` valida RF por RF y da veredicto.
6. **Correcciones** — si hay CAMBIOS NECESARIOS, `implementer` corrige la lista exacta y `reviewer` revalida. Máximo 2 vueltas; si sigue fallando, parar.
7. **Cierre** — resumen, veredicto y pendientes.

## Reglas de parada

- No saltar aprobaciones (spec; plan + tareas).
- No resolver dudas por su cuenta: preguntar al usuario.
- No implementar sin spec/plan/tareas aprobados.
- No dar una tarea por hecha con tests en rojo.
- Si el plan o la tarea es incorrecta/imposible, parar y explicar.

## Cambio de requisitos

1. `planner` actualiza primero `spec.md` (nuevo RF en EARS + casos límite) y devuelve diff.
2. El usuario aprueba el cambio.
3. `planner` actualiza `plan.md` y `tasks.md`.
4. Se implementa.

## Plantilla `spec.md`

```md
# Spec NNN — Nombre

- **Estado:** borrador | aprobada | implementada
- **Fecha:** AAAA-MM-DD
- **Depende de:** (si aplica)

## 1. Contexto y objetivo
Qué problema resuelve y por qué. Sin stack ni archivos.

## 2. Usuarios
Quién lo usa y en qué contexto.

## 3. Historias de usuario
- **HU-1** — Como ..., quiero ..., para ...

## 4. Requisitos funcionales (EARS)
### RF-1 — Nombre
- El sistema deberá ...
- Cuando ..., el sistema deberá ...
- Si ..., el sistema deberá ...

## 5. Requisitos no funcionales
- **RNF-1 — ...:** ...

## 6. Casos límite
1. ...

## 7. Fuera de alcance
- ...

## 8. Criterios de finalización
- [ ] RF verificados uno a uno.
- [ ] Casos límite probados.
- [ ] `node --test` en verde.
- [ ] Verificado en Chrome DevTools (375 px, 320 px, consola).

## 9. Dudas abiertas
- ...
```

## Plantilla `plan.md`

```md
# Plan NNN — Nombre

- **Spec:** specs/NNN-nombre/spec.md
- **Estado:** borrador | aprobado

## Archivos a tocar
- `...` — ...

## Funciones puras / lógica
- `nombre(args, hoy)` — qué hace. (La fecha/hoy entra como parámetro.)

## Decisiones
- **D1:** decisión. *Alternativa descartada:* ... *Motivo:* ...

## Estrategia de tests
- Archivo: `tests/...`
- Casos por RF/caso límite.
- Comando: `node --test`

## Cobertura por RF
- RF-1 → tarea/tests/función
```

## Plantilla `tasks.md`

```md
# Tasks NNN — Nombre

- **Plan:** specs/NNN-nombre/plan.md
- **Estado:** pendiente | en curso | completada

## Tareas (máx. 10)

- [ ] **T1 — Nombre**
  - RF: RF-1, RF-2
  - Hecho cuando: ... (incluye `node --test` en verde si aplica)

- [ ] **T2 — Nombre**
  - RF: ...
  - Hecho cuando: ...
```

## Criterios de calidad (proyecto)

- HTML/CSS/JS puros, sin dependencias ni build; funciona con doble clic (`file://`).
- Textos en español; fechas locales (`AAAA-MM-DD`), nunca UTC.
- La lógica pura recibe «hoy» como parámetro y se prueba con `node --test`.
- No cambiar el formato de `diarioDeEstudio.sesiones` sin compatibilidad.
- Verificar UI con Chrome DevTools (375/320 px, consola).
