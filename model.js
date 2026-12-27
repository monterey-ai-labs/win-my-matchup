// Works out who wins, and what would help. It never touches the page, so it
// also runs in Node.
//
// ESPN’s projection is the middle of what a player might score. The spread
// around it comes from comparing about 4,000 projections with what those
// players really scored in weeks 1 to 15 of 2026.
import { BENCH, INJURED, POSITIONS } from './espn.js'

// Variance is base + slope × projection, for each position.
const SPREAD = { QB: [30, 2.1], RB: [0, 4.6], WR: [0, 5], TE: [9.6, 2.3], K: [29, 0], 'D/ST': [35, 0] }
const OTHER = [4, 3]
// How much a whole team’s score moves from one week to the next.
const WEEKLY_SWING = 0.22

export const isStarter = (p) => p.slot !== BENCH && p.slot !== INJURED
export const positionOf = (p) => POSITIONS[p.position] || ''

// Where one player ends up: the points expected, and how unsure that is.
export function outlook(p) {
  const left = 1 - p.played
  const mean = (p.played > 0 ? p.actual : 0) + p.projected * left
  if (p.projected <= 0 || left <= 0) return { mean, variance: 0 }
  const [base, slope] = SPREAD[positionOf(p)] || OTHER
  return { mean, variance: (base + slope * p.projected) * left }
}

export function teamOutlook(team, weeksLeft = 0, starters = team.players.filter(isStarter)) {
  let mean = team.banked + team.average * weeksLeft
  let variance = (team.average * WEEKLY_SWING) ** 2 * weeksLeft
  for (const p of starters) {
    const o = outlook(p)
    mean += o.mean
    variance += o.variance
  }
  return { mean, variance }
}

// The chance that a normally distributed value is below z.
function below(z) {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2)
  const tail = 0.5 * t * Math.exp((-z * z) / 2) * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))))
  return z > 0 ? 1 - tail : tail
}

export function winChance(mine, theirs) {
  const lead = mine.mean - theirs.mean
  const variance = mine.variance + theirs.variance
  if (variance < 1e-6) return lead > 0 ? 1 : lead < 0 ? 0 : 0.5
  return below(lead / Math.sqrt(variance))
}

// Finds every player a slot they are allowed in, moving as few as possible.
// spot is a Map of where people are now; anyone missing from it is coming off
// the bench. Players whose game has started never move. Returns a Map of
// player to slot, or null if they don’t fit.
export function fit(players, starting, spot) {
  const holder = Array(starting.length).fill(null)
  const waiting = []
  for (const p of players) {
    const at = starting.findIndex((slot, i) => !holder[i] && slot === spot.get(p))
    if (at >= 0) holder[at] = p
    else waiting.push(p)
  }
  for (const p of waiting) {
    // Look outward from the new player, so the shortest chain of moves wins.
    const queue = [{ player: p, from: null }]
    const seen = new Set()
    let end = null
    for (const step of queue) {
      for (let i = 0; i < starting.length && !end; i++) {
        if (seen.has(i) || holder[i]?.locked || !step.player.slots.includes(starting[i])) continue
        seen.add(i)
        const next = { player: holder[i], from: step, at: i }
        if (holder[i]) queue.push(next)
        else end = next
      }
      if (end) break
    }
    if (!end) return null
    for (let step = end; step.from; step = step.from) holder[step.at] = step.from.player
  }
  return new Map(holder.flatMap((p, i) => (p ? [[p, starting[i]]] : [])))
}

// Finds the lineup changes worth making, best first. Each one is a legal
// lineup on its own once the changes before it are made.
export function improve(team, starting, smallest = 0.5) {
  let starters = team.players.filter(isStarter)
  let bench = team.players.filter((p) => p.slot === BENCH && !p.locked)
  let spot = new Map(starters.map((p) => [p, p.slot])) // where everyone is after each change
  const changes = []
  while (changes.length < 12) {
    let best = null
    const outs = starters.filter((p) => !p.locked)
    if (starters.length < starting.length) outs.push(null) // an empty slot
    for (const add of bench) {
      for (const drop of outs) {
        const gain = outlook(add).mean - (drop ? outlook(drop).mean : 0)
        if (gain < smallest || (best && gain <= best.gain)) continue
        const lineup = starters.filter((p) => p !== drop).concat(add)
        const slots = fit(lineup, starting, spot)
        if (slots) best = { add, drop, gain, lineup, slots, slot: slots.get(add) }
      }
    }
    if (!best) break
    best.moves = [...best.slots].filter(([p, slot]) => p !== best.add && spot.get(p) !== slot)
    spot = best.slots
    changes.push(best)
    starters = best.lineup
    bench = bench.filter((p) => p !== best.add)
  }
  return { changes, starters }
}

export function predict(league, teamId) {
  const team = (id) => league.teams.find((t) => t.id === id)
  const pair = league.matchups.find((m) => m.includes(teamId))
  if (!pair) return null
  const me = team(teamId)
  const them = team(pair.find((id) => id !== teamId))
  const mine = teamOutlook(me, league.weeksLeft)
  const theirs = teamOutlook(them, league.weeksLeft)
  const chance = winChance(mine, theirs)

  const better = improve(me, league.starting)
  let before = chance
  for (const change of better.changes) {
    change.before = before
    change.after = before = winChance(teamOutlook(me, league.weeksLeft, change.lineup), theirs)
  }
  const theirBetter = improve(them, league.starting)
  const theirBest = teamOutlook(them, league.weeksLeft, theirBetter.starters)

  return {
    me, them, mine, theirs, chance,
    changes: better.changes,
    best: before,
    theirGain: theirBest.mean - theirs.mean,
    ifTheyFix: winChance(teamOutlook(me, league.weeksLeft, better.starters), theirBest),
    swing: swingPlayers(me, them, mine, theirs),
    thin: thinSpot(league, me),
    stale: [...me.players, ...them.players].some((p) => p.stale),
  }
}

// The players still to come who move the result most: the chance of winning
// if they have a good day, and if they have a bad one.
function swingPlayers(me, them, mine, theirs) {
  const all = [...me.players.map((p) => [p, true]), ...them.players.map((p) => [p, false])]
  return all
    .filter(([p]) => isStarter(p) && outlook(p).variance > 0)
    .map(([player, isMine]) => {
      const { mean, variance } = outlook(player)
      const spread = Math.sqrt(variance)
      const low = Math.max(player.played > 0 ? player.actual : 0, mean - spread)
      const given = (points) => {
        const side = isMine ? mine : theirs
        const known = { mean: side.mean - mean + points, variance: side.variance - variance }
        return isMine ? winChance(known, theirs) : winChance(mine, known)
      }
      const high = mean + spread
      return { player, isMine, low, high, ifLow: given(low), ifHigh: given(high) }
    })
    .sort((a, b) => Math.abs(b.ifHigh - b.ifLow) - Math.abs(a.ifHigh - a.ifLow))
    .slice(0, 4)
}

// The position where this team is furthest behind the rest of the league.
function thinSpot(league, me) {
  const rivals = league.teams.filter((t) => t.players.length)
  if (rivals.length < 4) return null
  const strength = (team, position, count) =>
    team.players
      .filter((p) => positionOf(p) === position)
      .map((p) => p.projected)
      .sort((a, b) => b - a)
      .slice(0, count)
      .reduce((sum, points) => sum + points, 0)
  const needed = { QB: [0, 1], RB: [2], WR: [4], TE: [6] }
  const spots = Object.entries(needed).flatMap(([position, slots]) => {
    const count = league.starting.filter((s) => slots.includes(s)).length
    if (!count) return []
    const own = strength(me, position, count)
    const scores = rivals.map((t) => strength(t, position, count)).sort((a, b) => a - b)
    const middle = (scores[Math.floor((scores.length - 1) / 2)] + scores[Math.ceil((scores.length - 1) / 2)]) / 2
    return [{ position, own, middle, rank: scores.filter((s) => s > own + 1e-9).length + 1, of: rivals.length }]
  })
  const worst = spots.sort((a, b) => b.middle - b.own - (a.middle - a.own))[0]
  return worst && worst.middle - worst.own >= 1.5 ? worst : null
}
