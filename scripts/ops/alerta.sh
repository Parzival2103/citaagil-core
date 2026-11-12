#!/usr/bin/env bash
# Única vía de alerta del operador: WhatsApp por Green API (diseño V9 §3).
# Uso: alerta.sh "texto"   ·   Con ALERTA_ARCHIVO=<ruta> escribe ahí en lugar de enviar (pruebas).
#      Con ALERTA_QUIEN=<instalación · dominio>, la cabecera nombra la instalación.
set -uo pipefail
# Avisos de una verificación: la instalación y su dominio en la cabecera (parche 2026-11-08).
TEXTO="[Cita Ágil${ALERTA_QUIEN:+ · $ALERTA_QUIEN}] $1"
if [[ -n "${ALERTA_ARCHIVO:-}" ]]; then
  printf '%s\t%s\n' "$(date -u +%FT%TZ)" "$TEXTO" >> "$ALERTA_ARCHIVO"; exit 0
fi
CONF="${ALERTA_CONF:-/etc/citaagil/alertas.env}"
[[ -r "$CONF" ]] || { echo "alerta.sh: no se puede leer $CONF" >&2; exit 1; }
set -a; # shellcheck source=/dev/null
. "$CONF"; set +a
json_texto="$(printf '%s' "$TEXTO" | sed 's/\\/\\\\/g; s/"/\\"/g')"
body="$(printf '{"chatId":"%s","message":"%s"}' "$ALERTA_CHAT_ID" "$json_texto")"
url="$GREEN_API_URL/waInstance$GREEN_API_INSTANCE/sendMessage/$GREEN_API_TOKEN"
for espera in 5 30 120 0; do
  if curl -fsS --max-time 20 -H 'Content-Type: application/json' -d "$body" "$url" >/dev/null; then exit 0; fi
  (( espera > 0 )) && sleep "$espera"
done
mkdir -p /var/log/citaagil
printf '%s\tNO ENVIADA\t%s\n' "$(date -u +%FT%TZ)" "$TEXTO" >> /var/log/citaagil/alertas.log
exit 1
