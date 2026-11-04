import { parseArgs } from 'node:util'
import { check } from './commands/check'
import { createOwner } from './commands/create-owner'
import { renderPending } from './commands/render-pending'
import { resetAccess } from './commands/reset-access'
import { smoke } from './commands/smoke'
import { verifyRestore } from './commands/verify-restore'

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      email: { type: 'string' },
      name: { type: 'string' },
      password: { type: 'string' },
      operator: { type: 'string', default: process.env.OPERATOR ?? 'desconocido' },
      'allow-additional': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  })
  const cmd = positionals[0]
  const need = (k: 'email' | 'name' | 'password') => {
    const v = values[k]
    if (!v) throw new Error(`Falta --${k}`)
    return v
  }
  switch (cmd) {
    case 'create-owner': {
      const r = await createOwner({
        email: need('email'),
        name: need('name'),
        password: need('password'),
        operator: values.operator,
        allowAdditional: values['allow-additional'],
      })
      console.log(`Propietario creado: ${r.id}`)
      break
    }
    case 'reset-access': {
      const r = await resetAccess({ email: need('email'), operator: values.operator })
      console.log(`Enlace de un solo uso (30 min):\n${r.url}`)
      break
    }
    case 'verify-restore': {
      const r = await verifyRestore()
      console.log(JSON.stringify(r, null, 2))
      if (!r.ok) process.exit(2)
      break
    }
    case 'render-pending': {
      const r = await renderPending({ operator: values.operator })
      console.log(`Documentos listos: ${r.ready} · fallidos: ${r.failed}`)
      if (r.failed > 0) process.exit(2)
      break
    }
    case 'smoke': {
      const r = await smoke()
      console.log(JSON.stringify(r))
      if (!r.ok) process.exit(2)
      break
    }
    case 'check': {
      const r = await check()
      console.log(values.json ? JSON.stringify(r) : r.problems.join('\n') || 'sin problemas')
      if (!r.ok) process.exit(2)
      break
    }
    default:
      console.error(
        'Uso: cli <create-owner|reset-access|verify-restore|render-pending|smoke|check> [--email --name --password --operator --allow-additional --json]',
      )
      process.exit(1)
  }
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e)
    process.exit(1)
  })
