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
