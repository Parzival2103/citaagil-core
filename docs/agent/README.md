# Continuidad del agente

Esto no es el spec ni el plan. No copies reglas de producto aquí. Si un hecho ya vive en el spec, en `docs/decisions.md`, en un plan o en `docs/status.md`, aquí solo va el enlace.

Sirve para cuando el chat se llena y hay que empezar otra sesión sin repetir lo ya decidido.

| Archivo                    | Qué es                                                                      | Cuándo se reescribe                                             |
| -------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `playbook.md`              | Procesos que se repiten: empezar, ejecutar un plan, verificar, compactar    | Casi nunca. Solo si el proceso cambia                           |
| `compilacion.md`           | La mochila de la sesión actual: dónde vamos, qué no reabrir, siguiente paso | Cada vez que el contexto se llena, o al cerrar una sesión larga |
| `.bandeja/` (fuera de Git) | Hallazgos, auditorías, lotes y registro de tokens del flujo de hallazgos    | La escriben `/hallazgo`, `/orquestar` y sus subagentes          |

## Al empezar

1. `AGENTS.md`
2. `docs/status.md`
3. `docs/agent/compilacion.md`
4. `bash scripts/agent/contexto.sh` — rama, últimos commits y si el árbol está sucio

El playbook se lee cuando vas a ejecutar uno de sus procesos, no entero en cada turno.

## Al llenarse el contexto

Sigue `playbook.md`, sección «Compactar». El resultado es un `compilacion.md` nuevo que reemplaza al anterior. No se le acumulan sesiones viejas.
