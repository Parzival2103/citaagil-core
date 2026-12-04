import { parseArgs } from 'node:util'
import { check } from './commands/check'
import { createOwner } from './commands/create-owner'
import { postRestore } from './commands/post-restore'
import { renderPending } from './commands/render-pending'
import { resetAccess } from './commands/reset-access'
import { seedCommand } from './commands/seed'
import { smoke } from './commands/smoke'
import { stats } from './commands/stats'
import { verifyRestore } from './commands/verify-restore'

async function main() {
  // `seed` tiene sus propias opciones (`--profile`, `--months`, …): se resuelve antes del
  // parseArgs general, que rechaza cualquier opción que no esté en su lista cerrada.
  if (process.argv[2] === 'seed') {
    await seedCommand(process.argv.slice(3))
    console.log('Semilla aplicada')
    return
  }
  // `import` tiene sus propias opciones (`--dir`, `--mapa`, `--dry-run`, `--apply`); igual que `seed`.
  if (process.argv[2] === 'import') {
    const { importCommand } = await import('./commands/import')
    process.exitCode = await importCommand(process.argv.slice(3))
    return
  }
  // `vitrina` publica una página de muestra sin base (`--dir`, `--host`, `--empresa`, …).
  if (process.argv[2] === 'vitrina') {
    const { vitrinaCommand } = await import('./commands/vitrina')
    process.exitCode = await vitrinaCommand(process.argv.slice(3))
    return
  }
  // `landing` tiene sus propias opciones (`--dir`, `--dry-run`, `--apply`); igual que `import`.
  if (process.argv[2] === 'landing') {
    const { landingCommand } = await import('./commands/landing')
    process.exitCode = await landingCommand(process.argv.slice(3))
    return
  }
  // `templates` tiene sus propias opciones (`--kind`, `--dir`, `--out`, `--apply`).
  if (process.argv[2] === 'templates') {
    const { templatesCommand } = await import('./commands/templates')
    process.exitCode = await templatesCommand(process.argv.slice(3))
    return
  }
  // `whatsapp` importa la configuración al vuelo: si es inválida, el error llega al `catch` de abajo.
  if (process.argv[2] === 'whatsapp') {
    const { whatsappCommand } = await import('./commands/whatsapp')
    process.exitCode = await whatsappCommand(process.argv.slice(3))
    return
  }
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      email: { type: 'string' },
      name: { type: 'string' },
      password: { type: 'string' },
      operator: { type: 'string', default: process.env.OPERATOR ?? 'desconocido' },
      'allow-additional': { type: 'boolean', default: false },
      'expect-migration': { type: 'string' },
      'backup-at': { type: 'string' },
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
      const expectMigration = values['expect-migration']
      const r = await verifyRestore(expectMigration ? { expectMigration } : {})
      console.log(JSON.stringify(r, null, 2))
      if (!r.ok) process.exit(2)
      break
    }
    case 'post-restore': {
      const raw = values['backup-at']
      const backupAt = raw ? new Date(raw) : null
      if (!backupAt || Number.isNaN(backupAt.getTime())) {
        throw new Error('Falta --backup-at <ISO>')
      }
      const r = await postRestore({ backupAt, operator: values.operator })
      console.log(JSON.stringify(r, null, 2))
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
    case 'stats': {
      // `--json` se acepta por simetría con `check`; la salida es JSON siempre.
      console.log(JSON.stringify(await stats()))
      break
    }
    default:
      console.error(
        'Uso: cli <create-owner|reset-access|verify-restore|post-restore|render-pending|smoke|check|stats|whatsapp status|seed|import|landing|vitrina|templates> [--email --name --password --operator --allow-additional --expect-migration --backup-at --json]',
      )
      process.exit(1)
  }
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e)
    process.exit(1)
  })
