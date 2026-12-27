// Plays the rest of the week many times over. It never touches the page, so it
// also runs in Node.
//
// ESPN gives one number for each player. Two things it leaves out are measured
// here from about 7,500 projections and results in 2025 and 2026:
//   1. Scoring is lopsided. A running back beats his projection only about 4
//      times in 10, and makes up for it with a few huge days.
//   2. Players in the same NFL game rise and fall together.
import { POSITIONS } from './espn.js'

export const RUNS = 20000

// How far a score lands from its projection, divided by the square root of the
// projection: 21 evenly spaced steps from the worst days to the best.
const MISSES = {
  QB: [-3.53, -2.82, -2.35, -1.88, -1.54, -1.28, -1.02, -0.81, -0.57, -0.33, -0.1, 0.14, 0.38, 0.68, 0.88, 1.23, 1.54, 1.92, 2.31, 2.9, 4.04],
  RB: [-2.89, -2.34, -2.08, -1.86, -1.64, -1.47, -1.23, -1.08, -0.9, -0.69, -0.43, -0.13, 0.1, 0.37, 0.67, 1.02, 1.41, 1.92, 2.53, 3.36, 4.87],
  WR: [-3.03, -2.49, -2.23, -2, -1.77, -1.53, -1.34, -1.1, -0.91, -0.69, -0.42, -0.13, 0.15, 0.43, 0.76, 1.12, 1.55, 2.05, 2.62, 3.49, 5.14],
  TE: [-2.84, -2.49, -2.27, -1.99, -1.72, -1.52, -1.33, -1.08, -0.89, -0.66, -0.43, -0.12, 0.15, 0.36, 0.69, 1.1, 1.59, 2.07, 2.55, 3.39, 4.96],
  K: [-2.81, -2.29, -1.88, -1.62, -1.34, -1.09, -0.95, -0.76, -0.57, -0.39, -0.14, 0.04, 0.28, 0.48, 0.7, 0.97, 1.29, 1.66, 2.01, 2.65, 3.6],
  'D/ST': [-4.53, -3.22, -2.76, -2.29, -1.85, -1.57, -1.23, -1.06, -0.64, -0.48, -0.16, 0.11, 0.39, 0.62, 1.02, 1.44, 1.92, 2.33, 2.95, 3.8, 5.15],
}

// How strongly two players’ misses move together, from -1 to 1.
const TOGETHER = { 'QB WR': 0.31, 'QB TE': 0.29, 'D/ST K': 0.19, 'D/ST QB': -0.17 }
const AGAINST = { 'D/ST QB': -0.57, 'D/ST RB': -0.3, 'D/ST K': -0.29, 'D/ST WR': -0.22, 'D/ST TE': -0.14, 'QB QB': 0.23, 'QB WR': 0.11, 'QB TE': 0.1 }

export const positionOf = (p) => POSITIONS[p.position] || ''
const left = (p) => (p.projected > 0 ? 1 - p.played : 0)
export const stillToScore = (p) => left(p) > 0

// The points expected from a player: what they have, plus what is projected
// for the rest of the game.
export const expected = (p) => (p.played > 0 ? p.actual : 0) + p.projected * left(p)

export function link(a, b) {
  const pair = [positionOf(a), positionOf(b)].sort().join(' ')
  if (!a.teamId || !b.teamId || !a.opponentId) return 0
  if (a.teamId === b.teamId) return TOGETHER[pair] || 0
  return a.opponentId === b.teamId ? AGAINST[pair] || 0 : 0
}

// The chance that a normally distributed value is below z.
function below(z) {
  const t = 1 / (1 + (0.3275911 * Math.abs(z)) / Math.SQRT2)
  const tail = 0.5 * t * Math.exp((-z * z) / 2) * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))))
  return z > 0 ? 1 - tail : tail
}

// Random numbers that come out the same every time, so the odds don’t flicker.
function normals(seed) {
  let state = seed
  const next = () => (state = (state * 48271) % 2147483647) / 2147483647
  return () => Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next())
}

// Splits a table of links into a triangle that turns independent luck into
// linked luck. If the links contradict each other they are eased until they fit.
function mixer(players) {
  for (let ease = 1; ; ease *= 0.9) {
    const rows = players.map(() => players.map(() => 0))
    let fits = true
    for (let i = 0; i < players.length && fits; i++) {
      for (let j = 0; j <= i; j++) {
        let sum = i === j ? 1 : ease * link(players[i], players[j])
        for (let k = 0; k < j; k++) sum -= rows[i][k] * rows[j][k]
        if (i !== j) rows[i][j] = sum / rows[j][j]
        else if (sum > 1e-6) rows[i][i] = Math.sqrt(sum)
        else fits = false
      }
    }
    if (fits) return rows
  }
}

// Gives every player a list of scores, one for each run. Run 12 is the same
// Sunday for everyone, so lineups can be compared run by run.
export function playOut(players) {
  const scores = new Map()
  const games = new Map()
  for (const p of players) {
    if (!stillToScore(p)) scores.set(p, new Float32Array(RUNS).fill(expected(p)))
    else {
      const key = p.kickoff && p.teamId ? [p.teamId, p.opponentId].sort((a, b) => a - b).join() : 'solo ' + p.id
      games.set(key, [...(games.get(key) || []), p])
    }
  }
  for (const [key, group] of games) {
    const rows = mixer(group)
    const random = normals([...key].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 2147483646, 7) + 1)
    const luck = group.map(() => Float32Array.from({ length: RUNS }, random))
    group.forEach((p, i) => {
      const steps = MISSES[positionOf(p)] || MISSES.K
      const base = expected(p)
      const spread = Math.sqrt(p.projected * left(p))
      const list = new Float32Array(RUNS)
      for (let run = 0; run < RUNS; run++) {
        let z = 0
        for (let j = 0; j <= i; j++) z += rows[i][j] * luck[j][run]
        const at = Math.max(0, Math.min(steps.length - 1.001, below(z) * steps.length - 0.5))
        const step = Math.floor(at)
        list[run] = base + spread * (steps[step] + (steps[step + 1] - steps[step]) * (at - step))
      }
      scores.set(p, list)
    })
  }
  return scores
}

// A few points of luck for the weeks of a long matchup that haven’t begun.
export function laterWeeks(average, weeks, seed) {
  const random = normals(seed)
  const swing = average * 0.22 * Math.sqrt(weeks)
  return Float32Array.from({ length: RUNS }, () => (weeks ? average * weeks + swing * random() : 0))
}

// The score that a given share of the runs come in under.
export function quantile(list, share) {
  const sorted = Float32Array.from(list).sort()
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))]
}
