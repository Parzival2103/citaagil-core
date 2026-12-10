import { readFileSync } from 'node:fs'
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const all = { ...pkg.dependencies, ...pkg.devDependencies }
const problems = []
for (const [name, version] of Object.entries(all)) {
  // Paquetes internos del monorepo (`workspace:*` / `workspace:0.1.0`); el resto sigue pinneado.
  if (version.startsWith('workspace:')) continue
  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version))
    problems.push(`${name}@${version} no es una versión exacta`)
}
for (const name of ['prisma', '@prisma/client', '@prisma/adapter-pg']) {
  const v = all[name]
  if (!v || !v.startsWith('7.')) problems.push(`${name} debe ser 7.x (es ${v ?? 'ausente'})`)
}
if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log('versiones OK')
