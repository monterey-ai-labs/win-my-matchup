// Turns what ESPN gives back into the few things this page needs.
// It never touches the page, so it also runs in Node.
import { season as scheduleSeason, teams as nfl } from './schedule.js'

export const BENCH = 20
export const INJURED = 21
export const SLOTS = {
  0: 'QB', 1: 'QB', 2: 'RB', 3: 'RB/WR', 4: 'WR', 5: 'WR/TE', 6: 'TE', 7: 'OP', 8: 'DT', 9: 'DE', 10: 'LB', 11: 'DL',
  12: 'CB', 13: 'S', 14: 'DB', 15: 'DP', 16: 'D/ST', 17: 'K', 18: 'P', 19: 'HC', 20: 'Bench', 21: 'IR', 23: 'FLEX',
}
export const POSITIONS = { 1: 'QB', 2: 'RB', 3: 'WR', 4: 'TE', 5: 'K', 7: 'P', 9: 'DT', 10: 'DE', 11: 'LB', 12: 'CB', 13: 'S', 14: 'HC', 15: 'QB', 16: 'D/ST' }

// How long a game stays live after kickoff.
const GAME_MINUTES = 195

// A message meant for the person using the page.
export class Problem extends Error {}

// Accepts a link to any page of the league, or just its number.
export function readLeagueLink(text) {
  const from = (name) => new RegExp('(?:^|[?&#])' + name + '=(\\d+)', 'i').exec(text)?.[1]
  const league = from('leagueId') || /^\s*(\d{3,})\s*$/.exec(text)?.[1]
  return league ? { league, team: Number(from('teamId')) || null } : null
}

// The season is named after the year it starts in, and rolls over in summer.
export const seasonNow = (now = new Date()) => now.getFullYear() - (now.getMonth() < 5 ? 1 : 0)

export function dataLink(league, season = seasonNow()) {
  return `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/${season}/segments/0/leagues/${league}?view=mBoxscore&view=mTeam&view=mSettings`
}

function readPlayer(entry, season, week, now) {
  const p = entry.playerPoolEntry?.player || {}
  const stat = (source) => p.stats?.find((s) => s.scoringPeriodId === week && s.statSourceId === source && s.statSplitTypeId === 1)?.appliedTotal
  const projected = stat(1) || 0
  const actual = stat(0) ?? null
  const team = nfl[p.proTeamId]
  const known = season === scheduleSeason && team
  const game = known ? team.games[week] : null
  const minutes = game ? now / 60000 - game[0] : null

  let state = 'before'
  let played = 0 // the share of the game that is over
  let stale = false
  if (known && !game) state = 'bye'
  else if (!game) [state, played] = actual === null ? ['before', 0] : ['done', 1]
  else if (minutes >= 0 && actual === null && projected > 0) stale = minutes > 60 // copied before kickoff
  else if (minutes >= GAME_MINUTES) [state, played] = ['done', 1]
  else if (minutes >= 0) [state, played] = ['live', minutes / GAME_MINUTES]

  return {
    id: p.id,
    name: p.fullName || 'Unknown player',
    position: p.defaultPositionId,
    slot: entry.lineupSlotId,
    slots: p.eligibleSlots || [],
    projected: state === 'bye' ? 0 : projected,
    actual: actual || 0,
    state,
    played,
    stale,
    locked: minutes !== null ? minutes >= 0 : state === 'done',
    kickoff: game ? game[0] * 60000 : null,
    nflTeam: team?.name || '',
    opponent: game ? (game[2] ? 'vs ' : 'at ') + (nfl[game[1]]?.name || '') : '',
  }
}

export function readLeague(text, now = Date.now()) {
  let data = text
  if (typeof text === 'string') {
    const start = text.search(/[[{]/)
    if (start < 0) throw new Problem('That isn’t the league data. Open the link from step 2, select everything on that page and copy it.')
    try {
      data = JSON.parse(text.slice(start).trim())
    } catch {
      throw new Problem('Part of the league data is missing. Select everything on the ESPN page, then copy and paste it again.')
    }
  }
  if (Array.isArray(data)) data = data[0]
  if (data?.messages) {
    throw new Problem(
      /not authorized/i.test(data.messages.join())
        ? 'ESPN says you can’t see this league. Sign in at espn.com in the same browser, then open the link again.'
        : 'ESPN couldn’t find that league. Check the league number, then open the new link.',
    )
  }
  if (!data?.teams || !data.schedule || !data.settings) throw new Problem('That doesn’t have the whole league in it. Use the link from step 2.')
  if (!/^H2H.*POINTS$/.test(data.settings.scoringSettings?.scoringType || '')) throw new Problem('This only works for leagues where two teams play each other for points.')

  const { scoringPeriodId: week, seasonId: season, settings } = data
  const period = data.status.currentMatchupPeriod
  const weeks = settings.scheduleSettings.matchupPeriods[period] || [week]
  const playoffs = period > settings.scheduleSettings.matchupPeriodCount
  const homeBonus = settings.scoringSettings[playoffs ? 'playoffHomeTeamBonus' : 'homeTeamBonus'] || 0

  const starting = Object.entries(settings.rosterSettings.lineupSlotCounts)
    .map(([slot, count]) => [Number(slot), count])
    .filter(([slot]) => slot !== BENCH && slot !== INJURED)
    .flatMap(([slot, count]) => Array(count).fill(slot))

  const sides = new Map()
  const matchups = []
  for (const m of data.schedule.filter((m) => m.matchupPeriodId === period)) {
    for (const [where, side] of [['home', m.home], ['away', m.away]]) {
      if (!side) continue
      const earlier = Object.entries(side.pointsByScoringPeriod || {}).filter(([w]) => Number(w) < week && weeks.includes(Number(w)))
      sides.set(side.teamId, {
        players: (side.rosterForCurrentScoringPeriod?.entries || []).map((e) => readPlayer(e, season, week, now)),
        banked: earlier.reduce((sum, [, points]) => sum + points, 0) + (where === 'home' ? homeBonus : 0),
      })
    }
    if (m.home && m.away) matchups.push([m.home.teamId, m.away.teamId])
  }

  const teams = data.teams.map((t) => {
    const r = t.record?.overall || {}
    const games = (r.wins || 0) + (r.losses || 0) + (r.ties || 0)
    return {
      id: t.id,
      name: (t.name || [t.location, t.nickname].filter(Boolean).join(' ') || t.abbrev || 'Team ' + t.id).trim(),
      record: games ? [r.wins, r.losses, ...(r.ties ? [r.ties] : [])].join('-') : '',
      players: [],
      banked: 0,
      ...sides.get(t.id),
    }
  })
  const weeksPlayed = new Set(data.schedule.filter((m) => m.matchupPeriodId < period).flatMap((m) => settings.scheduleSettings.matchupPeriods[m.matchupPeriodId] || [])).size
  for (const team of teams) {
    const points = data.teams.find((t) => t.id === team.id).points || 0
    team.average = weeksPlayed ? points / weeksPlayed : 100
  }
  return { id: String(data.id ?? ''), name: settings.name, season, week, weeksLeft: weeks.filter((w) => w > week).length, longMatchup: weeks.length > 1, starting, teams, matchups, now }
}
