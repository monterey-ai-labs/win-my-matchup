#!/usr/bin/env node
// Rebuilds players.js from ESPN’s public player list. Run it any time, ideally
// on a Wednesday once the new projections are out:
//   node tools/build-players.mjs
//
// The page can’t load anything from ESPN itself, so this is how it knows about
// free agents, next week’s projections and what each player did lately. Stats
// are kept raw, so they can be scored with any league’s own rules.
import { writeFileSync } from 'node:fs'
import { season } from '../schedule.js'

const POSITIONS = [1, 2, 3, 4, 5, 16]
const RECENT = 8 // how many finished weeks to keep for each player
// Every stat a league can give points for. 0, 23 and 58 are pass attempts,
// carries and targets, which show how much a player is used.
const OFFENSE = [0, 3, 4, 5, 19, 20, 23, 24, 25, 26, 42, 43, 44, 53, 58, 63, 72, 101, 102]
const KICKING = [72, 74, 77, 79, 80, 82, 85, 86, 88, 198, 200, 201, 203, 206, 209, 214]
const DEFENSE = [89, 90, 91, 92, 93, 95, 96, 97, 98, 99, 101, 102, 103, 104, 106, 109, 114, 115, 121, 122, 123, 124, 125, 128, 129, 130, 131, 132, 133, 134, 135, 136, 161, 162, 163, 164, 165, 166, 206, 209]
const kept = (position) => (position === 5 ? KICKING : position === 16 ? DEFENSE : OFFENSE)

const url = `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/${season}/segments/0/leaguedefaults/3?view=kona_player_info`
const filter = { players: { limit: 600, sortPercOwned: { sortPriority: 1, sortAsc: false } } }
const response = await fetch(url, { headers: { 'X-Fantasy-Filter': JSON.stringify(filter) } })
if (!response.ok) throw new Error('ESPN said ' + response.status)
const { players } = await response.json()

const trim = (stats, position, digits = 3) =>
  Object.fromEntries(kept(position).map((id) => [id, Number((stats[id] || 0).toFixed(digits))]).filter(([, n]) => n))

const lines = []
let week = 0
for (const { player: p } of players) {
  if (!POSITIONS.includes(p.defaultPositionId) || !p.proTeamId) continue
  const weeks = {}
  for (const s of p.stats || []) {
    if (s.seasonId !== season || s.statSplitTypeId !== 1 || !s.scoringPeriodId || !Object.keys(s.stats || {}).length) continue
    const w = (weeks[s.scoringPeriodId] ??= {})
    w[s.statSourceId ? 'projected' : 'actual'] = trim(s.stats, p.defaultPositionId)
  }
  const numbers = Object.keys(weeks).map(Number).sort((a, b) => a - b)
  const past = numbers.filter((w) => weeks[w].actual && weeks[w].projected).slice(-RECENT)
  week = Math.max(week, ...past)
  const ahead = numbers.filter((w) => weeks[w].projected && (!weeks[w].actual || w === past.at(-1)))
  if ((p.ownership?.percentOwned || 0) < 0.3 && !ahead.length) continue
  lines.push(`  "${p.id}": ${JSON.stringify({
    name: p.fullName,
    position: p.defaultPositionId,
    team: p.proTeamId,
    jersey: p.jersey || '',
    owned: Math.round(p.ownership?.percentOwned || 0),
    status: p.injuryStatus || 'ACTIVE',
    recent: past.map((w) => [w, weeks[w].actual, trim(weeks[w].projected, p.defaultPositionId, 1)]),
    ahead: Object.fromEntries(ahead.map((w) => [w, weeks[w].projected])),
  })},`)
}

writeFileSync(
  new URL('../players.js', import.meta.url),
  `// Made by tools/build-players.mjs from ESPN’s public player list. Don’t edit it by hand.
// recent: [week, what happened, what ESPN projected]. ahead: projections by week.
export const updated = ${Date.now()}
export const season = ${season}
export const players = {
${lines.join('\n')}
}
`,
)
console.log(`${lines.length} players, through week ${week}`)
