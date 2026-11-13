# Topes y costos de /orquestar

Los usa `/orquestar` (diseño `docs/superpowers/specs/2026-11-12-flujo-hallazgos-design.md` §6 y §7). Ajústalos a mano con los datos de `.bandeja/registro.md`.

## Topes

| Clave                   | Valor | Qué es                                                  |
| ----------------------- | ----- | ------------------------------------------------------- |
| umbral_5h               | 70    | No se lanza un paso si `uso 5 h + costo` llega a este % |
| umbral_semanal          | 80    | No se lanza nada si el uso semanal llega a este %       |
| max_ejecuciones         | 2     | Lotes en `ejecutando` a la vez                          |
| max_auditorias_paralelo | 3     | Auditorías lanzadas en un mismo mensaje                 |

## Costo estimado por paso (% de la ventana de 5 h)

| Paso        | Costo |
| ----------- | ----- |
| auditar     | 2     |
| clasificar  | 1     |
| planear     | 3     |
| ejecutar XS | 4     |
| ejecutar S  | 8     |
| ejecutar M  | 20    |
| ejecutar L  | 35    |
