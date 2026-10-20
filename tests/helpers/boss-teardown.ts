// Primero la base de pruebas: `@/lib/config` lee DATABASE_URL al importarse.
import './db'
import { afterAll } from 'vitest'
import { stopBoss } from '@/jobs/boss'

// Desde V4a cada abono encola `documents.render`: cada archivo de BD cierra su pg-boss al final.
afterAll(stopBoss)
