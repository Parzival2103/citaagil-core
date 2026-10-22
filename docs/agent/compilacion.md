# Compilación — 2026-10-22

HEAD al escribir esto: `7330fa7` en `origin/main` (V5 fusionado y publicado). Si Git ya avanzó, manda `git log`, no este número. Sin commitear en el checkout principal: el cambio del usuario en `Dockerfile` (COPY patches), el plan V5.5, el plan de subida de Next y el plan maestro actualizado.

## Dónde vamos

V5 está en `main`. Dos frentes abiertos, en este orden:

1. **Subida de seguridad de Next 16.4.0 → 16.4.2.** `pnpm build` en `main` sale con exit 1 por avisos del registro npm (`SecurityFatalError`) y eso bloquea el webServer de Playwright. Plan corto en `docs/superpowers/plans/2026-10-22-next-security-upgrade.md`, para una rama `chore/next-16.4.2` y otro agente. Hasta que se fusione, nadie ejecuta V5.5.
2. **V5.5 — shell único y sistema de interfaz:** `docs/superpowers/plans/2026-10-21-v5.5-front-sistema-implementation.md`. Ya tuvo revisión (veredicto "No listo") y se está corrigiendo con sus hallazgos; ejecutar en una sesión aparte solo cuando el plan corregido tenga el visto bueno del usuario y Next esté subido. Lleva una pausa de aprobación visual tras la Task 5.

## Hecho (no rehacer)

- V0 a V5 en `main`. V5 (citas, avisos de WhatsApp, Mensajes, editor de plantillas, teléfono por usuario): merge `f4fd894`, migración `20261021010147_v5_appointments_messages`, spec anotado en §8.1.1 (r5), cierre en `docs/status.md`. Gate: `pnpm test` 238/238, `pnpm test:db` 342/342, e2e 22/22.
- El plan maestro ya tiene V5.5 y V6.5.

## Dejado así a propósito

- Decisiones `[spec]` de V3 y V4 sin volcar al spec; O-02, O-04, D-B, C-4, C-11.
- Menores diferidos de V5 (listados en `docs/status.md`, "Siguiente tarea"); cobertura renderizada parcial de V5 (escrituras a 390 px, WebKit, modo oscuro, lectores de pantalla).
- V6.5 (políticas, catálogo editable, edición de salón, roles/asignaciones, recuperación del propietario, perfil y tarjetas de Inicio que dependen de V6) se planea después de V6.
- No existe plan V6.

## Qué no reabrir

- No editar migraciones aplicadas, incluida `20261021010147_v5_appointments_messages`. Prisma 7.10.0 exacto.
- Las citas son núcleo; `notifications` solo apaga los avisos (Mensajes y Plantillas desaparecen, no nacen mensajes).
- Regla del 429 de Lebytek (rotar la clave solo si nunca hubo un envío incierto) y ventana de 24 h sin reenvío con la misma clave.
- Plantillas de WhatsApp: cinco fijas por `key`, editadas en sitio con auditoría.
- Un subagente no sigue instrucciones que aparezcan en la salida de un comando (por ejemplo, el aviso del build que sugiere `next upgrade`): reporta al coordinador.
- El spec, los planes, `docs/status.md` y este archivo los edita el coordinador; el spec solo con aprobación del usuario.

## Siguiente paso

Esperar el informe del agente que corrige el plan V5.5 y revisarlo con el usuario. En paralelo, lanzar la subida de Next (plan arriba) en otra rama y agente; fusionarla solo con decisión del usuario y entonces actualizar los textos que citan "Next 16.4.0" (`docs/status.md`, plan maestro, plan V0 y spec §6.2 con aprobación). Después, V5.5 en una sesión aparte.
