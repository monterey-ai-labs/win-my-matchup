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

// Only the parts of ESPN’s answer this page uses, small enough to keep in the
// browser between visits.
export function trim(data) {
  const side = (s) => s && {
    teamId: s.teamId, totalPoints: s.totalPoints, pointsByScoringPeriod: s.pointsByScoringPeriod,
    ...(s.rosterForCurrentScoringPeriod && { rosterForCurrentScoringPeriod: { entries: (s.rosterForCurrentScoringPeriod.entries || []).map((e) => {
      const p = e.playerPoolEntry?.player || {}
      const stats = (p.stats || []).filter((x) => x.scoringPeriodId === data.scoringPeriodId && x.statSplitTypeId === 1)
      return { lineupSlotId: e.lineupSlotId, playerPoolEntry: { player: {
        id: p.id, fullName: p.fullName, defaultPositionId: p.defaultPositionId, proTeamId: p.proTeamId, eligibleSlots: p.eligibleSlots,
        stats: stats.map(({ scoringPeriodId, statSourceId, statSplitTypeId, appliedTotal }) => ({ scoringPeriodId, statSourceId, statSplitTypeId, appliedTotal })),
      } } }
    }) } }),
  }
  const { name, scoringSettings: s, rosterSettings, scheduleSettings } = data.settings
  return {
    id: data.id, seasonId: data.seasonId, scoringPeriodId: data.scoringPeriodId, status: { currentMatchupPeriod: data.status.currentMatchupPeriod },
    settings: {
      name,
      scoringSettings: { scoringType: s.scoringType, homeTeamBonus: s.homeTeamBonus, playoffHomeTeamBonus: s.playoffHomeTeamBonus, scoringItems: (s.scoringItems || []).map(({ statId, points, pointsOverrides }) => ({ statId, points, pointsOverrides })) },
      rosterSettings: { lineupSlotCounts: rosterSettings.lineupSlotCounts },
      scheduleSettings: { matchupPeriodCount: scheduleSettings.matchupPeriodCount, matchupPeriods: scheduleSettings.matchupPeriods },
    },
    teams: data.teams.map(({ id, name, location, nickname, abbrev, points, record }) => ({ id, name, location, nickname, abbrev, points, record: { overall: record?.overall && { wins: record.overall.wins, losses: record.overall.losses, ties: record.overall.ties } } })),
    schedule: data.schedule.map((m) => ({ matchupPeriodId: m.matchupPeriodId, home: side(m.home), away: side(m.away) })),
  }
}

// What a line of raw stats is worth under one league’s rules. Kickers and
// defenses can have rules of their own, filed under their lineup slot.
export function score(stats, position, scoring) {
  const slot = { 5: 17 }[position] || position
  return scoring.reduce((sum, rule) => sum + (stats[rule.statId] || 0) * (rule.pointsOverrides?.[slot] ?? rule.points ?? 0), 0)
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
    teamId: p.proTeamId,
    opponentId: game ? game[1] : null,
    home: Boolean(game && game[2]),
    opponent: game ? (game[2] ? 'vs ' : 'at ') + (nfl[game[1]]?.name || '') : '',
  }
}

// Turns pasted text into ESPN’s answer, or explains what went wrong.
export function readData(text) {
  let data = text
  if (typeof text === 'string') {
    const start = text.search(/[[{]/)
    if (start < 0) throw new Problem('That isn’t the league data. Open the link, select everything on that page and copy it.')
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
  if (!data?.teams || !data.schedule || !data.settings) throw new Problem('That doesn’t have the whole league in it. Open the link this page gave you and copy everything on it.')
  if (!/^H2H.*POINTS$/.test(data.settings.scoringSettings?.scoringType || '')) throw new Problem('This only works for leagues where two teams play each other for points.')
  return data
}

export function readLeague(text, now = Date.now()) {
  const data = readData(text)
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
  const scoring = settings.scoringSettings.scoringItems || []
  return { scoring, history: readHistory(data, period), id: String(data.id ?? ''), name: settings.name, season, week, weeksLeft: weeks.filter((w) => w > week).length, longMatchup: weeks.length > 1, starting, teams, matchups, now }
}

// Every finished week of the regular season: [{ week, scores: Map of team to
// points, pairs: [[team, team]] }].
function readHistory(data, period) {
  const last = Math.min(period - 1, data.settings.scheduleSettings.matchupPeriodCount)
  const weeks = []
  for (let week = 1; week <= last; week++) {
    const scores = new Map()
    const pairs = []
    for (const m of data.schedule) {
      if (m.matchupPeriodId !== week) continue
      for (const side of [m.home, m.away]) if (side && side.totalPoints > 0) scores.set(side.teamId, side.totalPoints)
      if (m.home && m.away) pairs.push([m.home.teamId, m.away.teamId])
    }
    if (scores.size > 2) weeks.push({ week, scores, pairs })
  }
  return weeks
}

const ELIGIBLE = { 1: [0, 7], 2: [2, 3, 23, 7], 3: [4, 3, 5, 23, 7], 4: [6, 5, 23, 7], 5: [17], 16: [16] }
const SITTING = ['OUT', 'INJURY_RESERVE', 'SUSPENSION', 'DOUBTFUL']

// The players nobody in this league has, with projections worked out from the
// league’s own scoring. pool is players.js.
export function freeAgents(league, pool) {
  if (pool.season !== league.season || !league.scoring.length) return []
  const taken = new Set(league.teams.flatMap((t) => t.players.map((p) => p.id)))
  return Object.entries(pool.players).flatMap(([key, p]) => {
    const id = Number(key)
    const line = p.ahead[league.week]
    if (taken.has(id) || !line || SITTING.includes(p.status)) return []
    const stat = { scoringPeriodId: league.week, statSourceId: 1, statSplitTypeId: 1, appliedTotal: score(line, p.position, league.scoring) }
    const player = readPlayer({ lineupSlotId: BENCH, playerPoolEntry: { player: { id, fullName: p.name, defaultPositionId: p.position, proTeamId: p.team, eligibleSlots: ELIGIBLE[p.position], stats: [stat] } } }, league.season, league.week, league.now)
    return player.locked || player.projected <= 0 ? [] : [{ ...player, free: true, owned: p.owned, next: nextWeek(id, league, pool) }]
  }).sort((a, b) => b.projected - a.projected)
}

// What a player is projected for the week after this one, or null.
export function nextWeek(id, league, pool) {
  const p = pool.season === league.season && pool.players[id]
  const line = p && p.ahead[league.week + 1]
  return line && nfl[p.team]?.games[league.week + 1] ? score(line, p.position, league.scoring) : null
}

// A player’s last few finished weeks, scored the way this league scores.
export function recentWeeks(id, league, pool) {
  const p = pool.season === league.season && league.scoring.length && pool.players[id]
  if (!p) return []
  return p.recent.filter(([week]) => week < league.week).map(([week, actual, projected]) => ({
    week,
    actual: score(actual, p.position, league.scoring),
    projected: score(projected, p.position, league.scoring),
    carries: actual[23] || 0,
    targets: actual[58] || 0,
    passes: actual[0] || 0,
  }))
}
