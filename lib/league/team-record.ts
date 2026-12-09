export type FinalizedTeamMatchup = {
  week: number
  homeMemberId: string
  awayMemberId: string
  homePoints: number
  awayPoints: number
  isFinal: boolean
}

export function getCurrentMemberStreak(
  matchups: readonly FinalizedTeamMatchup[],
  memberId: string,
): string | null {
  const getOutcome = (matchup: FinalizedTeamMatchup): 'W' | 'L' | 'T' => {
    if (matchup.homePoints === matchup.awayPoints) return 'T'
    const memberWon = (matchup.homePoints > matchup.awayPoints) === (matchup.homeMemberId === memberId)
    return memberWon ? 'W' : 'L'
  }
  const memberResults = matchups
    .filter((matchup) =>
      matchup.isFinal &&
      Number.isFinite(matchup.homePoints) &&
      Number.isFinite(matchup.awayPoints) &&
      (matchup.homeMemberId === memberId || matchup.awayMemberId === memberId),
    )
    .sort((left, right) => right.week - left.week)

  const latest = memberResults[0]
  if (!latest) return null

  const latestOutcome = getOutcome(latest)
  if (latestOutcome === 'T') return null

  let count = 0
  for (const matchup of memberResults) {
    if (getOutcome(matchup) !== latestOutcome) break
    count += 1
  }

  return `${latestOutcome}${count}`
}
