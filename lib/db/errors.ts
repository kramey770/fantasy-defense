export function hasPostgresError(error: unknown, code: string, messageFragment?: string) {
  const visited = new Set<object>()
  let current = error

  while (typeof current === 'object' && current !== null && !visited.has(current)) {
    visited.add(current)
    if ('code' in current && current.code === code) {
      return messageFragment === undefined ||
        ('message' in current && typeof current.message === 'string' && current.message.includes(messageFragment))
    }
    current = 'cause' in current ? current.cause : undefined
  }

  return false
}
