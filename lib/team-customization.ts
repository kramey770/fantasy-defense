export const TEAM_IMAGE_BUCKET = 'team-images'
export const TEAM_IMAGE_MAX_BYTES = 5 * 1024 * 1024
export const TEAM_TAGLINE_MAX_LENGTH = 60

export const TEAM_IMAGE_LIBRARY = [
  { name: 'Blue', path: '/team-image-library/blue-helmet.png' },
  { name: 'Green', path: '/team-image-library/green-helmet.png' },
  { name: 'Red', path: '/team-image-library/red-helmet.png' },
  { name: 'Scarlet', path: '/team-image-library/helmet-01-scarlet.png' },
  { name: 'Vermilion', path: '/team-image-library/helmet-02-vermilion.png' },
  { name: 'Tangerine', path: '/team-image-library/helmet-03-tangerine.png' },
  { name: 'Amber', path: '/team-image-library/helmet-04-amber.png' },
  { name: 'Gold', path: '/team-image-library/helmet-05-gold.png' },
  { name: 'Lemon', path: '/team-image-library/helmet-06-lemon.png' },
  { name: 'Chartreuse', path: '/team-image-library/helmet-07-chartreuse.png' },
  { name: 'Yellow Green', path: '/team-image-library/helmet-08-yellow-green.png' },
  { name: 'Lime', path: '/team-image-library/helmet-09-lime.png' },
  { name: 'Apple', path: '/team-image-library/helmet-10-apple.png' },
  { name: 'Spring Green', path: '/team-image-library/helmet-11-spring-green.png' },
  { name: 'Forest Green', path: '/team-image-library/helmet-12-forest-green.png' },
  { name: 'Emerald', path: '/team-image-library/helmet-13-emerald.png' },
  { name: 'Jade', path: '/team-image-library/helmet-14-jade.png' },
  { name: 'Mint', path: '/team-image-library/helmet-15-mint.png' },
  { name: 'Seafoam', path: '/team-image-library/helmet-16-seafoam.png' },
  { name: 'Teal', path: '/team-image-library/helmet-17-teal.png' },
  { name: 'Turquoise', path: '/team-image-library/helmet-18-turquoise.png' },
  { name: 'Cyan', path: '/team-image-library/helmet-19-cyan.png' },
  { name: 'Sky Blue', path: '/team-image-library/helmet-20-sky-blue.png' },
  { name: 'Indigo', path: '/team-image-library/helmet-21-indigo.png' },
  { name: 'Blue Violet', path: '/team-image-library/helmet-22-blue-violet.png' },
  { name: 'Periwinkle', path: '/team-image-library/helmet-23-periwinkle.png' },
  { name: 'Violet', path: '/team-image-library/helmet-24-violet.png' },
  { name: 'Purple', path: '/team-image-library/helmet-25-purple.png' },
  { name: 'Plum', path: '/team-image-library/helmet-26-plum.png' },
  { name: 'Magenta', path: '/team-image-library/helmet-27-magenta.png' },
  { name: 'Fuchsia', path: '/team-image-library/helmet-28-fuchsia.png' },
  { name: 'Hot Pink', path: '/team-image-library/helmet-29-hot-pink.png' },
  { name: 'Rose', path: '/team-image-library/helmet-30-rose.png' },
  { name: 'Raspberry', path: '/team-image-library/helmet-31-raspberry.png' },
  { name: 'Crimson', path: '/team-image-library/helmet-32-crimson.png' },
] as const

export const TEAM_IMAGE_PICKER_LIBRARY = TEAM_IMAGE_LIBRARY.filter(({ name }) =>
  !['Amber', 'Gold', 'Lemon', 'Chartreuse', 'Yellow Green', 'Lime'].includes(name),
)

export function getDefaultTeamImagePath(seed: string): (typeof TEAM_IMAGE_PICKER_LIBRARY)[number]['path'] {
  let hash = 0
  for (const character of seed) hash = (hash * 31 + character.charCodeAt(0)) | 0
  return TEAM_IMAGE_PICKER_LIBRARY[Math.abs(hash) % TEAM_IMAGE_PICKER_LIBRARY.length].path
}

export const DEFAULT_TEAM_CUSTOMIZATION = {
  primaryColor: '#041e42',
  secondaryColor: '#869397',
  accentColor: '#003594',
  tagline: null,
  teamImagePath: null,
  featuredPlayerIds: [] as (string | null)[],
}

const DEFAULT_LEAGUE_TEAM_APPEARANCES = [
  { primaryColor: '#146B3A', secondaryColor: '#FFFFFF', teamImagePath: '/team-image-library/green-helmet.png' },
  { primaryColor: '#B51F32', secondaryColor: '#FFFFFF', teamImagePath: '/team-image-library/red-helmet.png' },
  { primaryColor: '#B72568', secondaryColor: '#FFFFFF', teamImagePath: '/team-image-library/helmet-29-hot-pink.png' },
  { primaryColor: '#063A79', secondaryColor: '#FFFFFF', teamImagePath: '/team-image-library/blue-helmet.png' },
  { primaryColor: '#B95114', secondaryColor: '#FFFFFF', teamImagePath: '/team-image-library/helmet-03-tangerine.png' },
  { primaryColor: '#087A78', secondaryColor: '#FFFFFF', teamImagePath: '/team-image-library/helmet-17-teal.png' },
  { primaryColor: '#563179', secondaryColor: '#FFFFFF', teamImagePath: '/team-image-library/helmet-25-purple.png' },
  { primaryColor: '#087E9E', secondaryColor: '#FFFFFF', teamImagePath: '/team-image-library/helmet-19-cyan.png' },
  { primaryColor: '#394386', secondaryColor: '#FFFFFF', teamImagePath: '/team-image-library/helmet-21-indigo.png' },
  { primaryColor: '#792A4B', secondaryColor: '#FFFFFF', teamImagePath: '/team-image-library/helmet-31-raspberry.png' },
  { primaryColor: '#3D6F28', secondaryColor: '#FFFFFF', teamImagePath: '/team-image-library/helmet-10-apple.png' },
  { primaryColor: '#98401D', secondaryColor: '#FFFFFF', teamImagePath: '/team-image-library/helmet-02-vermilion.png' },
  { primaryColor: '#16706C', secondaryColor: '#FFFFFF', teamImagePath: '/team-image-library/helmet-18-turquoise.png' },
  { primaryColor: '#70405F', secondaryColor: '#FFFFFF', teamImagePath: '/team-image-library/helmet-26-plum.png' },
  { primaryColor: '#28747D', secondaryColor: '#FFFFFF', teamImagePath: '/team-image-library/helmet-20-sky-blue.png' },
  { primaryColor: '#A32E51', secondaryColor: '#FFFFFF', teamImagePath: '/team-image-library/helmet-30-rose.png' },
] as const

export function getDefaultLeagueTeamAppearance(teamNumber: number) {
  const index = Number.isInteger(teamNumber) && teamNumber > 0 ? teamNumber - 1 : 0
  return DEFAULT_LEAGUE_TEAM_APPEARANCES[index % DEFAULT_LEAGUE_TEAM_APPEARANCES.length]
}

export type TeamCustomization = {
  primaryColor: string
  secondaryColor: string
  accentColor: string
  tagline: string | null
  teamImagePath: string | null
  featuredPlayerIds: (string | null)[]
}

export function isTeamImageLibraryPath(value: unknown): value is (typeof TEAM_IMAGE_LIBRARY)[number]['path'] {
  return typeof value === 'string' && TEAM_IMAGE_LIBRARY.some((image) => image.path === value)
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
