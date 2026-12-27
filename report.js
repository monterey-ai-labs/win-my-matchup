// Draws the matchup. The numbers come from model.js.
import { BENCH, INJURED, SLOTS, nextWeek, recentWeeks } from './espn.js'
import { expected, isStarter, positionOf, range, stillToScore } from './model.js'
import { clock, colors, el, face, hasPhoto, percent, photo, points, surname, teamName } from './draw.js'
import { photos } from './photos.js'

const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`
const section = (id, title, lead, ...children) => el('section', { id }, el('h3', {}, title), lead && el('p', { class: 'lead' }, lead), ...children)

export function report(league, p, { sample, pool }) {
  const card = (player) => openCard(player, league, p, pool)
  const parts = [
    ['moves', 'Moves', moves(p)],
    ['path', 'Path to victory', !p.over && p.path.win.steps.length === 3 && story(p, card)],
    ['watch', 'What to watch', p.games.length > 0 && watch(p, card)],
    ['linked', 'Linked players', p.links.length > 0 && linked(p, card)],
    ['luck', 'Luck', p.luck && luckReport(p, sample)],
    ['decides', 'Who decides it', p.swing.length > 0 && swing(p, card)],
    ['lineups', 'Lineups', lineups(league, p, card)],
  ].filter(([, , part]) => part)
  return [
    p.stale || (!sample && Date.now() - league.now > 3 * 36e5) ? el('p', { class: 'warning' }, `These scores are from ${clock(league.now)}. Press Update for the latest.`) : null,
    poster(league, p, sample),
    endings(p),
    el('nav', { 'aria-label': 'On this page' }, parts.map(([id, name]) => el('button', { type: 'button', onclick: () => document.getElementById(id).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, name))),
    ...parts.map(([, , part]) => part),
    about(league, pool),
  ].filter(Boolean)
}

// ---- The poster ----

function poster(league, p, sample) {
  const headline = !p.over ? 'to win' : p.chance === 1 ? 'You won' : p.chance === 0 ? 'You lost' : 'A tie'
  const stars = (team) => team.players.filter((x) => isStarter(x) && hasPhoto(x)).sort((a, b) => stillToScore(b) - stillToScore(a) || b.projected - a.projected).slice(0, 2)
  const side = (team, outcome, who) => {
    const now = team.banked + team.players.filter(isStarter).reduce((sum, x) => sum + (x.state === 'before' ? 0 : x.actual), 0)
    const left = team.players.filter((x) => isStarter(x) && stillToScore(x)).length
    return el('div', { class: 'side ' + who },
      el('div', { class: 'cut' }, stars(team).map((x) => el('img', { src: photo(x), alt: x.name }))),
      el('div', { class: 'plate' },
        el('h3', {}, team.name),
        el('p', { class: 'final' }, points(outcome.mean), el('small', {}, p.over ? ' final' : ' expected')),
        el('p', {}, `${points(now)} so far, ${left} still to score`)))
  }
  const where = el('p', { class: 'where' }, `${league.name}, week ${league.week}. ${sample ? 'A made-up league with real players, frozen ' : 'As of '}${clock(league.now)}.`)
  return el('div', {}, where, el('div', { class: 'poster' },
    el('h2', { class: 'chance' }, p.over ? '' : el('b', {}, percent(p.chance)), ' ', el('span', {}, headline)),
    side(p.me, p.mine, 'you'), side(p.them, p.theirs, 'them'),
    field(p)))
}

// A football field where the ball sits at your chance of winning. The right
// end zone is a win.
function field(p) {
  const at = (yard) => 60 + yard * 8.8
  const ball = at(Math.min(98, Math.max(2, p.chance * 100)))
  const best = at(Math.min(98, p.best * 100))
  const box = el('div', { class: 'field' })
  box.innerHTML = `
    <svg viewBox="0 0 1000 150" role="img" aria-label="${percent(p.chance)} of the way to a win">
      <rect class="turf" width="1000" height="150"/>
      ${[0, 2, 4, 6, 8].map((i) => `<rect class="stripe" x="${at(i * 10)}" width="88" height="150"/>`).join('')}
      <rect class="zone" width="60" height="150"/><rect class="zone win" x="940" width="60" height="150"/>
      <text class="end" transform="translate(41 75) rotate(-90)">LOSE</text><text class="end win" transform="translate(959 75) rotate(90)">WIN</text>
      ${Array.from({ length: 9 }, (_, i) => (i + 1) * 10).map((y) => `<path class="yard" d="M${at(y)} 0V150"/><text class="number" x="${at(y)}" y="140">${y}</text>`).join('')}
      ${p.best - p.chance >= 0.01 ? `<path class="gain" d="M${ball} 62H${best}"/><path class="marker" d="M${best} 0V150"/>` : ''}
      <g class="ball" style="--from:${at(50) - ball}px"><g transform="translate(${ball} 62)">
        <path class="leather" d="M-44 0C-26-32 26-32 44 0 26 32-26 32-44 0Z"/><path class="lace" d="M-17 0H17M-10-7V7M0-7V7M10-7V7"/>
      </g></g>
    </svg>`
  if (p.best - p.chance >= 0.01) box.append(el('p', { class: 'fine' }, `The yellow line is where the moves below get you: ${percent(p.best)}.`))
  return box
}

// How often the matchup ends at each margin.
function endings(p) {
  if (p.over) return null
  const size = 5
  const reach = 70
  const bins = Array(reach * 2 / size).fill(0)
  p.mine.list.forEach((n, i) => bins[Math.max(0, Math.min(bins.length - 1, Math.floor((n - p.theirs.list[i] + reach) / size)))]++)
  const most = Math.max(...bins)
  const runs = p.mine.list.length
  const close = p.mine.list.reduce((sum, n, i) => sum + (Math.abs(n - p.theirs.list[i]) < 5 ? 1 : 0), 0) / runs
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' })
  const rest = () => (readout.textContent = `${percent(close)} of the time it comes down to less than 5 points.`)
  rest()
  const bars = bins.map((n, i) => {
    const from = i * size - reach
    const wins = from >= 0
    const [a, b] = wins ? [from, from + size] : [-from - size, -from]
    const edge = i === 0 || i === bins.length - 1
    const say = `${wins ? 'Win' : 'Lose'} by ${edge ? a + ' or more' : a + ' to ' + b}: ${n / runs < 0.01 ? 'under 1%' : percent(n / runs)}`
    return el('span', { class: 'bin ' + (wins ? 'you' : 'them'), title: say, onpointerenter: () => (readout.textContent = say), onpointerleave: rest }, el('i', { style: `height:${(n / most) * 100}%;animation-delay:${i * 14}ms` }))
  })
  return el('section', { class: 'endings' }, el('h3', {}, '20,000 endings'), readout,
    el('div', { class: 'bins', role: 'img', 'aria-label': `You win ${percent(p.chance)} of 20,000 simulated endings.` }, bars),
    el('div', { class: 'scale' }, el('span', {}, 'Lose by 70'), el('span', {}, 'Lose by 35'), el('span', {}, 'Even'), el('span', {}, 'Win by 35'), el('span', {}, 'Win by 70')))
}

// ---- Moves ----

function moves(p) {
  const cards = p.changes.map((c) => swap(c, {
    from: c.before, to: c.after,
    tag: c.contrarian ? 'Fewer points, better odds' : null,
    text: reason(c) + shuffle(c) + (c.contrarian ? ` ${surname(c.add)} still wins you more often, because of how these scores rise and fall together.` : ''),
  }))
  const pickups = p.pickups.map((c) => swap(c, {
    from: p.best, to: c.chance, tag: 'Free agent',
    text: `${reason(c)}${c.add.next ? ` Projected for ${points(c.add.next)} next week.` : ''} On ${c.add.owned}% of ESPN teams.`,
  }))
  const notes = []
  const waiting = p.me.players.filter((x) => isStarter(x) && !x.locked && x.projected > 0)
  if (!p.changes.length && waiting.length) notes.push(['Leave your lineup alone', 'No swap from your bench raises your chance.'])
  if (!p.changes.length && !waiting.length && !p.over) notes.push(['Your lineup is locked', 'Everyone you started has kicked off, so there’s nothing left to change.'])
  for (const x of p.me.players) {
    if (isStarter(x) && !x.locked && x.projected <= 0 && !p.changes.some((c) => c.drop === x)) notes.push([`Find a replacement for ${x.name}`, `${x.state === 'bye' ? 'There’s no game this week' : 'ESPN projects no points'}, and nobody on your bench fits the spot.`])
  }
  if (p.late) {
    const { early, late, slot, from } = p.late
    notes.push([`Swap ${surname(early)} and ${surname(late)}’s spots`, `Put ${surname(early)} at ${SLOTS[from]} and ${surname(late)} at ${SLOTS[slot]}. ${surname(late)} plays later (${clock(late.kickoff)}), so if they’re ruled out you can replace them with more kinds of player.`])
  }
  if (p.theirGain >= 2) notes.push([`${p.them.name} left points on the bench`, `They could gain ${points(p.theirGain)}. If you both set your best lineup, your chance is ${percent(p.ifTheyFix)}.`])
  if (p.thin) {
    const what = { QB: 'quarterback', RB: 'running back', WR: 'receiver', TE: 'tight end' }[p.thin.position]
    notes.push([`You’re thin at ${what}`, `You rank ${p.thin.rank} of ${p.thin.of} in the league there this week, ${points(p.thin.middle - p.thin.own)} points behind the middle team.`])
  }
  if (!cards.length && !pickups.length && !notes.length) return null
  return section('moves', 'Moves', p.changes.length ? `Ranked by how much they raise your chance of winning, not just your points. Make them all and you go from ${percent(p.chance)} to ${percent(p.best)}.` : null,
    cards.length > 0 && el('div', { class: 'swaps' }, cards),
    pickups.length > 0 && el('div', {}, el('h4', { class: 'sub' }, 'Nobody in your league has them'), el('div', { class: 'swaps free' }, pickups)),
    notes.length > 0 && el('ul', { class: 'notes' }, notes.map(([title, text]) => el('li', {}, el('h4', {}, title), el('p', {}, text)))))
}

function swap({ add, drop, slot }, { from, to, tag, text }) {
  const gain = Math.round(to * 100) - Math.round(from * 100)
  return el('article', { class: 'swap' },
    el('div', { class: 'pair' }, drop && face(drop, 'out'), face(add, 'in')),
    el('div', { class: 'words' },
      tag && el('span', { class: 'tag' }, tag),
      el('h4', {}, drop ? `Start ${add.name} over ${drop.name}` : `Start ${add.name} in your empty ${SLOTS[slot] || 'lineup'} spot`),
      el('p', {}, text)),
    el('p', { class: 'boost' }, el('b', {}, gain >= 1 ? `+${gain}` : '<1'), ' points of win chance'))
}

function reason({ add, drop }) {
  if (drop?.state === 'bye') return `${surname(drop)} has no game this week.`
  if (drop && drop.projected <= 0) return `ESPN projects nothing for ${surname(drop)}.`
  return `${surname(add)} projects for ${points(add.projected)}${drop ? ` and ${surname(drop)} for ${points(drop.projected)}` : ''}.`
}

// Some changes only fit if someone else moves to another spot.
function shuffle({ add, slot, moves }) {
  if (!moves?.length) return ''
  return ` To make it fit, put ${surname(add)} at ${SLOTS[slot]} and move ${moves.map(([p, to]) => `${surname(p)} to ${SLOTS[to]}`).join(' and ')}.`
}

// ---- Path to victory ----

function story(p, card) {
  const list = el('ol', { class: 'path' })
  const often = el('p', { class: 'fine' })
  const draw = (which) => {
    const { steps, often: share } = p.path[which]
    list.className = 'path ' + which
    list.replaceChildren(
      el('li', { class: 'start' }, el('b', {}, percent(p.chance)), el('span', {}, 'Right now')),
      ...steps.map((s) => el('li', {},
        el('button', { type: 'button', class: 'plain', onclick: () => card(s.player) }, face(s.player, 'big')),
        el('b', {}, percent(s.chance)),
        el('span', {}, el('strong', {}, `${surname(s.player)} ${s.over ? 'scores' : 'stays under'} ${s.points}${s.over ? ' or more' : ''}`), el('small', {}, s.isMine ? 'Yours' : 'Theirs')))))
    often.textContent = `All three happen together about 1 time in ${Math.max(2, Math.round(1 / share))}.`
    for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.which === which))
  }
  const tabs = el('div', { class: 'tabs' }, [['win', 'How you win'], ['lose', 'How you lose']].map(([which, name]) => {
    const b = el('button', { type: 'button', onclick: () => draw(which) }, name)
    b.dataset.which = which
    return b
  }))
  draw('win')
  return section('path', 'Path to victory', 'The three results that would change your odds most, one after the other. Each is about a coin flip.', tabs, list, often)
}

// ---- What to watch ----

function watch(p, card) {
  const games = p.games.slice(0, 6)
  return section('watch', 'What to watch', 'The NFL games ranked by how much they swing your matchup, and who to root for in each.',
    el('ol', { class: 'games' }, games.map((g, i) => {
      const group = (isMine, title) => {
        const list = g.players.filter((x) => x.isMine === isMine)
        return list.length > 0 && el('div', { class: isMine ? 'you' : 'them' }, el('small', {}, title), list.map(({ player }) => el('button', { type: 'button', class: 'chip', onclick: () => card(player) }, face(player), surname(player))))
      }
      return el('li', {},
        el('div', { class: 'match' }, el('span', { class: 'club', style: colors(g.teams[0]) }, teamName(g.teams[0])), el('span', { class: 'club', style: colors(g.teams[1]) }, teamName(g.teams[1])), el('small', {}, g.live ? 'On now' : clock(g.kickoff))),
        el('div', { class: 'roots' }, group(true, 'Root for'), group(false, 'Root against')),
        el('div', { class: 'stake' }, i === 0 && el('span', { class: 'tag' }, 'Biggest game'), bar(g.bad, g.good), el('p', { class: 'ends' }, el('span', {}, `Goes badly: ${percent(g.bad)}`), el('span', {}, `Goes well: ${percent(g.good)}`))))
    })))
}

// A track from 0 to 100% with the stretch between two chances filled in.
function bar(low, high, who = 'you') {
  return el('div', { class: 'range ' + who }, el('i', { style: `left:${Math.min(low, high) * 100}%;right:${100 - Math.max(low, high) * 100}%` }))
}

// ---- Linked players ----

function linked(p, card) {
  return section('linked', 'Linked players', 'Players in the same NFL game rise and fall together. ESPN adds up projections as if they didn’t.',
    el('div', { class: 'links' }, p.links.map((k) => {
      const [a, b] = [k.first, k.second]
      const both = k.mine[0] && k.mine[1]
      const together = k.strength > 0
      const title = both ? (together ? 'Boom or bust together' : 'Working against each other') : together ? 'They cancel out' : 'One’s gain is the other’s loss'
      const meaning = both
        ? together ? 'That makes your score swing more, which helps when you’re behind and hurts when you’re ahead.' : 'You’re unlikely to get a big day from both.'
        : together ? `A big day for ${surname(k.mine[0] ? b : a)} costs you less, because ${surname(k.mine[0] ? a : b)} usually shares in it.` : 'This one swings your matchup twice as hard.'
      return el('article', { class: 'link-card' },
        el('div', { class: 'pair' }, el('button', { type: 'button', class: 'plain', onclick: () => card(a) }, face(a)), el('button', { type: 'button', class: 'plain', onclick: () => card(b) }, face(b))),
        el('div', {}, el('h4', {}, title),
          el('p', {}, `When ${k.mine[0] ? 'your' : 'their'} ${surname(a)} has a great day, ${k.mine[1] ? 'your' : 'their'} ${surname(b)} averages ${points(k.ifHigh)}. After an awful one, ${points(k.ifLow)}. ${meaning}`)))
    })))
}

// ---- Luck ----

function luckReport(p, sample) {
  const { own, rival, table, weeks } = p.luck
  const lucky = (row, who) => row.luck >= 0.75 ? `${points(row.luck)} more wins than ${who} earned` : row.luck <= -0.75 ? `${points(-row.luck)} fewer wins than ${who} earned` : `about the record ${who} earned`
  const rank = (row) => table.indexOf(row) + 1
  const robbed = weeks.filter((w) => w.against > w.points && w.rank <= w.of / 2)
  const stolen = weeks.filter((w) => w.points > w.against && w.rank > w.of / 2)
  const best = Math.max(...weeks.map((w) => Math.max(w.points, w.against || 0)))
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' })
  const rest = () => (readout.textContent = `You lost ${count(robbed.length, 'week')} with a top-half score, and won ${count(stolen.length, 'week')} with a bottom-half one.`)
  rest()
  const tile = (row, who, name) => el('div', { class: 'tile ' + who }, el('h4', {}, name), el('p', { class: 'final' }, points(row.deserved), el('small', {}, ` wins earned, ${Number.isInteger(row.won) ? row.won : points(row.won)} on record`)), el('p', {}, `${who === 'you' ? 'You have' : 'They have'} ${lucky(row, who === 'you' ? 'you’ve' : 'they’ve')}. By wins earned, ${ordinal(rank(row))} of ${table.length}.`))
  return section('luck', 'Is your record real?', 'Wins earned is what you’d have if every team played every other team, every week. It takes the schedule out of it.' + (sample ? ' The sample’s weekly scores are made up.' : ''),
    el('div', { class: 'tiles' }, tile(own, 'you', p.me.name), tile(rival, 'them', p.them.name)),
    readout,
    el('div', { class: 'weeks' }, weeks.map((w) => {
      const won = w.points > w.against
      const say = `Week ${w.week}: ${won ? 'beat' : w.points === w.against ? 'tied' : 'lost to'} ${w.rival || 'nobody'} ${points(w.points)} to ${points(w.against || 0)}. ${ordinal(w.rank)} best score of ${w.of}.`
      return el('span', { class: 'week' + (won ? ' won' : ''), title: say, onpointerenter: () => (readout.textContent = say), onpointerleave: rest },
        el('span', { class: 'column' }, el('i', { style: `height:${(w.points / best) * 100}%` }), el('u', { style: `bottom:${(w.middle / best) * 100}%` })),
        el('small', {}, won ? 'W' : w.points === w.against ? 'T' : 'L'), el('small', {}, String(w.week)))
    })),
    el('p', { class: 'fine key' }, el('i', { class: 'won' }), 'Your score in a win ', el('i', {}), 'in a loss ', el('u', {}), 'the league’s middle score that week'))
}

const ordinal = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th')

// ---- Who decides it ----

function swing(p, card) {
  return section('decides', 'Who decides it', 'Your chance after a bad day (their worst quarter) and a good one (their best quarter).',
    el('ul', { class: 'swing' }, p.swing.map((s) => el('li', {},
      el('button', { type: 'button', class: 'plain', onclick: () => card(s.player) }, face(s.player)),
      el('div', {},
        el('p', {}, el('b', {}, s.player.name), el('span', {}, s.isMine ? 'Yours' : 'Theirs')),
        bar(s.ifLow, s.ifHigh, s.isMine ? 'you' : 'them'),
        el('p', { class: 'ends' }, [[s.low, s.ifLow, 'or less'], [s.high, s.ifHigh, 'or more']].sort((a, b) => a[1] - b[1]).map(([n, chance, way]) => el('span', {}, `${Math.max(0, Math.round(n))} ${way}: ${percent(chance)}`))))))))
}

// ---- Lineups ----

function lineups(league, p, card) {
  const order = [0, 1, 2, 3, 4, 5, 6, 23, 7]
  const place = (slot) => (order.includes(slot) ? order.indexOf(slot) : 50 + slot)
  const slots = [...league.starting].sort((a, b) => place(a) - place(b))
  const column = (team) => {
    const left = team.players.filter(isStarter)
    return slots.map((slot) => {
      const at = left.findIndex((x) => x.slot === slot)
      return at < 0 ? null : left.splice(at, 1)[0]
    })
  }
  const [mine, theirs] = [column(p.me), column(p.them)]
  const bench = (team) => team.players.filter((x) => x.slot === BENCH || x.slot === INJURED).sort((a, b) => b.projected - a.projected)
  return section('lineups', 'Lineups', 'Pick anyone to see their odds, recent weeks and next game.',
    el('div', { class: 'lineups' },
      el('div', { class: 'names' }, el('b', { class: 'you' }, p.me.name), el('b', { class: 'them' }, p.them.name)),
      slots.map((slot, i) => el('div', { class: 'spot' }, player(mine[i], card), el('span', { class: 'slot' }, SLOTS[slot] || 'Slot'), player(theirs[i], card)))),
    el('details', {}, el('summary', {}, 'Your bench'), el('div', { class: 'bench' }, bench(p.me).map((x) => player(x, card)))),
    el('details', {}, el('summary', {}, 'Their bench'), el('div', { class: 'bench' }, bench(p.them).map((x) => player(x, card)))))
}

function player(p, card) {
  if (!p) return el('div', { class: 'player empty' }, el('b', {}, 'Empty'))
  const started = p.state === 'done' || p.state === 'live'
  const status = { bye: 'No game this week', done: `Final, projected ${points(p.projected)}`, live: `Playing, projected ${points(p.projected)}`, before: p.kickoff ? `${clock(p.kickoff)} ${p.opponent}` : 'Projected' }[p.state]
  return el('button', { type: 'button', class: 'player ' + p.state, onclick: () => card(p) }, face(p), el('b', {}, p.name), el('span', { class: 'points' }, points(started ? p.actual : p.projected)), el('small', {}, status))
}

// ---- Player card ----

function openCard(player, league, p, pool) {
  const dialog = document.getElementById('card')
  const odds = range(player, p.scores)
  const weeks = recentWeeks(player.id, league, pool)
  const beat = weeks.filter((w) => w.actual >= w.projected).length
  const next = nextWeek(player.id, league, pool)
  const most = Math.max(1, ...weeks.flatMap((w) => [w.actual, w.projected]))
  const position = positionOf(player)
  const use = (w) => (position === 'QB' ? w.passes : w.carries + w.targets)
  const what = { QB: 'passes', RB: 'carries and targets', WR: 'carries and targets', TE: 'carries and targets' }[position]
  const mean = (list) => list.reduce((sum, w) => sum + use(w), 0) / list.length
  const facts = []
  if (stillToScore(player)) facts.push(['Beats ESPN’s projection', percent(odds.beats)])
  if (next !== null && next !== false && next !== undefined) facts.push(['Next week’s projection', points(next)])
  if (what && weeks.length >= 5) facts.push([`Last 3 games, ${what}`, `${points(mean(weeks.slice(-3)))} a game, was ${points(mean(weeks.slice(0, -3)))}`])
  dialog.replaceChildren(
    el('div', { class: 'top', style: colors(player.teamId) },
      el('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => dialog.close() }, '×'),
      el('div', {}, el('p', {}, [position, teamName(player.teamId)].join(', ')), el('h2', {}, player.name), el('p', {}, player.state === 'bye' ? 'No game this week' : player.kickoff ? `${clock(player.kickoff)} ${player.opponent}` : '')),
      face(player, 'huge')),
    el('div', { class: 'body' },
      stillToScore(player)
        ? el('div', { class: 'three' }, [['Bad day', odds.low], ['Typical', odds.middle], ['Great day', odds.high]].map(([name, n]) => el('p', {}, el('b', {}, points(Math.max(0, n))), name)))
        : el('p', { class: 'lead' }, player.state === 'done' ? `Finished with ${points(player.actual)}. ESPN projected ${points(player.projected)}.` : 'Not expected to score this week.'),
      facts.length > 0 && el('dl', {}, facts.map(([name, value]) => el('div', {}, el('dt', {}, name), el('dd', {}, value)))),
      weeks.length > 0 && el('div', {},
        el('h4', {}, `Beat the projection in ${beat} of the last ${weeks.length}`),
        el('div', { class: 'weeks' }, weeks.map((w) => {
          const say = `Week ${w.week}: ${points(w.actual)}, projected ${points(w.projected)}`
          return el('span', { class: 'week' + (w.actual >= w.projected ? ' won' : ''), title: say },
            el('small', {}, String(Math.round(w.actual))), el('span', { class: 'column' }, el('i', { style: `height:${(Math.max(0, w.actual) / most) * 100}%` }), el('u', { style: `bottom:${(Math.max(0, w.projected) / most) * 100}%` })), el('small', {}, String(w.week)))
        })),
        el('p', { class: 'fine key' }, el('i', { class: 'won' }), 'Beat it ', el('i', {}), 'fell short ', el('u', {}), 'projection'))))
  dialog.onclick = (e) => e.target === dialog && dialog.close()
  dialog.showModal()
}

// ---- The small print ----

function about(league, pool) {
  const dated = pool.updated && pool.season === league.season
  return el('footer', {},
    el('details', {}, el('summary', {}, 'How good are the odds?'),
      el('p', {}, 'They start from ESPN’s projections, then play the week out 20,000 times using how far real scores landed from about 7,500 projections in 2025 and 2026. Tuned on 2025 alone and tried on 313 matchups from 2026, the favorite was given a 64% chance on average and won 66% of the time.')),
    el('details', {}, el('summary', {}, 'What we checked and left out'),
      el('p', {}, 'Hot streaks, boom-or-bust labels and good matchups against a weak defense. Once you know ESPN’s projection, none of them reliably told us who would beat it. So recent form is on the player cards for interest, but it doesn’t move your odds.')),
    el('p', { class: 'fine' }, dated ? `Free agents, next week and recent games come from ESPN’s player list on ${new Date(pool.updated).toLocaleDateString([], { month: 'long', day: 'numeric' })}. ` : 'Free agents and recent games aren’t available for this league’s season. ', el('button', { type: 'button', class: 'link', onclick: openCredits }, 'Photo credits')))
}

function openCredits() {
  const dialog = document.getElementById('credits')
  dialog.replaceChildren(
    el('div', { class: 'body' }, el('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => dialog.close() }, '×'),
      el('h2', {}, 'Photo credits'),
      el('p', {}, 'Every photo is from Wikimedia Commons and free to reuse. Each was cropped and its background removed. Changes to share-alike photos are offered under the same license.'),
      el('ul', {}, Object.values(photos).sort((a, b) => a.name.localeCompare(b.name)).map((c) => el('li', {}, el('a', { href: c.source, target: '_blank', rel: 'noreferrer' }, c.name), ` by ${c.by || 'unknown'}, `, c.licenseUrl ? el('a', { href: c.licenseUrl, target: '_blank', rel: 'noreferrer' }, c.license) : c.license)))))
  dialog.onclick = (e) => e.target === dialog && dialog.close()
  dialog.showModal()
}
