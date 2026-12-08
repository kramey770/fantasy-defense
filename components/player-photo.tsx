import { UserRound } from 'lucide-react'
import type { NflPlayer } from '@/lib/league/types'
import { getPlayerHeadshotUrl, type PlayerHeadshotVariant } from '@/lib/player-headshots'

export function PlayerPhoto({
  player,
  large = false,
  variant = 'preferred',
}: {
  player: NflPlayer
  large?: boolean
  variant?: PlayerHeadshotVariant
}) {
  const imageUrl = getPlayerHeadshotUrl(player, variant)
  return <span className={`player-photo ${large ? 'player-photo-large' : ''}`}>
    <UserRound className="player-photo-fallback" size={large ? 25 : 16} aria-hidden="true" />
    {imageUrl && <img
      key={imageUrl}
      src={imageUrl}
      alt={`${player.name} player portrait`}
      loading="lazy"
      decoding="async"
      onError={(event) => { event.currentTarget.style.opacity = '0' }}
    />}
  </span>
}
