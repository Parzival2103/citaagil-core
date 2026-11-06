#!/usr/bin/env bash
# alta-cliente.sh y dominio-cliente.sh: --dry-run no sube scripts al VPS, y la subida solo sale de main sin
# cambios e igual a origin/main (si no, sale 2 sin tocar ssh). Con ssh, curl, subir-ops.sh y versiones.sh falsos.
# Sin `set -e` ni dependencias de bash 4: también se corre en el bash 3.2 de macOS (BASH_MAC=/bin/bash).
# shellcheck disable=SC2016 # los $ de los dobles (ssh, curl, subir-ops) son suyos, no de esta prueba
set -uo pipefail
command -v git > /dev/null || { echo "sin git: se omite"; exit 0; }
OPS="$(cd "$(dirname "$0")/.." && pwd)"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
B="${BASH_MAC:-bash}"
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_AUTHOR_NAME=prueba GIT_AUTHOR_EMAIL=p@ejemplo.com \
  GIT_COMMITTER_NAME=prueba GIT_COMMITTER_EMAIL=p@ejemplo.com T
falla() { echo "FALLA: $*"; [[ -n "${out:-}" ]] && echo "$out"; exit 1; }

# Repo de prueba con los dos scripts de la Mac, lib/subida.sh y dobles de subir-ops.sh y versiones.sh.
R="$T/repo"; mkdir -p "$R/scripts/ops/lib" "$T/bin"
cp "$OPS/alta-cliente.sh" "$OPS/dominio-cliente.sh" "$R/scripts/ops/"
cp "$OPS/lib/subida.sh" "$R/scripts/ops/lib/"
printf '#!/bin/sh\necho "subir $*" >> "$T/subir.log"\n' > "$R/scripts/ops/subir-ops.sh"
printf '#!/bin/sh\nexit 0\n' > "$R/scripts/ops/versiones.sh"
chmod +x "$R/scripts/ops/"*.sh
printf '#!/bin/sh\ncat > /dev/null\nprintf "%%s\\n" "$2" >> "$T/ssh.log"\necho "RESULTADO: listo"\n' > "$T/bin/ssh"
printf '#!/bin/sh\necho "{\\"status\\":\\"ok\\",\\"db\\":\\"ok\\",\\"version\\":\\"1.2.3\\"}"\n' > "$T/bin/curl"
chmod +x "$T/bin/"*
PATH="$T/bin:$PATH"
git init -q --bare "$T/origen.git"
{ git -C "$R" init -q && git -C "$R" checkout -q -B main && git -C "$R" add -A && git -C "$R" commit -qm base &&
  git -C "$R" remote add origin "$T/origen.git" && git -C "$R" push -q origin main; } || falla "no se pudo preparar el repo"

corre() { # script args… → rc, out; limpia las bitácoras de los dobles
  : > "$T/ssh.log"; : > "$T/subir.log"
  out="$("$B" "$R/scripts/ops/$1" "${@:2}" < /dev/null 2>&1)"; rc=$?
}
subio() { [[ -s "$T/subir.log" ]]; }
uso_ssh() { [[ -s "$T/ssh.log" ]]; }
alta=(alta-cliente.sh --host vps --version 1.2.3 --plan starter --propietario a@b.co --nombre 'Ana Núñez')

# En una rama que no es main.
git -C "$R" checkout -q -b otra
corre "${alta[@]}" --dry-run c1 c1.com
[[ $rc == 0 ]] || falla "--dry-run salió $rc"
subio && falla "--dry-run subió los scripts"
grep -q 'alta-remote.sh .*--dry-run c1 c1.com' "$T/ssh.log" || falla "--dry-run no llamó a alta-remote.sh"
[[ "$out" == *"ya están en el servidor"* ]] || falla "--dry-run no dice que usa los scripts del servidor"

corre "${alta[@]}" c1 c1.com
[[ $rc == 2 ]] || falla "en la rama otra salió $rc, no 2"
subio && falla "subió desde otra rama"; uso_ssh && falla "llamó a ssh desde otra rama"
[[ "$out" == *"«otra»"* ]] || falla "no dice la rama"

corre "${alta[@]}" --sin-subir c1 c1.com
[[ $rc == 0 ]] || falla "--sin-subir salió $rc"
subio && falla "--sin-subir subió"; uso_ssh || falla "--sin-subir no llamó a ssh"

corre dominio-cliente.sh --host vps c1 c1.mx
[[ $rc == 2 ]] || falla "dominio-cliente en otra rama salió $rc"; uso_ssh && falla "dominio-cliente llamó a ssh"
corre dominio-cliente.sh --host vps --sin-subir c1 c1.mx
[[ $rc == 0 ]] || falla "dominio-cliente --sin-subir salió $rc"; subio && falla "dominio-cliente --sin-subir subió"

# En main, con un archivo sin commitear.
git -C "$R" checkout -q main
touch "$R/nuevo.txt"
corre "${alta[@]}" c1 c1.com
[[ $rc == 2 && "$out" == *"sin commitear"* ]] || falla "con cambios salió $rc"; uso_ssh && falla "con cambios llamó a ssh"
rm "$R/nuevo.txt"

# En main, con un commit que origin/main no tiene.
git -C "$R" commit -q --allow-empty -m local
corre "${alta[@]}" c1 c1.com
[[ $rc == 2 && "$out" == *"origin/main"* ]] || falla "adelante de origin salió $rc"; uso_ssh && falla "adelante de origin llamó a ssh"
corre dominio-cliente.sh --host vps c1 c1.mx
[[ $rc == 2 ]] || falla "dominio-cliente adelante de origin salió $rc"

# En main, igual a origin/main: sube y sigue.
git -C "$R" push -q origin main || falla "no se pudo empujar al origen de prueba"
corre "${alta[@]}" c1 c1.com
[[ $rc == 0 ]] || falla "en main al día salió $rc"
grep -qx 'subir --host vps' "$T/subir.log" || falla "en main al día no subió"
{ grep -q 'alta-remote.sh' "$T/ssh.log" && grep -q 'enlace-propietario.sh c1 a@b.co' "$T/ssh.log"; } || falla "faltan llamadas a ssh"
corre dominio-cliente.sh --host vps c1 c1.mx
[[ $rc == 0 ]] || falla "dominio-cliente en main al día salió $rc"
subio || falla "dominio-cliente en main al día no subió"
grep -q 'dominio-remote.sh --operador [^ ]* c1 c1.mx' "$T/ssh.log" || falla "dominio-cliente no llamó a dominio-remote.sh"
exit 0
