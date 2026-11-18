# Conexión de WhatsApp por instalación — diseño

> **For agentic workers:** ampliación de §8.1 (WhatsApp) y D-29 (consola). Aprobado en chat el 2026-11-15: la instancia la da de alta el operador en la consola y el Propietario vincula su teléfono con un QR en la app; proveedores Lebytek y Green API. Spec de producto: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` §8.1, §8.1.1, D-24, D-29. Consola base: `docs/superpowers/specs/2026-11-06-consola-operador-design.md`. Plan: `docs/superpowers/plans/2026-11-16-whatsapp-conexion-implementation.md`. Entra en la **1.2.0**.

**Goal:** que cada instalación mande sus avisos desde su propio número de WhatsApp. El operador elige el proveedor y escribe la instancia y el token en la consola, y el Propietario ve en Configuración → WhatsApp si el número está conectado y, si no, escanea el QR con su teléfono.

**Architecture:** las credenciales siguen en el `.env` de la instalación, como hoy (`WHATSAPP_PROVIDER` y sus variables). La consola las escribe con un script remoto que recibe los secretos por la entrada estándar y reinicia `web` y `worker`. La app agrega un adaptador de Green API junto al de Lebytek y una operación de conexión (estado y QR) en la interfaz del proveedor. La pantalla nueva solo lee el estado; no crea ni borra instancias.

## Estado actual (2026-11-15)

- `WHATSAPP_PROVIDER=fake|lebytek` en el `.env`; con `lebytek` exige `LEBYTEK_API_URL`, `LEBYTEK_API_TOKEN` y `LEBYTEK_INSTANCE_ID` (`src/lib/config.ts`). En `rehearsal` se fuerza `fake`.
- Un solo adaptador real: `src/modules/notifications/providers/lebytek.ts`. Green API solo lo usa `alerta.sh` para los avisos del operador.
- No hay pantalla ni acción de consola: el `.env` se edita a mano. leslie, marisol y staging están en `fake`.
- El spec dice «Cita Ágil no provisiona instancias» (§8.1). Esta entrega lo mantiene: la instancia se crea en el panel del proveedor.

## Decisiones (usuario, 2026-11-15)

| Pregunta | Respuesta |
|---|---|
| ¿Quién conecta el número? | Los dos: el operador da de alta proveedor, instancia y token en la consola; el Propietario vincula el teléfono con un QR en la app y ve el estado. |
| ¿Qué proveedores? | Lebytek y Green API. Cada instalación usa uno. |
| ¿Quién ve la pantalla? | El Propietario, y solo si el plan incluye avisos de WhatsApp (Max, D-24). |

## 1. Variables del `.env`

| Variable | Valores | Cuándo |
|---|---|---|
| `WHATSAPP_PROVIDER` | `fake` · `lebytek` · `greenapi` | Siempre (ya existe; se agrega `greenapi`). |
| `LEBYTEK_API_URL`, `LEBYTEK_API_TOKEN`, `LEBYTEK_INSTANCE_ID` | como hoy | Con `lebytek`. |
| `GREENAPI_API_URL` | p. ej. `https://7103.api.greenapi.com` | Con `greenapi`. Cada instancia de Green API tiene su host. |
| `GREENAPI_ID_INSTANCE` | número de la instancia | Con `greenapi`. |
| `GREENAPI_API_TOKEN` | `apiTokenInstance` | Con `greenapi`. Secreto. |

- `parseEnv` exige las tres de Green API cuando el proveedor es `greenapi`, con el mismo mensaje de error que Lebytek. En `rehearsal` se sigue forzando `fake`.
- Las variables nuevas son **opcionales** en `.env.template` (comentadas). No cuentan como «variable obligatoria nueva»: la versión sigue siendo MENOR (1.2.0).

## 2. Adaptador de Green API

Archivo nuevo `src/modules/notifications/providers/greenapi.ts`, con la interfaz `WhatsAppProvider` actual.

- **Enviar:** `POST {url}/waInstance{id}/sendMessage/{token}` con `{ chatId: "<52 o 521 + 10 dígitos>@c.us", message }` → `200 { idMessage }` = `accepted` con `providerMessageId = idMessage`.
- **Estado de un mensaje:** `POST {url}/waInstance{id}/getMessage/{token}` con `{ chatId, idMessage }`; `statusMessage` `sent | delivered | read` → `sent`, `failed | noAccount` → `failed`, `pending` → `queued`, otro → `unknown`.
- **Errores:** `401/403` → `rejected AUTH`; cualquier otro código menor que 500 distinto de `200` (otros 4xx, salvo `429` y `466`) → `rejected VALIDATION`; `429` y `466` (cuota) → `throttled`; `5xx` o red → `transient`; tiempo agotado → `uncertain`.
- **Sin idempotencia.** Green API no tiene `Idempotency-Key`: reintentar un envío incierto puede duplicarlo. El adaptador declara `idempotent: false` y `send-reminder` **no reintenta solo** un `uncertain` de un proveedor no idempotente: lo deja en `UNCERTAIN` para conciliar a mano en Mensajes («confirmar enviado» / «reenviar como nuevo»). Tampoco reenvía solo un intento anterior de resultado desconocido (marca `UNCERTAIN`, también la que dejó otro proveedor, o un `SENDING` ya intentado sin resultado guardado porque el worker murió a media llamada). Lebytek (`idempotent: true`) sigue como hoy: reintenta con la misma clave dentro de 24 h (§8.1 consecuencia c).
- **Número de México:** con Lebytek se manda `52` + 10 dígitos (§8.1.1). Con Green API **se comprueba antes de enviar** (envío real en staging, 2026-11-18: `checkWhatsapp` dijo `existsWhatsapp: false` para `52` + 10 y `true` para `521` + 10, y el aviso quedó `ACCEPTED` sin entregarse). El adaptador llama a `POST …/checkWhatsapp/{token}` con `{ phoneNumber }` para `52` + 10 y, si no existe, para `521` + 10, y manda al que exista; si ninguno existe → `rejected INVALID_RECIPIENT`. Un fallo al comprobar es `transient` (aún no se mandó nada). Recuerda en memoria el prefijo que existe (≤ 500 números) y nunca uno ausente.

## 3. Conexión: estado y QR

La interfaz del proveedor suma una operación:

```ts
type ConnectionState =
  | { state: 'connected' }
  | { state: 'waiting_qr'; qr: { image: string; expiresAt: string | null } | null }
  | { state: 'starting' }
  | { state: 'error'; detail: string }
  | { state: 'unconfigured' }

interface WhatsAppProvider {
  // …send y getStatus como hoy
  readonly idempotent: boolean
  connection(): Promise<ConnectionState>
}
```

| Proveedor | Estado | QR |
|---|---|---|
| Green API | `GET {url}/waInstance{id}/getStateInstance/{token}`: `authorized` → `connected`; `notAuthorized` → `waiting_qr`; `starting` → `starting`; `blocked`, `yellowCard`, `sleepMode` → `error` | `GET {url}/waInstance{id}/qr/{token}` → `{ type: 'qrCode', message: <base64 PNG> }`; `alreadyLogged` → `connected` |
| Lebytek | `GET {LEBYTEK_API_URL}/instances/{id}`: `authorized` → `connected`; `waiting_qr`, `configuring` → `waiting_qr`; `provisioning` → `starting`; `failed`, `deleted` → `error` | `GET /instances/{id}/qr` → `{ qr, expiresAt }` (caduca en 20 s); `409 already authorized` → `connected` |
| Simulado | Siempre `connected`, con la marca «Simulado» en la pantalla | — |

- La llamada vive en servidor, fuera de transacciones, con el mismo tope de tiempo que los envíos (`WHATSAPP_HTTP_TIMEOUT_MS`). El token nunca llega al navegador; al navegador solo llega la imagen del QR (data URL).
- La imagen se valida antes de mandarla: PNG o data URL de imagen, ≤ 200 KB. Si no, `error`.

## 4. Pantalla Configuración → WhatsApp (Propietario, plan Max)

- Ruta `/configuracion/whatsapp`, entrada nueva en `config-items.ts` («WhatsApp» · «Número que manda los avisos»), solo si `areaOn(plan, 'whatsapp')`.
- Acción nueva `whatsapp.connect` (solo Propietario), revisada con `authorize` en la página y en la acción de refrescar.
- Contenido según el estado:
  - **Conectado:** «Conectado» en verde (success) y el proveedor («Lebytek» o «Green API»). Los avisos salen desde ese número.
  - **Esperando QR:** «Escanea este código con tu teléfono» y los pasos: WhatsApp → Dispositivos vinculados → Vincular un dispositivo. El QR grande y el botón «Actualizar código». La página se refresca sola cada 15 s mientras espera, y se detiene al conectar.
  - **Iniciando:** «Preparando tu número…» y refresco cada 15 s.
  - **Error:** el motivo en lenguaje llano (bloqueado, instancia borrada, token inválido) y «Avísale al equipo de Cita Ágil».
  - **Sin configurar** (proveedor `fake` en producción, o faltan variables): «Tu número de WhatsApp todavía no está dado de alta. Pídeselo al equipo de Cita Ágil». Sin QR.
  - **Simulado** (`rehearsal` o `dev`): «Modo de prueba: los avisos no salen por WhatsApp».
- Carga, error y contenido extenso se revisan renderizados en móvil y escritorio (D-25, CA-25).
- No hay botón para desvincular ni para cambiar de número en esta entrega: eso lo hace el operador en el panel del proveedor.

## 5. Consola: dar de alta el número

En la ficha de cada instalación, sección nueva **WhatsApp**:

- Muestra el proveedor y la instancia (nunca el token) leídos del `.env` (claves `WHATSAPP_PROVIDER`, `LEBYTEK_INSTANCE_ID`, `GREENAPI_ID_INSTANCE`, `GREENAPI_API_URL`; se suman a la lista cerrada de `envfile.mjs`), y el estado de conexión con `cli_web whatsapp status --json` (mismo patrón y mismo candado que `stats`).
- Formulario **Configurar WhatsApp**: proveedor (`Simulado`, `Lebytek`, `Green API`) y, según el proveedor, URL (con valor por defecto para Lebytek), instancia y token. Revisión antes de ejecutar (como las demás acciones): muestra proveedor e instancia, y el token enmascarado (`••••` + últimos 4).
- **Ejecutar** lanza `whatsapp-remote.sh <cliente>` como trabajo de consola. Los secretos van por la **entrada estándar** (`CLAVE=valor` por línea), nunca en los argumentos ni en variables del proceso que salgan en `ps`.
- El trabajo **no guarda los secretos**: su `datos.json` lleva solo proveedor e instancia, y «Reintentar con los mismos datos» no se ofrece en esta acción (hay que volver a escribir el token).

### `whatsapp-remote.sh`

1. Valida el cliente (`validar_cliente`); acepta además `staging`, porque la puerta de cierre configura staging (decisión del coordinador R12); cualquier otro nombre reservado se rechaza. Lee de stdin solo las claves permitidas para el proveedor elegido; rechaza cualquier otra y valores con saltos de línea, comillas o `$`.
2. Copia el `.env` a `.env.antes-whatsapp` (600) y escribe con `envset`: `WHATSAPP_PROVIDER` y las variables del proveedor. Al pasar a otro proveedor, borra las del anterior.
3. `docker compose --profile prod up -d --force-recreate web worker` y espera `/api/health` sano (mismo tope que `upgrade-remote`). Si no sana, restaura `.env.antes-whatsapp`, recrea otra vez y sale con 4.
4. Corre `cli whatsapp status --json` y lo deja en la bitácora (sin secretos). `RESULTADO: whatsapp <proveedor> · <estado>`; salida 0.
5. La bitácora nunca imprime el token; el script enmascara cualquier valor de `*_TOKEN` antes de escribir.

### CLI `whatsapp status`

`pnpm cli whatsapp status [--json]` imprime `{ provider, instance, state, detail }` usando `connection()`; no imprime el QR ni el token. Salida 0 con cualquier estado; 1 si la configuración es inválida.

## 6. Seguridad

- Tokens solo en el `.env` (600) y en memoria del proceso. Ni la consola, ni sus bitácoras, ni las alertas, ni el navegador del Propietario los ven.
- La consola sigue con token + `Origin` + `Host` (diseño de consola §6) y argumentos como arreglo.
- El QR es sensible (vincula el número): solo lo ve el Propietario con sesión, no se guarda en la base ni en archivos, y la página manda `Cache-Control: no-store`.

## 7. Fuera de alcance

- Crear, borrar o reiniciar instancias desde la app o la consola (sigue en el panel del proveedor).
- Desvincular el teléfono desde la app.
- Webhooks de entrega (seguimos con la consulta de estado de §8.1).
- Mensajes de cobro o de evento al cliente (siguen fuera de v1, §1.4).

## 8. Criterios de aceptación

1. Con `WHATSAPP_PROVIDER=greenapi` y sus tres variables, la app arranca; sin alguna, no arranca y el error nombra las variables.
2. Un aviso de cita sale por Green API y queda `SENT` tras consultar su estado (prueba con `fetch` simulado y, en la puerta, un envío real).
3. Un tiempo agotado con Green API deja el mensaje en `UNCERTAIN` sin reintento automático; con Lebytek se reintenta con la misma clave como hoy.
4. En Max, el Propietario ve Configuración → WhatsApp con el estado correcto para cada proveedor; esperando QR, ve el código y la página se refresca hasta conectar. Administrador y Vendedor no ven la entrada y la ruta les responde como prohibida. En Starter y Plus no existe.
5. Desde la consola, configurar Green API en una instalación escribe el `.env`, recrea `web` y `worker`, y la ficha muestra el proveedor, la instancia y el estado. El token no aparece en la bitácora, en `datos.json` ni en la página.
6. Si la app no sana tras el cambio, el script restaura el `.env` anterior y sale con 4.
7. Revisión renderizada de la pantalla en móvil y escritorio: conectado, esperando QR, error, sin configurar y simulado.
