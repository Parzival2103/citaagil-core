# shellcheck shell=bash
# Restauración de un dump de PostgreSQL. Se carga con `source`; no se ejecuta.
# restaurar_dump <archivo.dump>: restaura en una base temporal y la renombra (sin dejar la base a medias).
# Corre en el directorio de la instalación, con `db` arriba y web/worker detenidos. Requiere lib/comun.sh y .env cargado.
restaurar_dump() {
  local dump="$1"
  dc exec -T db psql -U "$POSTGRES_USER" -d postgres \
    -c "DROP DATABASE IF EXISTS ${POSTGRES_DB}_restore" -c "CREATE DATABASE ${POSTGRES_DB}_restore OWNER $POSTGRES_USER" &&
  dc exec -T db pg_restore -U "$POSTGRES_USER" -d "${POSTGRES_DB}_restore" --no-owner --exit-on-error < "$dump" &&
  dc exec -T db psql -U "$POSTGRES_USER" -d postgres \
    -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$POSTGRES_DB' AND pid <> pg_backend_pid()" \
    -c "DROP DATABASE $POSTGRES_DB" -c "ALTER DATABASE ${POSTGRES_DB}_restore RENAME TO $POSTGRES_DB"
}
