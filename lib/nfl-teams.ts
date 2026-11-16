export type NflTeam = { abbreviation: string; name: string; logo: string }

const teamRows: [string, string, string][] = [
  ['ARI', 'Arizona Cardinals', 'ari'], ['ATL', 'Atlanta Falcons', 'atl'], ['BAL', 'Baltimore Ravens', 'bal'], ['BUF', 'Buffalo Bills', 'buf'],
  ['CAR', 'Carolina Panthers', 'car'], ['CHI', 'Chicago Bears', 'chi'], ['CIN', 'Cincinnati Bengals', 'cin'], ['CLE', 'Cleveland Browns', 'cle'],
  ['DAL', 'Dallas Cowboys', 'dal'], ['DEN', 'Denver Broncos', 'den'], ['DET', 'Detroit Lions', 'det'], ['GB', 'Green Bay Packers', 'gb'],
  ['HOU', 'Houston Texans', 'hou'], ['IND', 'Indianapolis Colts', 'ind'], ['JAX', 'Jacksonville Jaguars', 'jax'], ['KC', 'Kansas City Chiefs', 'kc'],
  ['LV', 'Las Vegas Raiders', 'lv'], ['LAC', 'Los Angeles Chargers', 'lac'], ['LA', 'Los Angeles Rams', 'lar'], ['MIA', 'Miami Dolphins', 'mia'],
  ['MIN', 'Minnesota Vikings', 'min'], ['NE', 'New England Patriots', 'ne'], ['NO', 'New Orleans Saints', 'no'], ['NYG', 'New York Giants', 'nyg'],
  ['NYJ', 'New York Jets', 'nyj'], ['PHI', 'Philadelphia Eagles', 'phi'], ['PIT', 'Pittsburgh Steelers', 'pit'], ['SF', 'San Francisco 49ers', 'sf'],
  ['SEA', 'Seattle Seahawks', 'sea'], ['TB', 'Tampa Bay Buccaneers', 'tb'], ['TEN', 'Tennessee Titans', 'ten'], ['WAS', 'Washington Commanders', 'wsh'],
]

export const NFL_TEAMS: NflTeam[] = teamRows.map(([abbreviation, name, logoCode]) => ({
  abbreviation,
  name,
  logo: `https://a.espncdn.com/i/teamlogos/nfl/500/${logoCode}.png`,
}))

const teamByAbbreviation = new Map(NFL_TEAMS.map((team) => [team.abbreviation, team]))

export function getNflTeam(abbreviation?: string | null): NflTeam | undefined {
  if (!abbreviation) return undefined
  const normalized = abbreviation.toUpperCase()
  const aliases: Record<string, string> = { LAR: 'LA', STL: 'LA', OAK: 'LV', SD: 'LAC', JAC: 'JAX', WSH: 'WAS' }
  return teamByAbbreviation.get(aliases[normalized] ?? normalized)
}
