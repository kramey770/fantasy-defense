import type { NflPlayer } from './league/types.ts'

export type PlayerHeadshotVariant = 'preferred' | 'with-background' | 'no-background'

export function getPlayerHeadshotUrl(
  player: NflPlayer,
  variant: PlayerHeadshotVariant = 'preferred',
): string | null {
  if (variant === 'no-background') {
    return player.headshotNoBackground ?? player.headshot ?? player.headshotWithBackground ?? null
  }
  if (variant === 'with-background') {
    return player.headshotWithBackground ?? player.headshot ?? player.headshotNoBackground ?? null
  }
  return player.headshot ?? player.headshotWithBackground ?? player.headshotNoBackground ?? null
}

export function getPlayerHeadshotCandidates(
  player: NflPlayer,
  variant: PlayerHeadshotVariant = 'preferred',
): string[] {
  const providerCandidates = variant === 'no-background'
    ? [player.headshotNoBackground, player.headshot, player.headshotWithBackground]
    : variant === 'with-background'
      ? [player.headshotWithBackground, player.headshot, player.headshotNoBackground]
      : [player.headshot, player.headshotWithBackground, player.headshotNoBackground]
  const sleeperCandidate = player.sleeperPlayerId
    ? `/api/player-images/sleeper/${encodeURIComponent(player.sleeperPlayerId)}`
    : player.sleeperPlayerId === undefined
      ? `/api/player-images/player/${encodeURIComponent(player.id)}`
      : null

  return [...new Set([sleeperCandidate, ...providerCandidates].filter((url): url is string => Boolean(url)))]
}
