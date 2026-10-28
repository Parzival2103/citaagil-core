# Compilación — 2026-10-27

Último commit en `main` antes de este cierre: `f610ccd`. Clientes y Cobros entran en el commit de esta sesión.

## Dónde vamos

V0 a V7 y la interfaz de Inicio, Calendario, Citas, Clientes y Cobros. No hay entrega numerada siguiente empezada.

## Hecho (no rehacer)

- Clientes: tarjetas con iniciales, teléfono y etapa en color. «Nuevo cliente» es azul con «+».
- Cobros: pestañas con indicador azul; resumen de neto, entradas y salidas; un día con más de cinco movimientos se abre con «Ver N más»; en «Por día», la flecha del lado contrario pasa a ser «Hoy»; cola vacía con «¡Todo en orden!».
- Calendario y Citas: ver el cierre en `docs/status.md` (2026-10-27, `f610ccd`).
- Publicar: `scripts/ops/publicar.sh` y luego `scripts/ops/deploy-staging.sh`. El orden está en `docs/agent/playbook.md`, sección «Publicar y desplegar».

## Qué no reabrir

- No editar migraciones aplicadas. Prisma 7.10.0 exacto.
- Cobros no cambia cálculos ni permisos. El Vendedor no entra.
- Una cita solo se reprograma, edita, cierra o cancela si sigue Programada.
- Las etapas del cliente siguen siendo Contactado, Cotizado, Seguimiento, Ganado y Perdido.

## Siguiente paso

Nada de código pendiente de esta interfaz. Staging se actualiza con el segundo script de este cierre.
