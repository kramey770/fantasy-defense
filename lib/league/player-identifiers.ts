export function normalizePlayerName(name: string | null | undefined) {
  return (name ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

export function buildUniquePlayerNameIndex(entries: Iterable<{ id: string; name: string }>) {
  const index = new Map<string, string>()
  const ambiguousNames = new Set<string>()

  for (const { id, name } of entries) {
    const key = normalizePlayerName(name)
    if (!key || ambiguousNames.has(key)) continue
    const existingId = index.get(key)
    if (existingId === undefined) index.set(key, id)
    else if (existingId !== id) {
      index.delete(key)
      ambiguousNames.add(key)
    }
  }

  return index
}
