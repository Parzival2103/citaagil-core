#!/usr/bin/env node
// Consola del operador (D-29, diseño 2026-11-06-consola-operador-design.md). Corre EN EL SERVIDOR
// como servicio `citaagil-consola`, solo en 127.0.0.1:3099; se abre por túnel ssh:
//   ssh -L 3099:localhost:3099 lebytek-vps   y luego   http://localhost:3099
// Variables (pruebas): CONSOLA_DIRECCION, CONSOLA_PUERTO, CONSOLA_CADA_MS, CONSOLA_FICHAS,
// CONSOLA_TRABAJO, CITAAGIL_OPS, CITAAGIL_ESTADO, CITAAGIL_LOGS, CITAAGIL_REGISTRO, y las de
// lib/comun.sh (CITAAGIL_ROOT, CITAAGIL_EXTRA), que pasan a los scripts.
import { spawn } from 'node:child_process'
import { config } from './consola/config.mjs'
import { crearToma, depsReales } from './consola/metricas.mjs'
import { crearServidor } from './consola/servidor.mjs'
import { Trabajos } from './consola/trabajos.mjs'

let cfg
try {
  cfg = config()
} catch (e) {
  console.error(`consola: ${e.message}`)
  process.exit(1)
}

const alerta = (texto) =>
  new Promise((resolve) => {
    const p = spawn(`${cfg.ops}/alerta.sh`, [texto], { stdio: 'ignore' })
    p.on('error', () => resolve())
    p.on('close', () => resolve())
  })

const metricas = crearToma(depsReales(cfg), { zona: cfg.zona })
const trabajos = new Trabajos({ rutaEstado: cfg.trabajo, dirLogs: `${cfg.logs}/consola`, alerta })
const srv = crearServidor({ cfg, metricas, trabajos })

srv.on('error', (e) => {
  console.error(`consola: no arrancó: ${e.message}`)
  process.exit(1)
})
srv.listen(cfg.puerto, cfg.direccion, () => {
  console.log(`consola en http://${cfg.direccion}:${cfg.puerto}`)
  metricas.actualizar()
  setInterval(() => metricas.actualizar(), cfg.cadaMs)
  // Retoma el trabajo que dejó una consola anterior y vigila el tope; también avanza al paso
  // que sigue cuando el anterior terminó sin que esta consola lo viera.
  const vigilar = () => trabajos.vigilarTope().catch((e) => console.error(`consola: ${e.message}`))
  vigilar()
  setInterval(vigilar, 60_000)
})
