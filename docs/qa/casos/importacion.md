# Casos de QA: importación desde un sistema anterior

> Estado: En construcción (importador) · Revisado: 2026-11-11 contra `dee1e1b` · Fuente: spec D-30, R-17, CA-28; catálogo de [importación](../../funciones/importacion.md) y [clientes](../../funciones/clientes.md); [importación técnica](../../tecnica/importacion.md) y [operación](../../tecnica/operacion.md#importar-datos-de-un-sistema-anterior); [permisos](../permisos.md)

No ejecutar hasta que el importador esté en `main`: la entrega está En construcción y lo escrito puede cambiar. El caso recorre lo que hace el operador desde la terminal y lo que luego ve el salón en pantalla. Los datos son **ficticios** (el juego de `tests/helpers/import-fixture.ts`: «Ana Prueba», «Beto Prueba», «Ceci Prueba», teléfonos `664000xxxx`); no uses datos reales de ningún cliente. Prepara el entorno con [Preparación](../preparacion.md) en una instalación **nueva**: el importador se rechaza si ya hay eventos, abonos o gastos capturados a mano.

### QA-IMP-01 — Importar el juego ficticio en una instalación nueva

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Cubre        | [IMP-RN-02](../../funciones/importacion.md#reglas) · [IMP-RN-03](../../funciones/importacion.md#reglas) · [IMP-RN-04](../../funciones/importacion.md#reglas) · [IMP-RN-06](../../funciones/importacion.md#reglas) · [IMP-RN-10](../../funciones/importacion.md#reglas) · [IMP-RN-11](../../funciones/importacion.md#reglas) · [IMP-RN-13](../../funciones/importacion.md#reglas) · [IMP-RN-15](../../funciones/importacion.md#reglas) · [CLI-RN-12](../../funciones/clientes.md#reglas) · CA-28 |
| Rol          | Operador (terminal) para los pasos 1 a 6 y 12; Propietario para el resto                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Dispositivo  | Escritorio para la terminal; Ambos (móvil 390×844 y escritorio ≥1280) para la revisión en pantalla                                                                                                                                                                                                                                                                                                                                                                                              |
| Automatizado | parcial: `tests/db/import-run.test.ts`, `tests/db/import-writers.test.ts`, `tests/unit/import-decidir.test.ts`; la revisión en pantalla no está automatizada                                                                                                                                                                                                                                                                                                                                    |

**Precondición:** una instalación local limpia (`pnpm db:reset` o una base nueva) con el asistente de arranque terminado, «Salón Jardín Demo» creado, el Propietario y el «Vendedor Prueba» de Preparación, y **ningún** evento, abono ni gasto. «Ana Ejemplo» de Preparación puede existir: los clientes no cuentan para la guardia. Anota el correo del Propietario y el del Vendedor Prueba. Necesitas Node y las dependencias del repositorio (`pnpm install`).

**Pasos:**

1. Genera el juego ficticio en una carpeta temporal, con las fechas relativas a hoy:

   ```bash
   node --import tsx -e "import('./tests/helpers/import-fixture.ts').then(async m => console.log(await m.fixtureImport(process.argv[1])))" "$(date +%F)"
   ```

   Imprime la ruta de la carpeta. Llámala `<carpeta>`; trae cinco archivos (`clientes.csv`, `eventos.csv`, `abonos.csv`, `gastos.csv` y `mapa.json`).

2. Abre `<carpeta>/mapa.json` y cambia tres valores para esta instalación: `usuarioPorDefecto` por el correo del Propietario, el correo de `vendedores` por el del Vendedor Prueba, y el nombre de `salones` por `Salón Jardín Demo`. No cambies nada más.
3. Valida sin base de datos:

   ```bash
   pnpm cli import check --dir <carpeta>
   ```

4. Simula contra la base local:

   ```bash
   pnpm cli import run --dir <carpeta> --dry-run --operator qa
   ```

   Después, entra como Propietario, abre Calendario y Clientes y comprueba que no apareció nada.

5. Carga:

   ```bash
   pnpm cli import run --dir <carpeta> --apply --operator qa
   ```

6. Repite exactamente el mismo comando del paso 5.
7. Entra como Propietario y abre «Clientes». Abre la ficha de «Ceci Prueba».
8. Abre «Calendario» y recorre los meses que cubren desde hace 30 días hasta dentro de 40.
9. Abre «Cobros» y la cola «Por revisar». Abre el abono de $500.00.
10. Abre «Más» → «Reportes» y recorre los meses con movimientos.
11. Repite los pasos 7 a 10 en un teléfono de 390×844 (o con la ventana a ese ancho).
12. Aún como Propietario, captura a mano una reserva cualquiera en «Salón Jardín Demo» y repite el comando del paso 5.

**Resultado esperado:**

- Paso 3: termina con código 3 (`echo $?` imprime `3`) y dice, en abonos, `rechazadas 1`, con una línea `rechazo abonos:… A-HUERF CASCADA: su evento no entró`. Todas las filas dicen `entran 0` y los totales están en `$0.00`: `check` no toca la base y no decide qué entra.
- Paso 4: el resumen dice, en eventos, `leídas 6 · entran 5 · rechazadas 1` (el que choca con otro del mismo día) y, en abonos, `entran 5 · omitidas 1 · rechazadas 1`. La línea de estados dice literalmente `Eventos por estado: COMPLETED 1 · CONFIRMED 1 · HOLD 1 · CANCELLED 1 · QUOTED 1` (el orden puede variar; en pantalla son Realizado, Confirmado, Apartado, Cancelado y Cotizado). «Cancelados con dinero: 1 · $1000.00». Hay un «Apartado sin abono» con su fecha de vencimiento (el que solo tiene un abono por revisar). Los clientes salen con avisos: uno por el cliente sin teléfono y otro por dos claves fusionadas cuyos nombres difieren. El reporte no trae nombres, teléfonos ni conceptos. Termina con código 3. En pantalla, Calendario y Clientes no tienen nada nuevo.
- Paso 5: el resumen repite los conteos del paso 4 y termina con código 3.
- Paso 6: los registros salen como «ya importadas» (en eventos, `ya importadas 5`; `entran 0` en las cuatro entidades) y no se duplica nada. Sigue terminando con código 3 por la fila rechazada.
- Paso 7: la lista de Clientes trae «Ana Prueba», «Beto Prueba» y «Ceci Prueba» (la clave repetida de «Ana P.» se fusionó con Ana: no hay un cuarto cliente con ese nombre). «Ceci Prueba» muestra «Sin teléfono» como texto atenuado, tanto en su tarjeta de la lista como en la ficha, y la ficha no ofrece el botón para marcar. Su etapa es Perdido (solo tiene un evento cancelado). Al tocar «Editar», la aplicación exige escribir el teléfono antes de guardar; las notas empiezan con «Importado sin teléfono».
- Paso 8: el evento de hace 30 días de «Ana Prueba» está Realizado y ocupa su fecha. Dentro de 20 días hay un solo evento Confirmado en «Salón Jardín Demo»: el otro del mismo día no entró. Dentro de 25 días hay un Apartado (de «Beto Prueba»). El evento cancelado (dentro de 10 días) y el cotizado (dentro de 40) **no** ocupan sus fechas: esos días siguen libres para apartar. Ningún evento importado aparece Vencido.
- Paso 9: el abono de $500.00 aparece en «Por revisar» sin comprobante y sin romper la pantalla; se puede abrir y ofrece aceptarlo o rechazarlo como cualquier otro. En «Cobros» → «Movimientos» los abonos importados llevan la fecha del archivo; ninguno tiene recibo ni contrato.
- Paso 10: sumando todos los meses, las entradas por Efectivo son $8,000.00 y por Transferencia $6,000.00 (el abono por revisar no cuenta hasta aceptarlo) y las salidas por gastos son $2,350.00. No hay comisiones generadas por lo importado.
- Paso 11: sin desbordes ni texto cortado; los botones se tocan sin esfuerzo (al menos 44 px).
- Paso 12: el comando falla con un mensaje que empieza con «La instalación ya opera:», termina con código 1 y no cambia nada: la reserva a mano sigue ahí y no aparece nada nuevo.

**Negativos:**

- Un abono nuevo registrado en la aplicación sobre un evento importado (por ejemplo, el Apartado) emite su recibo normalmente; los abonos importados no tienen recibo ni comisión.
- Con la base limpia, `pnpm cli import run --dir <carpeta> --apply` **sin** `--operator` termina con código 1 y «Falta --operator»; con `--dry-run` y `--apply` a la vez, «Usa exactamente uno: --dry-run o --apply».
- Con un encabezado inventado en `eventos.csv` (por ejemplo, `colorfavorito`), `check` termina con código 1 y dice «encabezado desconocido».
- Ningún Vendedor ni Administrador puede lanzar la importación: no existe en ninguna pantalla (ver [permisos](../permisos.md)).
