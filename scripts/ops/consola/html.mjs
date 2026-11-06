const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** Escapa un valor para pintarlo en HTML (texto o atributo entre comillas). */
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ENT[c])

/** Contra el rebinding de DNS: solo los `Host` de loopback con el puerto propio (diseño §6). */
export const hostPermitido = (host, p) => host === `localhost:${p}` || host === `127.0.0.1:${p}`

/** Todo POST debe venir de la propia página (diseño §6). */
export const origenPermitido = (o, p) =>
  o === `http://localhost:${p}` || o === `http://127.0.0.1:${p}`
