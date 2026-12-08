export const TEAM_IMAGE_BUCKET = 'team-images'
export const TEAM_IMAGE_MAX_BYTES = 5 * 1024 * 1024
export const TEAM_TAGLINE_MAX_LENGTH = 60

export const DEFAULT_TEAM_CUSTOMIZATION = {
  primaryColor: '#1769ff',
  secondaryColor: '#ffd43b',
  accentColor: '#e85d3f',
  tagline: null,
  teamImagePath: null,
  featuredPlayerIds: [] as (string | null)[],
}

export type TeamCustomization = {
  primaryColor: string
  secondaryColor: string
  accentColor: string
  tagline: string | null
  teamImagePath: string | null
  featuredPlayerIds: (string | null)[]
}

export function isTeamHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)
}

export function isValidFeaturedPlayerSelection(value: unknown): value is (string | null)[] {
  if (!Array.isArray(value) || value.length > 3 ||
    value.some((id) => id !== null && (typeof id !== 'string' || !id.trim()))) return false
  const playerIds = value.filter((id): id is string => typeof id === 'string')
  return new Set(playerIds).size === playerIds.length
}

export function areFeaturedPlayersAvailable(
  selection: (string | null)[],
  currentRosterIds: ReadonlySet<string>,
  previouslySelectedIds: ReadonlySet<string>,
) {
  return selection.every((id) => id === null || currentRosterIds.has(id) || previouslySelectedIds.has(id))
}
