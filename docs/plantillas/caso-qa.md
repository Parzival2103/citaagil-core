### QA-PFX-01 — <Qué se comprueba, en una línea>

| Campo        | Valor                                                      |
| ------------ | ---------------------------------------------------------- |
| Prioridad    | alta / normal                                              |
| Cubre        | [PFX-RN-01](../../funciones/<area>.md#reglas) · CA-n       |
| Rol          | Propietario / Administrador / Vendedor (salón asignado: …) |
| Dispositivo  | Móvil 390×844 / Escritorio ≥1280 / Ambos                   |
| Automatizado | sí: `tests/e2e/x.spec.ts` · parcial · no                   |

**Precondición:** estado de los datos antes de empezar.

**Pasos:**

1. Entra a «Calendario».
2. Toca «Nueva reserva».

**Resultado esperado:** lo que se ve en pantalla, sin leer la base de datos.

**Negativos:**

- Variante que debe fallar → mensaje exacto.
