#!/usr/bin/env bash
# whatsapp-remote.sh con dobles de docker y curl: escribe el .env, recrea web y worker, deja el estado en
# la bitácora y nunca imprime el token; datos raros no tocan nada; si no sana, vuelve al .env y sale 4
# (diseño whatsapp-conexion §5, CA 5 y 6).
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/ops/lib" "$tmp/bin" "$tmp/srv"
cp "$OPS/whatsapp-remote.sh" "$tmp/ops/"
cp "$OPS/lib/comun.sh" "$OPS/lib/alta.sh" "$tmp/ops/lib/"
# shellcheck disable=SC2016 # $1 y $ALERTA_ARCHIVO son del doble, no de esta prueba
printf '#!/usr/bin/env bash\necho "$1" >> "$ALERTA_ARCHIVO"\n' > "$tmp/ops/alerta.sh"
export CITAAGIL_ROOT="$tmp/srv" CITAAGIL_EXTRA="$tmp/staging" CITAAGIL_ESTADO="$tmp/estado"
export LLAMADAS="$tmp/llamadas" ALERTA_ARCHIVO="$tmp/alertas" WHATSAPP_ESPERA=0
D="$CITAAGIL_ROOT/salonpedro"

# Doble de docker: anota los argumentos; `exec … whatsapp status --json` responde con el estado de
# ESTADO_FALSO. Doble de curl: /api/health sano con la versión del .env, salvo con SALUD_MALA=1.
cat > "$tmp/bin/docker" <<'DOBLE'
#!/usr/bin/env bash
echo "docker $*" >> "$LLAMADAS"
case " $* " in
  *" whatsapp status --json "*)
    echo '{"level":30,"msg":"arranque"}'
    printf '{"v":1,"provider":"%s","instance":"7103","state":"%s","detail":null}\n' \
      "$(grep -E '^WHATSAPP_PROVIDER=' .env | cut -d= -f2-)" "${ESTADO_FALSO:-waiting_qr}" ;;
esac
exit 0
DOBLE
cat > "$tmp/bin/curl" <<'DOBLE'
#!/usr/bin/env bash
[[ "${SALUD_MALA:-}" == 1 ]] && { echo '{"status":"down","db":"error"}'; exit 0; }
printf '{"status":"ok","version":"%s","db":"ok"}\n' "$(grep -E '^APP_VERSION=' .env | cut -d= -f2-)"
DOBLE
chmod +x "$tmp/bin/docker" "$tmp/bin/curl" "$tmp/ops/alerta.sh"
export PATH="$tmp/bin:$PATH"

TOK='tok-prueba-9f3a|x&y/1234'
NL=$'\n' CR=$'\r'
fresca() {
  rm -rf "$D"; mkdir -p "$D"
  printf 'APP_URL=https://salonpedro.com\nWEB_PORT=3101\nAPP_VERSION=1.2.3\nWHATSAPP_PROVIDER=fake\n' > "$D/.env"
  chmod 600 "$D/.env"
}
wa() { # entrada cliente… → rc, out (stdout y stderr juntos)
  local entrada="$1"; shift
  : > "$LLAMADAS"
  set +e; out="$(printf '%s' "$entrada" | bash "$tmp/ops/whatsapp-remote.sh" "$@" 2>&1)"; rc=$?; set -e
}
no() { if "$@"; then echo "debió fallar: $*"; exit 1; fi; }
recreaciones() { grep -c '^docker compose --profile prod up -d --force-recreate web worker$' "$LLAMADAS" || true; }
sin_token() { [[ "$out" != *"$TOK"* && "$out" != *"tok-prueba"* ]] || { echo "el token salió en la salida"; exit 1; }; }
modo() { stat -c %a "$1"; }
GREEN="WHATSAPP_PROVIDER=greenapi
GREENAPI_API_URL=https://7103.api.greenapi.com
GREENAPI_ID_INSTANCE=7103000001
GREENAPI_API_TOKEN=$TOK
"

# 1. Green API: escribe el .env (600), respalda el anterior (600), recrea una vez y deja el estado.
fresca; cp "$D/.env" "$tmp/env-antes"
wa "$GREEN" salonpedro
[[ $rc == 0 ]] || { echo "$out"; exit 1; }
[[ "$(tail -n 1 <<< "$out")" == 'RESULTADO: whatsapp greenapi · waiting_qr' ]]
grep -qx 'WHATSAPP_PROVIDER=greenapi' "$D/.env"
grep -qx 'GREENAPI_API_URL=https://7103.api.greenapi.com' "$D/.env"
grep -qx 'GREENAPI_ID_INSTANCE=7103000001' "$D/.env"
grep -qxF "GREENAPI_API_TOKEN=$TOK" "$D/.env"            # `|`, `&` y `/` pasan tal cual por envset
[[ "$(grep -c '^WHATSAPP_PROVIDER=' "$D/.env")" == 1 ]]
[[ "$(modo "$D/.env")" == 600 && "$(modo "$D/.env.antes-whatsapp")" == 600 ]]
cmp -s "$D/.env.antes-whatsapp" "$tmp/env-antes"
[[ "$(recreaciones)" == 1 ]]
grep -q 'exec -T web node --import tsx src/cli/index.ts whatsapp status --json' "$LLAMADAS"
[[ "$out" == *'"state":"waiting_qr"'* ]]                 # el JSON del estado queda en la bitácora
[[ "$out" == *'GREENAPI_API_TOKEN=••••1234'* ]]          # enmascarado: últimos 4
sin_token

# 2. Pasar a Lebytek borra las variables de Green API.
wa "WHATSAPP_PROVIDER=lebytek
LEBYTEK_API_URL=https://api.lebytek.com/api/v1
LEBYTEK_INSTANCE_ID=inst_salon-1
LEBYTEK_API_TOKEN=$TOK" salonpedro                       # sin salto final: la última línea también cuenta
[[ $rc == 0 && "$(tail -n 1 <<< "$out")" == 'RESULTADO: whatsapp lebytek · waiting_qr' ]]
grep -qx 'LEBYTEK_INSTANCE_ID=inst_salon-1' "$D/.env" && grep -qxF "LEBYTEK_API_TOKEN=$TOK" "$D/.env"
no grep -q '^GREENAPI_' "$D/.env"
grep -qxF "GREENAPI_API_TOKEN=$TOK" "$D/.env.antes-whatsapp"   # el respaldo es el .env de justo antes
sin_token

# 3. Simulado: solo WHATSAPP_PROVIDER=fake; las del proveedor anterior se van.
ESTADO_FALSO=connected wa $'WHATSAPP_PROVIDER=fake\n' salonpedro
[[ $rc == 0 && "$(tail -n 1 <<< "$out")" == 'RESULTADO: whatsapp fake · connected' ]]
grep -qx 'WHATSAPP_PROVIDER=fake' "$D/.env"
no grep -qE '^(LEBYTEK|GREENAPI)_' "$D/.env"
grep -qx 'APP_URL=https://salonpedro.com' "$D/.env"

# 4. Datos inválidos: salida 2, el .env no cambia, no se recrea nada y el token no sale en el motivo.
fresca; cp "$D/.env" "$tmp/env-antes"
malos=(
  "${GREEN}APP_URL=https://otro.com"$'\n'                          # clave de más
  "${GREEN}LEBYTEK_API_URL=https://api.lebytek.com/api/v1"$'\n'    # clave de otro proveedor
  "${GREEN}GREENAPI_API_TOKEN=$TOK"$'\n'                           # clave repetida
  "${GREEN/7103000001/7103 0001}"                                  # espacio
  "${GREEN/7103000001/\"7103000001\"}"                             # comillas
  "${GREEN/7103000001/\'7103000001\'}"
  "${GREEN/"$TOK"/tok-prueba-\$HOME-1234}"                           # $
  "${GREEN/"$TOK"/tok-prueba-\`id\`-1234}"                           # comilla invertida
  "${GREEN/"$TOK"/tok-prueba-${CR}-1234}"                            # retorno de carro
  "${GREEN/7103000001/inst-1}"                                     # Green API: solo dígitos
  "${GREEN/https:\/\/7103/http://7103}"                            # sin https
  "${GREEN/"$TOK"/corto}"                                            # token de menos de 8
  "${GREEN/"$TOK"/$(printf 't%.0s' {1..257})}"                       # token de más de 256
  "${GREEN/"GREENAPI_API_TOKEN=$TOK$NL"/}"                         # falta el token
  $'WHATSAPP_PROVIDER=twilio\n'                                    # proveedor desconocido
  "${GREEN/"WHATSAPP_PROVIDER=greenapi$NL"/}"                      # sin proveedor
  "$TOK"$'\n'                                                      # línea sin CLAVE=
  ""                                                               # nada
)
for m in "${malos[@]}"; do
  wa "$m" salonpedro
  [[ $rc == 2 ]] || { echo "rc $rc con: $m"; echo "$out"; exit 1; }
  [[ "$(tail -n 1 <<< "$out")" == 'RESULTADO: sin cambios ('* ]]
  sin_token
  [[ "$(recreaciones)" == 0 ]]
  cmp -s "$D/.env" "$tmp/env-antes"
done
[[ ! -e "$D/.env.antes-whatsapp" ]]

# 5. Uso y cliente: sin argumentos o nombre inválido o reservado → 2; inexistente → 3. Sin tocar nada.
wa "$GREEN"; [[ $rc == 2 ]]
wa "$GREEN" salonpedro otro; [[ $rc == 2 ]]
wa "$GREEN" '../salonpedro'; [[ $rc == 2 ]]; sin_token
wa "$GREEN" staging2; [[ $rc == 2 ]]
wa "$GREEN" nadie; [[ $rc == 3 ]]; sin_token
wa "$GREEN" staging; [[ $rc == 3 ]]                       # staging sin carpeta: no existe
[[ "$(recreaciones)" == 0 ]]; cmp -s "$D/.env" "$tmp/env-antes"

# 5b. staging (fuera de $CITAAGIL_ROOT) sí se configura: la puerta de la entrega la usa.
mkdir -p "$CITAAGIL_EXTRA"
printf 'APP_URL=https://staging.citaagil.com\nWEB_PORT=3040\nAPP_VERSION=main-abc1234\n' > "$CITAAGIL_EXTRA/.env"
wa "$GREEN" staging
[[ $rc == 0 && "$(tail -n 1 <<< "$out")" == 'RESULTADO: whatsapp greenapi · waiting_qr' ]]
grep -qx 'GREENAPI_ID_INSTANCE=7103000001' "$CITAAGIL_EXTRA/.env"
sin_token

# 6. Otra operación con el candado de la instalación: 3, sin cambios.
exec 7>"$D/.ops.lock"; flock -n 7
wa "$GREEN" salonpedro; [[ $rc == 3 && "$out" == *'otra operación'* ]]
exec 7>&-
cmp -s "$D/.env" "$tmp/env-antes"

# 7. No sana: vuelve al .env anterior, recrea otra vez, avisa y sale 4. El token tampoco sale aquí.
SALUD_MALA=1 wa "$GREEN" salonpedro
[[ $rc == 4 && "$(tail -n 1 <<< "$out")" == 'RESULTADO: no sanó con WhatsApp greenapi; de vuelta en el .env anterior' ]]
cmp -s "$D/.env" "$tmp/env-antes"
[[ "$(modo "$D/.env")" == 600 ]]
[[ "$(recreaciones)" == 2 ]]
no grep -q 'whatsapp status' "$LLAMADAS"
grep -q 'FALLA whatsapp salonpedro' "$ALERTA_ARCHIVO"
sin_token; no grep -qF "$TOK" "$ALERTA_ARCHIVO"
echo ok
