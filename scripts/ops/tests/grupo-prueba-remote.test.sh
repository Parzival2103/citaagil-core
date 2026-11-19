#!/usr/bin/env bash
# grupo-prueba-remote.sh con doble de docker: corre `whatsapp group-test` en el web, no toca el .env ni
# recrea contenedores, deja el resultado en la última línea y nunca imprime un token (avisos-del-sistema §7).
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/ops/lib" "$tmp/bin" "$tmp/srv"
cp "$OPS/grupo-prueba-remote.sh" "$tmp/ops/"
cp "$OPS/lib/comun.sh" "$OPS/lib/alta.sh" "$tmp/ops/lib/"
export CITAAGIL_ROOT="$tmp/srv" CITAAGIL_EXTRA="$tmp/staging" CITAAGIL_ESTADO="$tmp/estado"
export LLAMADAS="$tmp/llamadas"
D="$CITAAGIL_ROOT/salonpedro"
TOK='tok-prueba-9f3a|x&y/1234'

# Doble de docker: anota los argumentos; `exec … whatsapp group-test` responde según CLI_FALSO
# (aceptado, rechazado, singrupo, ocupado, roto) e imprime el token del .env para probar el enmascarado.
cat > "$tmp/bin/docker" <<'DOBLE'
#!/usr/bin/env bash
echo "docker $*" >> "$LLAMADAS"
case " $* " in
  *" whatsapp group-test "*)
    echo '{"level":30,"msg":"arranque"}'
    case "${CLI_FALSO:-aceptado}" in
      aceptado) echo accepted; exit 0 ;;
      rechazado) echo "rejected INVALID_RECIPIENT: no existe el grupo (token $(grep -E '^GREENAPI_API_TOKEN=' .env | cut -d= -f2-))"; exit 1 ;;
      singrupo) echo 'Sin grupo configurado'; exit 1 ;;
      roto) echo 'Configuración inválida: x'; exit 1 ;;
      caido) echo 'service "web" is not running'; exit 1 ;;
      ocupado) exit 125 ;;
    esac ;;
esac
exit 0
DOBLE
chmod +x "$tmp/bin/docker"
export PATH="$tmp/bin:$PATH"

NL=$'\n'
fresca() {
  rm -rf "$D"; mkdir -p "$D"
  printf 'APP_URL=https://salonpedro.com\nWEB_PORT=3101\nAPP_VERSION=1.2.3\nWHATSAPP_PROVIDER=greenapi\nGREENAPI_API_TOKEN=%s\nWHATSAPP_GROUP_ID=120363430624584328@g.us\n' "$TOK" > "$D/.env"
  chmod 600 "$D/.env"
}
gp() { # cliente… → rc, out (stdout y stderr juntos)
  : > "$LLAMADAS"
  set +e; out="$(bash "$tmp/ops/grupo-prueba-remote.sh" "$@" 2>&1)"; rc=$?; set -e
}
no() { if "$@"; then echo "debió fallar: $*"; exit 1; fi; }
sin_token() { [[ "$out" != *"$TOK"* && "$out" != *"tok-prueba"* ]] || { echo "el token salió en la salida"; exit 1; }; }
ultima() { tail -n 1 <<< "$out"; }

# 1. Aceptado: sale 0, corre el comando del CLI en el web, no recrea nada y no cambia el .env.
fresca; cp "$D/.env" "$tmp/env-antes"
gp salonpedro
[[ $rc == 0 ]] || { echo "rc $rc: $out"; exit 1; }
[[ "$(ultima)" == 'RESULTADO: aceptado: el mensaje de prueba salió al grupo' ]]
grep -q 'exec -T web node --import tsx src/cli/index.ts whatsapp group-test' "$LLAMADAS"
no grep -q 'force-recreate' "$LLAMADAS"
no grep -qE ' (up|down|restart|stop) ' "$LLAMADAS"
cmp -s "$D/.env" "$tmp/env-antes"
[[ ! -e "$D/.env.antes-whatsapp" ]]
[[ "$out" == *accepted* ]]
sin_token

# 2. Rechazado: sale 1, la última línea trae el motivo y el token del .env no sale en la bitácora.
CLI_FALSO=rechazado gp salonpedro
[[ $rc == 1 ]] || { echo "rc $rc: $out"; exit 1; }
[[ "$(ultima)" == 'RESULTADO: rechazado (rejected INVALID_RECIPIENT: no existe el grupo (token ••••))' ]] || { echo "$out"; exit 1; }
sin_token
cmp -s "$D/.env" "$tmp/env-antes"

# 3. Sin grupo configurado: sale 1 con ese motivo.
CLI_FALSO=singrupo gp salonpedro
[[ $rc == 1 && "$(ultima)" == 'RESULTADO: sin grupo configurado' ]] || { echo "rc $rc: $out"; exit 1; }

# 3b. El CLI falla por otra cosa (configuración inválida, web caído): sale 1 con el motivo.
CLI_FALSO=roto gp salonpedro
[[ $rc == 1 && "$(ultima)" == 'RESULTADO: rechazado (Configuración inválida: x)' ]] || { echo "rc $rc: $out"; exit 1; }
CLI_FALSO=ocupado gp salonpedro
[[ $rc == 1 && "$(ultima)" == 'RESULTADO: no se pudo enviar (código 125)' ]] || { echo "rc $rc: $out"; exit 1; }

# 4. Uso y cliente: sin argumentos, de más, inválido o reservado → 2; inexistente → 3. Sin correr el CLI.
gp; [[ $rc == 2 && "$(ultima)" == 'RESULTADO: sin cambios (uso)' ]]
gp salonpedro otro; [[ $rc == 2 ]]
gp '../salonpedro'; [[ $rc == 2 ]]
gp staging2; [[ $rc == 2 ]]
gp nadie; [[ $rc == 3 && "$(ultima)" == 'RESULTADO: sin cambios (no existe la instalación nadie)' ]]
gp staging; [[ $rc == 3 ]]                                # staging sin carpeta: no existe
no grep -q 'group-test' "$LLAMADAS"

# 4b. staging (fuera de $CITAAGIL_ROOT) también se prueba.
mkdir -p "$CITAAGIL_EXTRA"
printf 'APP_URL=https://staging.citaagil.com\nWEB_PORT=3040\nAPP_VERSION=main-abc1234\n' > "$CITAAGIL_EXTRA/.env"
gp staging
[[ $rc == 0 && "$(ultima)" == 'RESULTADO: aceptado: el mensaje de prueba salió al grupo' ]] || { echo "rc $rc: $out"; exit 1; }

# 5. Otra operación con el candado de la instalación: 3, sin correr el CLI.
exec 7>"$D/.ops.lock"; flock -n 7
gp salonpedro
[[ $rc == 3 && "$out" == *'otra operación'* && "$(ultima)" == 'RESULTADO: sin cambios (otra operación en curso en salonpedro)' ]] || { echo "rc $rc: $out"; exit 1; }
no grep -q 'group-test' "$LLAMADAS"
exec 7>&-

# 6. Otro comando del CLI ocupa la instalación (cli_web sale 75 tras esperar el candado): 3.
exec 8>"$CITAAGIL_ESTADO/.cli-$(basename "$D").lock"; flock -n 8
CLI_ESPERA=1 gp salonpedro
[[ $rc == 3 && "$(ultima)" == RESULTADO:\ sin\ cambios\ \(otro\ comando\ del\ CLI* ]] || { echo "rc $rc: $out"; exit 1; }
exec 8>&-
echo ok
