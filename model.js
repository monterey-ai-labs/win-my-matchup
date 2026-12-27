// Works out who wins, and what would help. It never touches the page, so it
// also runs in Node. The odds come from simulate.js.
import { BENCH, INJURED } from './espn.js'
import { RUNS, expected, laterWeeks, link, playOut, positionOf, quantile, stillToScore } from './simulate.js'

export { expected, positionOf, stillToScore }
export const isStarter = (p) => p.slot !== BENCH && p.slot !== INJURED
const FLEXIBLE = [3, 5, 7, 23]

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

// Finds the best lineup by projected points, best change first. Each one is a
// legal lineup on its own once the changes before it are made. worth(lineup)
// can put a different value on a lineup.
export function improve(team, starting, { smallest = 0.5, worth = (lineup) => lineup.reduce((sum, p) => sum + expected(p), 0) } = {}) {
  let starters = team.players.filter(isStarter)
  let bench = team.players.filter((p) => p.slot === BENCH && !p.locked)
  let spot = new Map(starters.map((p) => [p, p.slot])) // where everyone is after each change
  let value = worth(starters)
  const changes = []
  while (changes.length < 12) {
    let best = null
    const outs = starters.filter((p) => !p.locked)
    if (starters.length < starting.length) outs.push(null) // an empty slot
    for (const add of bench) {
      for (const drop of outs) {
        const lineup = starters.filter((p) => p !== drop).concat(add)
        const gain = worth(lineup) - value
        if (gain < smallest || (best && gain <= best.gain)) continue
        const slots = fit(lineup, starting, spot)
        if (slots) best = { add, drop, gain, lineup, slots, slot: slots.get(add) }
      }
    }
    if (!best) break
    best.moves = [...best.slots].filter(([p, slot]) => p !== best.add && spot.get(p) !== slot)
    spot = best.slots
    value += best.gain
    changes.push(best)
    starters = best.lineup
    bench = bench.filter((p) => p !== best.add)
  }
  return { changes, starters, spot }
}

const add = (lists, start) => {
  const total = Float32Array.from(start)
  for (const list of lists) for (let run = 0; run < RUNS; run++) total[run] += list[run]
  return total
}
const average = (list) => list.reduce((sum, n) => sum + n, 0) / list.length

// The share of runs that are won, counting only those where when(run) holds.
function share(mine, theirs, when) {
  let won = 0
  let runs = 0
  for (let run = 0; run < RUNS; run++) {
    if (when && !when(run)) continue
    runs++
    const lead = mine[run] - theirs[run]
    won += lead > 0.005 ? 1 : lead < -0.005 ? 0 : 0.5
  }
  return runs ? won / runs : 0.5
}

// Everything the page says about a matchup. free is a list from freeAgents().
export function predict(league, teamId, free = []) {
  const team = (id) => league.teams.find((t) => t.id === id)
  const pair = league.matchups.find((m) => m.includes(teamId))
  if (!pair) return null
  const me = team(teamId)
  const them = team(pair.find((id) => id !== teamId))
  const pickups = shortlist(free)
  const scores = playOut([...me.players, ...them.players, ...pickups])
  const later = new Map([me, them].map((t, i) => [t, laterWeeks(t.average, league.weeksLeft, 11 + i)]))
  const total = (t, starters = t.players.filter(isStarter)) => add(starters.map((p) => scores.get(p)), later.get(t).map((n) => n + t.banked))

  const mine = total(me)
  const theirs = total(them)
  const chance = share(mine, theirs)

  // My changes are picked for the chance of winning, not for points.
  const better = improve(me, league.starting, { smallest: 0.007, worth: (lineup) => share(total(me, lineup), theirs) })
  let before = chance
  for (const change of better.changes) {
    change.before = before
    change.after = before = share(total(me, change.lineup), theirs)
    change.contrarian = change.drop && expected(change.add) < expected(change.drop) - 0.05
  }
  const best = total(me, better.starters)
  const theirBetter = improve(them, league.starting)
  const theirBest = total(them, theirBetter.starters)

  const starters = [...me.players.filter(isStarter), ...them.players.filter(isStarter)]
  const isMine = (p) => me.players.includes(p)
  const live = starters.filter(stillToScore)
  return {
    me, them, chance, scores,
    mine: { mean: average(mine), low: quantile(mine, 0.1), high: quantile(mine, 0.9), list: mine },
    theirs: { mean: average(theirs), low: quantile(theirs, 0.1), high: quantile(theirs, 0.9), list: theirs },
    over: !live.length && !league.weeksLeft,
    changes: better.changes,
    best: before,
    theirGain: average(theirBest) - average(theirs),
    ifTheyFix: share(best, theirBest),
    swing: swingPlayers(live, isMine, scores, mine, theirs),
    games: bigGames(live, isMine, scores, mine, theirs),
    path: { win: path(live, isMine, scores, mine, theirs, true), lose: path(live, isMine, scores, mine, theirs, false) },
    links: links(live, isMine, scores),
    pickups: pickupsWorthMaking(league, me, better, pickups, (lineup) => share(total(me, lineup), theirs), before),
    late: keepFlexOpen(better.starters, better.spot),
    thin: thinSpot(league, me),
    luck: luck(league, me, them),
    stale: [...me.players, ...them.players].some((p) => p.stale),
  }
}

// The players still to come who move the result most: the chance of winning
// after their worst quarter of days, and after their best.
function swingPlayers(live, isMine, scores, mine, theirs) {
  return live
    .map((player) => {
      const list = scores.get(player)
      const [low, high] = [quantile(list, 0.25), quantile(list, 0.75)]
      return {
        player, isMine: isMine(player), low, high,
        ifLow: share(mine, theirs, (run) => list[run] <= low),
        ifHigh: share(mine, theirs, (run) => list[run] >= high),
      }
    })
    .sort((a, b) => Math.abs(b.ifHigh - b.ifLow) - Math.abs(a.ifHigh - a.ifLow))
    .slice(0, 6)
}

// The NFL games that matter most to this matchup. swing is how much further
// ahead you are when a game goes your way than when it doesn’t.
function bigGames(live, isMine, scores, mine, theirs) {
  const games = new Map()
  for (const p of live) {
    if (!p.kickoff) continue
    const key = [p.teamId, p.opponentId].sort((a, b) => a - b).join()
    if (!games.has(key)) games.set(key, { key, teams: p.home ? [p.opponentId, p.teamId] : [p.teamId, p.opponentId], kickoff: p.kickoff, live: p.state === 'live', players: [] })
    games.get(key).players.push({ player: p, isMine: isMine(p) })
  }
  return [...games.values()]
    .map((game) => {
      const net = add(game.players.map(({ player, isMine }) => (isMine ? scores.get(player) : scores.get(player).map((n) => -n))), new Float32Array(RUNS))
      const middle = quantile(net, 0.5)
      const good = share(mine, theirs, (run) => net[run] >= middle)
      const bad = share(mine, theirs, (run) => net[run] < middle)
      return { ...game, good, bad, swing: good - bad }
    })
    .sort((a, b) => b.swing - a.swing)
}

// The three things that would do the most to win (or lose) it, one after the
// other. Each is close to a coin flip, so this is a likely story, not a miracle.
function path(live, isMine, scores, mine, theirs, winning) {
  const steps = []
  const met = new Uint8Array(RUNS).fill(1)
  const left = [...live]
  while (steps.length < 3 && left.length) {
    let best = null
    for (const player of left) {
      const list = scores.get(player)
      const middle = Math.max(1, Math.round(quantile(list, 0.5)))
      const over = isMine(player) === winning
      const holds = (run) => met[run] && (over ? list[run] >= middle : list[run] < middle)
      const chance = share(mine, theirs, holds)
      if (!best || (winning ? chance > best.chance : chance < best.chance)) best = { player, isMine: isMine(player), over, points: middle, chance, holds }
    }
    for (let run = 0; run < RUNS; run++) if (!best.holds(run)) met[run] = 0
    left.splice(left.indexOf(best.player), 1)
    steps.push(best)
  }
  return { steps, often: met.reduce((sum, n) => sum + n, 0) / RUNS }
}

// Starters whose scores are tied together because they share an NFL game, with
// what the second one averages when the first has a great or an awful day.
function links(live, isMine, scores) {
  const found = []
  live.forEach((a, i) => live.slice(i + 1).forEach((b) => {
    const strength = link(a, b)
    if (Math.abs(strength) < 0.14 || (!isMine(a) && !isMine(b))) return
    // Lead with the quarterback, or failing that the defense.
    const [first, second] = [a, b].sort((x, y) => ['QB', 'D/ST'].includes(positionOf(y)) - ['QB', 'D/ST'].includes(positionOf(x)) || (positionOf(x) === 'QB' ? -1 : 1))
    const lead = scores.get(first)
    const [low, high] = [quantile(lead, 0.25), quantile(lead, 0.75)]
    const when = (test) => average(scores.get(second).filter((_, run) => test(lead[run])))
    found.push({ first, second, strength, mine: [isMine(first), isMine(second)], ifLow: when((n) => n <= low), ifHigh: when((n) => n >= high) })
  }))
  return found.sort((a, b) => Math.abs(b.strength) - Math.abs(a.strength)).slice(0, 4)
}

const shortlist = (free) => ['QB', 'RB', 'WR', 'TE', 'K', 'D/ST'].flatMap((position) => free.filter((p) => positionOf(p) === position).slice(0, 6))

// Free agents who would raise the chance of winning on top of the best lineup.
function pickupsWorthMaking(league, me, better, pickups, chanceWith, now) {
  return pickups
    .map((add) => {
      let best = null
      for (const drop of [...better.starters.filter((p) => !p.locked), ...(better.starters.length < league.starting.length ? [null] : [])]) {
        const lineup = better.starters.filter((p) => p !== drop).concat(add)
        const chance = chanceWith(lineup)
        if ((!best || chance > best.chance) && fit(lineup, league.starting, better.spot)) best = { add, drop, chance, gain: chance - now }
      }
      return best
    })
    .filter((p) => p && p.gain >= 0.007)
    .sort((a, b) => b.gain - a.gain)
    .filter((p, i, all) => all.slice(0, i).filter((q) => positionOf(q.add) === positionOf(p.add)).length < 2)
    .slice(0, 4)
}

// Someone who plays early shouldn’t sit in a flex spot that a later player
// could hold: if there is a surprise before the late game, the flex is the
// spot that takes the most replacements.
function keepFlexOpen(starters, spot) {
  let best = null
  for (const early of starters) {
    const slot = spot.get(early)
    if (!FLEXIBLE.includes(slot) || early.locked || !early.kickoff) continue
    for (const late of starters) {
      const from = spot.get(late)
      if (late.locked || !late.kickoff || late.kickoff - early.kickoff < 36e5 || FLEXIBLE.includes(from)) continue
      if (!late.slots.includes(slot) || !early.slots.includes(from)) continue
      if (!best || late.kickoff > best.late.kickoff) best = { early, late, slot, from }
    }
  }
  return best
}

// How each team would have done if it had played everyone every week. That
// takes the schedule out of the record.
export function luck(league, me, them) {
  const weeks = league.history
  if (weeks.length < 3) return null
  const table = league.teams.map((team) => {
    let deserved = 0
    let won = 0
    let games = 0
    for (const { scores, pairs } of weeks) {
      const pair = pairs.find((p) => p.includes(team.id))
      const own = scores.get(team.id)
      const other = pair && scores.get(pair.find((id) => id !== team.id))
      if (own === undefined || other === undefined || !pair) continue
      const rivals = [...scores].filter(([id]) => id !== team.id)
      deserved += rivals.reduce((sum, [, points]) => sum + (own > points ? 1 : own === points ? 0.5 : 0), 0) / rivals.length
      won += own > other ? 1 : own === other ? 0.5 : 0
      games++
    }
    return { team, deserved, won, games, luck: won - deserved }
  }).filter((row) => row.games)
  table.sort((a, b) => b.deserved - a.deserved)
  const own = table.find((row) => row.team === me)
  const rival = table.find((row) => row.team === them)
  if (!own || !rival) return null
  const middleOf = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)]
  return {
    table, own, rival,
    weeks: weeks.filter(({ scores }) => scores.has(me.id)).map(({ week, scores, pairs }) => {
      const pair = pairs.find((p) => p.includes(me.id))
      const against = pair ? pair.find((id) => id !== me.id) : null
      return {
        week, points: scores.get(me.id), against: against && scores.get(against), rival: league.teams.find((t) => t.id === against)?.name,
        middle: middleOf([...scores.values()]),
        rank: [...scores.values()].filter((n) => n > scores.get(me.id)).length + 1, of: scores.size,
      }
    }),
  }
}

// What one player might do: a bad day, a typical one, a great one, and the
// chance of beating ESPN’s projection.
export function range(player, scores) {
  const list = scores.get(player) || playOut([player]).get(player)
  let beats = 0
  for (const n of list) if (n >= player.projected) beats++
  return { low: quantile(list, 0.1), middle: quantile(list, 0.5), high: quantile(list, 0.9), beats: beats / RUNS }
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
