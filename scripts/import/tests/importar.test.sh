#!/usr/bin/env bash
# importar.sh con dobles de ssh y scp: si la subida o la conexión fallan antes del paso remoto, borra la
# carpeta de la corrida en el VPS; si el paso remoto terminó (bien o con rechazos), no (diseño §1.1, §6).
set -euo pipefail
AQUI="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/csv"
echo 'clave' > "$tmp/csv/eventos.csv"; echo 'clave' > "$tmp/csv/abonos.csv"; echo '{}' > "$tmp/csv/mapa.json"
# Un CSV ajeno en la carpeta (p. ej. una copia de trabajo) no debe subirse al VPS.
echo 'x' > "$tmp/csv/borrador.csv"
export LLAMADAS="$tmp/llamadas"
cat > "$tmp/bin/ssh" <<'DOBLE'
#!/usr/bin/env bash
echo "ssh $*" >> "$LLAMADAS"
case "$2" in
  install*) exit "${SSH_INSTALL_RC:-0}" ;;
  *importar-remote.sh*) exit "${SSH_REMOTO_RC:-0}" ;;
esac
exit 0
DOBLE
cat > "$tmp/bin/scp" <<'DOBLE'
#!/usr/bin/env bash
echo "scp $*" >> "$LLAMADAS"
exit "${SCP_RC:-0}"
DOBLE
chmod +x "$tmp/bin/ssh" "$tmp/bin/scp"
export PATH="$tmp/bin:$PATH"
importar() { : > "$LLAMADAS"; set +e; bash "$AQUI/importar.sh" "$@" > /dev/null 2> "$tmp/err"; rc=$?; set -e; }
borro() { grep -qE '^ssh h1 rm -rf /root/importaciones/demo/[0-9]{8}T[0-9]{6}Z$' "$LLAMADAS"; }
no() { if "$@"; then echo "debió fallar: $*"; exit 1; fi; }

# 1. Termina con rechazos (3): el paso remoto ya borró; no hay un segundo borrado.
SSH_REMOTO_RC=3 importar demo "$tmp/csv" --dry-run --operator 'Ana Operadora' --host h1
[[ $rc == 3 ]]
grep -qE "^ssh h1 bash /opt/citaagil/ops/scripts/ops/importar-remote.sh demo [0-9]{8}T[0-9]{6}Z dry-run Ana\\\\ Operadora$" "$LLAMADAS"
no borro
# Solo se suben los CSV canónicos que existen y el mapa, en ese orden.
grep -qxE "scp -q $tmp/csv/eventos.csv $tmp/csv/abonos.csv $tmp/csv/mapa.json h1:/root/importaciones/demo/[0-9]{8}T[0-9]{6}Z/" "$LLAMADAS"
no grep -q borrador "$LLAMADAS"

# 2. Falla scp: se borra la carpeta remota y no se llama al paso remoto.
SCP_RC=1 importar demo "$tmp/csv" --apply --operator op --host h1
[[ $rc == 1 ]]
borro
no grep -q importar-remote.sh "$LLAMADAS"

# 3. Falla crear la carpeta: también se intenta borrar (pudo quedar a medias).
SSH_INSTALL_RC=1 importar demo "$tmp/csv" --apply --operator op --host h1
[[ $rc == 1 ]]
borro

# 4. La conexión se cae en el paso remoto (255): no se sabe si corrió; se intenta borrar.
SSH_REMOTO_RC=255 importar demo "$tmp/csv" --dry-run --operator op --host h1
[[ $rc == 255 ]]
borro

# 5. Argumentos inválidos: no se conecta a nada.
importar 'Demo!' "$tmp/csv" --dry-run --operator op --host h1
[[ $rc == 2 && ! -s "$LLAMADAS" ]]
importar demo "$tmp/csv" --dry-run --host h1
[[ $rc == 2 && ! -s "$LLAMADAS" ]]
