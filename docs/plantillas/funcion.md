# <Nombre del área>

> Estado: <Disponible (Vn) | En construcción (Vn) | Planeado (Vn)> · Revisado: AAAA-MM-DD contra `<commit>` · Fuente: spec §x.y

## Qué resuelve

Dos a cuatro frases sin jerga: qué problema del salón resuelve esta área.

## Quién puede hacerlo

| Acción                              | Propietario | Administrador      | Vendedor |
| ----------------------------------- | ----------- | ------------------ | -------- |
| <acción en palabras de la interfaz> | Sí          | Sí, en sus salones | No       |

Detalle por estado: [matriz de permisos](../qa/permisos.md) · spec §4.3.

## Estados y cambios de estado

(Solo si el área tiene estados; si no, borra esta sección.)

```mermaid
stateDiagram-v2
    [*] --> Borrador
```

| Desde | Hacia | Quién | Qué lo dispara |
| ----- | ----- | ----- | -------------- |

## Reglas

1. **PFX-RN-01** Si <situación>, entonces <resultado observable>. La persona ve: «<mensaje exacto>». Fuente: spec §x.y, D-nn, CA-n.

## Límites actuales

- Lo que falta, lo mínimo y lo diferido (O-xx, spec §2.2).

## Dónde se ve

- Pantalla y ruta: Calendario (`/calendario`), pestaña Pagos de `/eventos/[id]`.

## Referencias

- Spec del producto §…, alcance y plan de la entrega, pruebas: `tests/db/…`, `tests/e2e/…`.
