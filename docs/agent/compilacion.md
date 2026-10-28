# Compilación — 2026-10-27

Último commit de producto en `main` y en origin: `78a54b5` (merge del PR 2, `bdc305c`). Staging corre esa misma punta: https://staging.citaagil.com. Si Git ya avanzó, manda `git log`, no este número.

## Dónde vamos

V0 a V7 y el rediseño de Inicio, cabecera y navegación están en `main`. La siguiente entrega numerada es V6.5. No está empezada.

## Hecho (no rehacer)

- Inicio: la tarjeta de hoy abre `/calendario` (con `?salon=` si hay filtro), sin `dia` ni reserva. «Nueva reserva» lleva el signo más y, en el teléfono, el 60 % del ancho; «Agendar cita», el 40 %. En escritorio los dos quedan a la derecha, a su ancho.
- Cifras: la tarjeta entera es el enlace; no hay botón «Ver». El importe se pinta completo (`formatMoney`) y la talla baja con la longitud (`kpiFigureClass`). «Pendiente a 30 días» muestra solo el monto a 30 días, sin «Cuenta desde hoy». A 7 días sigue en Reportes.
- Inicio, agenda y Citas comparten `ScheduleList` y `ScheduleRow` con `tone="flush"`.
- Teléfono: cinco ítems; «Más» es un menú de una línea (icono y nombre), con estado abierto y destino activo. Escritorio: barra lateral por grupos (`sideGroups`); no hay «Más». Cobros del vendedor no está en esa barra; en el teléfono sigue apagado con «(pronto)».
- Cabecera: `shellIdentity`. Nombre comercial real, o el salón si hay uno solo, o «Mis salones» si hay varios y el nombre guardado es vacío o «Mi empresa». Selector a lo ancho: «Todos los salones». El icono de persona abre «Cerrar sesión» (no cierra al primer toque).
- Catálogo, manual, QA, producto y glosario de esta interfaz: ver `docs/funciones/panel-y-reportes.md` (REP-RN-01, REP-RN-02, REP-RN-07).

## Qué no reabrir

- No editar migraciones aplicadas. Prisma 7.10.0 exacto. Este rediseño no tuvo migración.
- El color de acento sigue siendo el de la instalación (tokens). No se fijó un azul.
- El nombre de la empresa del usuario de desarrollo no se cambió: sigue «Villa Novena Sur».
- `citaagil_test` se vació en esta sesión para capturas. La base de desarrollo no.
- V6.5 pone «Perfil» en el menú de cuenta, no como otro ítem suelto de «Más». Plan: `docs/superpowers/plans/2026-10-27-v6.5-pantallas-pendientes-implementation.md`. Alcance: `docs/superpowers/specs/2026-10-27-v6.5-pantallas-pendientes-design.md`.
- El spec solo se cambia con aprobación del usuario. V6.5 Task 1 es el parche r9.

## Siguiente paso

1. V6.5 Task 1 (parche r9 del spec), en el plan de arriba. Rama prevista: `v6.5-pantallas-pendientes`, desde `main`.
2. No redesplegar staging por la documentación de este cierre, salvo que se pida.
