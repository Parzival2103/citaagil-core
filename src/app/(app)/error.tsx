'use client'

export default function AppError({ error }: { error: Error }) {
  const forbidden = error.message.includes('permiso') || error.message.includes('alcance')
  return (
    <div role="alert" className="p-6">
      <h2 className="font-semibold">
        {forbidden ? 'No tienes permiso para ver esto' : 'Ocurrió un error'}
      </h2>
    </div>
  )
}
