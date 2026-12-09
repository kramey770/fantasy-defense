import { UserRound } from 'lucide-react'
import type { NflPlayer } from '@/lib/league/types'
import { getPlayerHeadshotCandidates, type PlayerHeadshotVariant } from '@/lib/player-headshots'

export function PlayerPhoto({
  player,
  large = false,
  variant = 'preferred',
}: {
  player: NflPlayer
  large?: boolean
  variant?: PlayerHeadshotVariant
}) {
  const imageUrls = getPlayerHeadshotCandidates(player, variant)
  const imageUrl = imageUrls[0]
  return <span className={`player-photo ${large ? 'player-photo-large' : ''}`}>
    <UserRound className="player-photo-fallback" size={large ? 25 : 16} aria-hidden="true" />
    {imageUrl && <img
      key={`${player.id}:${variant}:${imageUrls.join('|')}`}
      src={imageUrl}
      data-photo-candidate-index="0"
      alt={`${player.name} player portrait`}
      loading="lazy"
      decoding="async"
      onError={(event) => {
        const image = event.currentTarget
        const nextIndex = Number(image.dataset.photoCandidateIndex ?? 0) + 1
        if (nextIndex < imageUrls.length) {
          image.dataset.photoCandidateIndex = String(nextIndex)
          image.src = imageUrls[nextIndex]
        } else {
          image.style.opacity = '0'
        }
      }}
    />}
  </span>
}
