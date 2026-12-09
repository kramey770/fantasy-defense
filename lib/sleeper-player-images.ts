import { getDefensivePositionGroup } from './league/matchups.ts'
import { normalizePlayerName } from './league/player-identifiers.ts'
import type { DefensivePositionGroup, NflPlayer } from './league/types.ts'

export type SleeperPlayerRecord = {
  playerId: string
  fantasyDataId: string | null
  name: string
  team: string
  positionGroups: DefensivePositionGroup[]
}

export type SleeperPlayerImageIndex = {
  byFantasyDataId: Map<string, SleeperPlayerRecord[]>
  byIdentity: Map<string, SleeperPlayerRecord[]>
}

export type SleeperPlayerPhotoMapping = {
  sportsDataPlayerId: string
  sleeperPlayerId: string
  matchMethod: 'fantasy_data_id' | 'identity'
  playerName: string
  team: string
  positionGroup: DefensivePositionGroup
}

export function getSleeperImageContentType(image: Uint8Array) {
  if (
    image.length >= 8
    && image[0] === 0x89
    && image[1] === 0x50
    && image[2] === 0x4e
    && image[3] === 0x47
    && image[4] === 0x0d
    && image[5] === 0x0a
    && image[6] === 0x1a
    && image[7] === 0x0a
  ) return 'image/png'
  if (image.length >= 3 && image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff) return 'image/jpeg'
  if (image.length >= 12 && String.fromCharCode(...image.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...image.subarray(8, 12)) === 'WEBP') {
    return 'image/webp'
  }
  return null
}

type PlayerIdentity = Pick<NflPlayer, 'id' | 'name' | 'team' | 'group'>

function text(value: unknown) {
  if (typeof value === 'string' && value.trim()) return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return null
}

function getPositionGroups(position: string | null, fantasyPositions: string[]) {
  const groups = new Set<DefensivePositionGroup>()
  const positions = [position, ...fantasyPositions].filter((value): value is string => value !== null)
  for (const value of positions) {
    const group = getDefensivePositionGroup(value.toUpperCase())
    if (group) groups.add(group)
  }
  return [...groups]
}

export function parseSleeperPlayerDirectory(payload: unknown): SleeperPlayerRecord[] {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Sleeper NFL player response was not a player map.')
  }

  const records: SleeperPlayerRecord[] = []
  for (const value of Object.values(payload)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue
    const entry = value as Record<string, unknown>
    const playerId = text(entry.player_id)
    if (!playerId || !/^[A-Za-z0-9_-]+$/.test(playerId)) continue

    const name = text(entry.full_name)
      ?? [text(entry.first_name), text(entry.last_name)].filter(Boolean).join(' ')
    const team = text(entry.team_abbr) ?? text(entry.team)
    if (!name || !team) continue

    const fantasyPositions = Array.isArray(entry.fantasy_positions)
      ? entry.fantasy_positions.flatMap((position) => typeof position === 'string' ? [position] : [])
      : []
    const positionGroups = getPositionGroups(text(entry.position), fantasyPositions)
    if (!positionGroups.length) continue

    records.push({
      playerId,
      fantasyDataId: text(entry.fantasy_data_id),
      name,
      team: team.toUpperCase(),
      positionGroups,
    })
  }
  return records
}

function addToIndex(index: Map<string, SleeperPlayerRecord[]>, key: string, record: SleeperPlayerRecord) {
  const records = index.get(key) ?? []
  if (!records.some(({ playerId }) => playerId === record.playerId)) records.push(record)
  index.set(key, records)
}

function identityKey(name: string, team: string, group: DefensivePositionGroup) {
  return `${normalizePlayerName(name)}|${team.trim().toUpperCase()}|${group}`
}

export function buildSleeperPlayerImageIndex(records: SleeperPlayerRecord[]): SleeperPlayerImageIndex {
  const index: SleeperPlayerImageIndex = {
    byFantasyDataId: new Map(),
    byIdentity: new Map(),
  }

  for (const record of records) {
    if (record.fantasyDataId) addToIndex(index.byFantasyDataId, record.fantasyDataId, record)
    for (const group of record.positionGroups) {
      addToIndex(index.byIdentity, identityKey(record.name, record.team, group), record)
    }
  }
  return index
}

function uniquePlayers(records: SleeperPlayerRecord[]) {
  return [...new Map(records.map((record) => [record.playerId, record])).values()]
}

function isIdentityMatch(player: PlayerIdentity, record: SleeperPlayerRecord) {
  return normalizePlayerName(player.name) === normalizePlayerName(record.name)
    && player.team.trim().toUpperCase() === record.team
    && record.positionGroups.includes(player.group)
}

export function matchSleeperPlayer(player: PlayerIdentity, index: SleeperPlayerImageIndex) {
  const idMatches = uniquePlayers(index.byFantasyDataId.get(player.id) ?? [])
    .filter((record) => isIdentityMatch(player, record))
  if (idMatches.length === 1) return { record: idMatches[0], matchMethod: 'fantasy_data_id' as const }

  const identityMatches = uniquePlayers(
    index.byIdentity.get(identityKey(player.name, player.team, player.group)) ?? [],
  ).filter((record) => isIdentityMatch(player, record))
  return identityMatches.length === 1
    ? { record: identityMatches[0], matchMethod: 'identity' as const }
    : null
}

export function getSleeperPlayerPhotoMapping(
  player: PlayerIdentity,
  index: SleeperPlayerImageIndex,
): SleeperPlayerPhotoMapping | null {
  const match = matchSleeperPlayer(player, index)
  if (!match) return null
  return {
    sportsDataPlayerId: player.id,
    sleeperPlayerId: match.record.playerId,
    matchMethod: match.matchMethod,
    playerName: player.name,
    team: player.team,
    positionGroup: player.group,
  }
}

export function withSleeperPlayerMapping(player: NflPlayer, index: SleeperPlayerImageIndex): NflPlayer {
  const mapping = getSleeperPlayerPhotoMapping(player, index)
  return { ...player, sleeperPlayerId: mapping?.sleeperPlayerId ?? null }
}
