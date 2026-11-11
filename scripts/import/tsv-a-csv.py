"""TSV de `mariadb --batch` (\\t, \\n, \\\\ y NULL escapados) → CSV RFC 4180 por stdout."""
import csv, io, sys

def campo(t: str) -> str:
    if t == 'NULL':
        return ''
    out, i = [], 0
    while i < len(t):
        if t[i] == '\\' and i + 1 < len(t):
            out.append({'n': '\n', 't': '\t', '\\': '\\', '0': '\0'}.get(t[i + 1], t[i + 1])); i += 2
        else:
            out.append(t[i]); i += 1
    return ''.join(out)

# UTF-8 explícito: no depende del locale de la terminal (la consulta pide utf8mb4).
entrada = io.TextIOWrapper(sys.stdin.buffer, encoding='utf-8', newline='\n')
salida = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', newline='')
w = csv.writer(salida, lineterminator='\n')
for linea in entrada.read().split('\n'):
    if linea == '':
        continue
    w.writerow([campo(c) for c in linea.split('\t')])
salida.flush()
