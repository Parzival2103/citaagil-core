/** Contraseña de los usuarios sembrados. Nunca se escribe en el repo ni en un archivo. */
export async function requireSeedPassword(): Promise<string> {
  const password = process.env.SEED_PASSWORD ?? ''
  if (password.length < 10) {
    throw new Error(
      'Define SEED_PASSWORD con al menos 10 caracteres. No se guarda en el repositorio.',
    )
  }
  return password
}
