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

# 8. Modo «solo grupo» (avisos-del-sistema §7): la entrada trae solo WHATSAPP_GROUP_ID. No toca al proveedor.
GRUPO=120363430624584328@g.us
con_green() { # .env de una instalación con Green API ya configurado (y, a veces, un grupo previo)
  fresca
  printf 'WHATSAPP_PROVIDER=greenapi\nGREENAPI_API_URL=https://7103.api.greenapi.com\nGREENAPI_ID_INSTANCE=7103000001\nGREENAPI_API_TOKEN=%s\n' "$TOK" > "$D/.env.tmp"
  grep -v '^WHATSAPP_PROVIDER=fake$' "$D/.env" > "$D/.env.base"; cat "$D/.env.base" "$D/.env.tmp" > "$D/.env"; rm -f "$D/.env.base" "$D/.env.tmp"
  chmod 600 "$D/.env"
}

# 8.1 Guardar: sale 0, el grupo queda en el .env y el proveedor, la instancia y el token siguen intactos.
con_green; cp "$D/.env" "$tmp/env-antes"
wa "WHATSAPP_GROUP_ID=$GRUPO" salonpedro
[[ $rc == 0 ]] || { echo "$out"; exit 1; }
[[ "$(tail -n 1 <<< "$out")" == "RESULTADO: grupo $GRUPO · whatsapp waiting_qr" ]]
grep -qx "WHATSAPP_GROUP_ID=$GRUPO" "$D/.env"
[[ "$(grep -c '^WHATSAPP_GROUP_ID=' "$D/.env")" == 1 ]]
grep -qx 'WHATSAPP_PROVIDER=greenapi' "$D/.env"
grep -qx 'GREENAPI_API_URL=https://7103.api.greenapi.com' "$D/.env"
grep -qx 'GREENAPI_ID_INSTANCE=7103000001' "$D/.env"
grep -qxF "GREENAPI_API_TOKEN=$TOK" "$D/.env"
# El .env nuevo es el anterior más la línea del grupo, y el anterior quedó respaldado.
diff <(grep -v '^WHATSAPP_GROUP_ID=' "$D/.env") "$tmp/env-antes"
cmp -s "$D/.env.antes-whatsapp" "$tmp/env-antes"
[[ "$(modo "$D/.env")" == 600 && "$(modo "$D/.env.antes-whatsapp")" == 600 ]]
[[ "$(recreaciones)" == 1 ]]
grep -q 'exec -T web node --import tsx src/cli/index.ts whatsapp status --json' "$LLAMADAS"
# 8.7 La bitácora trae el id del grupo y jamás un token (ni el de Green API que sigue en el .env).
[[ "$out" == *"WHATSAPP_GROUP_ID=$GRUPO"* ]]
sin_token
# Cambiar el grupo reemplaza la línea, sin duplicarla.
wa "WHATSAPP_GROUP_ID=120363999999999999-1600000000@g.us" salonpedro
[[ $rc == 0 && "$(tail -n 1 <<< "$out")" == 'RESULTADO: grupo 120363999999999999-1600000000@g.us · whatsapp waiting_qr' ]]
[[ "$(grep -c '^WHATSAPP_GROUP_ID=' "$D/.env")" == 1 ]]
grep -qx 'WHATSAPP_GROUP_ID=120363999999999999-1600000000@g.us' "$D/.env"
grep -qxF "GREENAPI_API_TOKEN=$TOK" "$D/.env"
sin_token

# 8.2 Quitar: WHATSAPP_GROUP_ID=- borra la línea y deja lo demás.
con_green; printf 'WHATSAPP_GROUP_ID=%s\n' "$GRUPO" >> "$D/.env"
wa $'WHATSAPP_GROUP_ID=-\n' salonpedro
[[ $rc == 0 ]] || { echo "$out"; exit 1; }
[[ "$(tail -n 1 <<< "$out")" == 'RESULTADO: grupo quitado · whatsapp waiting_qr' ]]
no grep -q '^WHATSAPP_GROUP_ID' "$D/.env"
grep -qx 'WHATSAPP_PROVIDER=greenapi' "$D/.env"
grep -qxF "GREENAPI_API_TOKEN=$TOK" "$D/.env"
[[ "$(recreaciones)" == 1 ]]
sin_token
# Quitar un grupo que no estaba también sale bien.
wa 'WHATSAPP_GROUP_ID=-' salonpedro
[[ $rc == 0 && "$(tail -n 1 <<< "$out")" == 'RESULTADO: grupo quitado · whatsapp waiting_qr' ]]

# 8.3 Formato inválido: sale 2 sin tocar el .env ni recrear nada.
con_green; cp "$D/.env" "$tmp/env-antes"
malos=(
  "WHATSAPP_GROUP_ID=123@c.us"$'\n'                         # chat individual, no grupo
  "WHATSAPP_GROUP_ID=abc"$'\n'
  "WHATSAPP_GROUP_ID=12345@g.us"$'\n'                       # menos de 8 dígitos
  "WHATSAPP_GROUP_ID=1203634306@G.US"$'\n'                  # mayúsculas
  "WHATSAPP_GROUP_ID=@g.us"$'\n'
  "WHATSAPP_GROUP_ID=1203634306@g.us-1"$'\n'
  "WHATSAPP_GROUP_ID=1203634306-@g.us"$'\n'
  "WHATSAPP_GROUP_ID=1203634306 @g.us"$'\n'                 # espacio
  "WHATSAPP_GROUP_ID=\"1203634306@g.us\""$'\n'              # comillas
  "WHATSAPP_GROUP_ID='1203634306@g.us'"$'\n'
  "WHATSAPP_GROUP_ID=1203634306@g.us\$HOME"$'\n'
  "WHATSAPP_GROUP_ID=--"$'\n'
  "WHATSAPP_GROUP_ID="$'\n'                                 # vacío
  "WHATSAPP_GROUP_ID=$GRUPO"$'\n'"WHATSAPP_GROUP_ID=$GRUPO"$'\n'   # repetida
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

# 8.4 Con Lebytek en el .env: sale 2, sin tocar nada. Quitar el grupo sí se permite.
fresca
printf 'WHATSAPP_PROVIDER=lebytek\nLEBYTEK_API_URL=https://api.lebytek.com/api/v1\nLEBYTEK_INSTANCE_ID=inst_salon-1\nLEBYTEK_API_TOKEN=%s\n' "$TOK" > "$D/.env.tmp"
grep -v '^WHATSAPP_PROVIDER=fake$' "$D/.env" > "$D/.env.base"; cat "$D/.env.base" "$D/.env.tmp" > "$D/.env"; rm -f "$D/.env.base" "$D/.env.tmp"
cp "$D/.env" "$tmp/env-antes"
wa "WHATSAPP_GROUP_ID=$GRUPO" salonpedro
[[ $rc == 2 && "$out" == *'los grupos solo funcionan con Green API'* ]] || { echo "rc $rc: $out"; exit 1; }
[[ "$(tail -n 1 <<< "$out")" == 'RESULTADO: sin cambios ('* ]]
sin_token
[[ "$(recreaciones)" == 0 ]]
cmp -s "$D/.env" "$tmp/env-antes"
[[ ! -e "$D/.env.antes-whatsapp" ]]
wa 'WHATSAPP_GROUP_ID=-' salonpedro
[[ $rc == 0 && "$(tail -n 1 <<< "$out")" == 'RESULTADO: grupo quitado · whatsapp waiting_qr' ]]
grep -qx 'WHATSAPP_PROVIDER=lebytek' "$D/.env"

# 8.5 Mezclar el grupo con otras claves, en cualquier orden: sale 2 («el grupo se guarda solo»).
con_green; cp "$D/.env" "$tmp/env-antes"
mezclas=(
  "${GREEN}WHATSAPP_GROUP_ID=$GRUPO"$'\n'
  "WHATSAPP_GROUP_ID=$GRUPO"$'\n'"WHATSAPP_PROVIDER=fake"$'\n'
  "WHATSAPP_GROUP_ID=$GRUPO"$'\n'"GREENAPI_API_URL=https://7103.api.greenapi.com"$'\n'
  "WHATSAPP_GROUP_ID=-"$'\n'"WHATSAPP_PROVIDER=greenapi"$'\n'
)
for m in "${mezclas[@]}"; do
  wa "$m" salonpedro
  [[ $rc == 2 && "$out" == *'el grupo se guarda solo'* ]] || { echo "rc $rc con: $m"; echo "$out"; exit 1; }
  sin_token
  [[ "$(recreaciones)" == 0 ]]
  cmp -s "$D/.env" "$tmp/env-antes"
done
# Sin el grupo, el modo de siempre sigue exigiendo el proveedor.
wa $'GREENAPI_API_URL=https://7103.api.greenapi.com\n' salonpedro; [[ $rc == 2 && "$out" == *'falta WHATSAPP_PROVIDER'* ]]

# 8.6 Si no sana: vuelve al .env anterior (sin grupo), recrea otra vez, avisa y sale 4.
con_green; cp "$D/.env" "$tmp/env-antes"
SALUD_MALA=1 wa "WHATSAPP_GROUP_ID=$GRUPO" salonpedro
[[ $rc == 4 ]] || { echo "rc $rc: $out"; exit 1; }
[[ "$(tail -n 1 <<< "$out")" == 'RESULTADO: no sanó con el grupo '* && "$(tail -n 1 <<< "$out")" == *'de vuelta en el .env anterior' ]] || { echo "$out"; exit 1; }
cmp -s "$D/.env" "$tmp/env-antes"
no grep -q '^WHATSAPP_GROUP_ID' "$D/.env"
[[ "$(modo "$D/.env")" == 600 ]]
[[ "$(recreaciones)" == 2 ]]
no grep -q 'whatsapp status' "$LLAMADAS"
grep -q 'FALLA whatsapp salonpedro' "$ALERTA_ARCHIVO"
sin_token; no grep -qF "$TOK" "$ALERTA_ARCHIVO"

# 8.8 Con el candado ocupado: 3, sin cambios. Cliente inexistente: 3.
con_green; cp "$D/.env" "$tmp/env-antes"
exec 7>"$D/.ops.lock"; flock -n 7
wa "WHATSAPP_GROUP_ID=$GRUPO" salonpedro; [[ $rc == 3 && "$out" == *'otra operación'* ]]
exec 7>&-
cmp -s "$D/.env" "$tmp/env-antes"
wa "WHATSAPP_GROUP_ID=$GRUPO" nadie; [[ $rc == 3 ]]
echo ok
