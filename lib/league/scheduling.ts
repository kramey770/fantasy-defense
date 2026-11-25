export type LeagueMemberRef = { id: string }
export type LeaguePairing = { homeMemberId: string; awayMemberId: string }

export function snakeDraftMemberIndex(pickCount: number, teamCount: number) {
  if (!Number.isInteger(pickCount) || pickCount < 0 || !Number.isInteger(teamCount) || teamCount < 2) {
    throw new Error('Draft position requires a non-negative pick count and at least two teams.')
  }
  const round = Math.floor(pickCount / teamCount)
  const pickInRound = pickCount % teamCount
  return round % 2 === 0 ? pickInRound : teamCount - pickInRound - 1
}

export function buildRoundRobinPairings(members: LeagueMemberRef[], week: number): LeaguePairing[] {
  if (!Number.isInteger(week) || week < 1) throw new Error('Schedule week must be a positive integer.')
  const rotation: (LeagueMemberRef | null)[] = [...members]
  if (rotation.length < 2) return []
  if (rotation.length % 2) rotation.push(null)
  const rounds = rotation.length - 1
  const cycleIndex = (week - 1) % rounds
  for (let round = 0; round < cycleIndex; round += 1) {
    const fixed = rotation[0]
    const rest = rotation.slice(1)
    const last = rest.pop()
    if (last === undefined || !fixed) throw new Error('Could not rotate the league schedule.')
    rest.unshift(last)
    rotation.splice(0, rotation.length, fixed, ...rest)
  }
  const reverseHome = Math.floor((week - 1) / rounds) % 2 === 1
  const pairings: LeaguePairing[] = []
  for (let index = 0; index < rotation.length / 2; index += 1) {
    const left = rotation[index]
    const right = rotation[rotation.length - index - 1]
    if (!left || !right) continue
    pairings.push(reverseHome
      ? { homeMemberId: right.id, awayMemberId: left.id }
      : { homeMemberId: left.id, awayMemberId: right.id })
  }
  return pairings
}
