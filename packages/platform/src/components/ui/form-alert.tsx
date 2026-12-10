export function FormAlert({
  message,
  tone,
}: {
  message: string | null
  tone: 'error' | 'success'
}) {
  if (!message) return null
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={tone === 'error' ? 'text-sm text-destructive' : 'text-sm text-foreground'}
    >
      {message}
    </p>
  )
}

export function FormError({ message }: { message: string | null }) {
  return <FormAlert tone="error" message={message} />
}
