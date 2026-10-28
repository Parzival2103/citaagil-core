# Compilación — 2026-10-27

Último commit de producto antes de este cierre: `85d23d2` (V6.5 en `main`). El cierre de Calendario y Citas entra en el commit de esta sesión.

## Dónde vamos

V0 a V7, Inicio, V6.5 y la interfaz de Calendario y Citas quedan en `main` al cerrar. No hay entrega numerada siguiente empezada.

## Hecho (no rehacer)

- Calendario: «Mes» y «Agenda» se deslizan; tocar cualquiera cambia a la otra vista. El contenido se desvanece al cruzar. Las celdas del mes siguen el ancho del calendario, no el de la ventana.
- Citas: lista por día o semana, rango Anterior / Hoy / Siguiente, vendedor al elegirlo, filas agrupadas por día con estado de color.
- Detalle de cita: nombre y estado, fecha con hora y salón, «Gestionar cita» antes de los avisos, motivo de cancelación visible, historial de WhatsApp resumido. No cambian permisos ni estados.
- Inicio, cabecera y navegación: ver el cierre en `docs/status.md` (2026-10-27). Perfil está en el menú de la cuenta, no en «Más».

## Qué no reabrir

- No editar migraciones aplicadas. Prisma 7.10.0 exacto.
- Una cita solo se reprograma, edita, cierra o cancela si sigue Programada. «Cambiar vendedor» es de Propietario y Administrador. «Marcar realizada» y «No asistió» solo desde la hora de inicio.
- «Por turnos» se guarda y sigue sin poder apartarse (`SHIFTS_UNSUPPORTED`).
- `citaagil_test` se vació en la sesión del rediseño de Inicio. La base de desarrollo no.

## Siguiente paso

Nada de código pendiente de esta interfaz. Staging se actualiza con `scripts/ops/deploy-staging.sh` de este cierre. No hay Task 1 abierta.
