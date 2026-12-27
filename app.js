// Everything you see. The numbers come from model.js.
import { BENCH, INJURED, Problem, SLOTS, dataLink, readLeague, readLeagueLink } from './espn.js'
import { isStarter, outlook, positionOf, predict } from './model.js'
import { demo } from './demo.js'

const $ = (id) => document.getElementById(id)
const views = ['connect', 'pick', 'matchup']
let chosen = null // the league and team numbers from the link

// Only the league and team numbers are remembered, never the league itself.
const memory = {
  get: () => { try { return localStorage.getItem('win-my-matchup') || '' } catch { return '' } },
  set: (v) => { try { localStorage.setItem('win-my-matchup', v) } catch {} },
}

const remember = ({ league, team }) => memory.set(`leagueId=${league}` + (team ? `&teamId=${team}` : ''))

function show(view) {
  for (const v of views) $(v).hidden = v !== view
  $('switch').hidden = view === 'connect'
  scrollTo(0, 0)
}

// Builds an element. Text goes in as text, so a team name can’t add markup.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value
    else if (key in node) node[key] = value
    else node.setAttribute(key, value)
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false))
  return node
}

const percent = (chance) => (chance >= 1 ? '100%' : chance <= 0 ? '0%' : chance > 0.99 ? '99%' : chance < 0.01 ? '1%' : Math.round(chance * 100) + '%')
const points = (n) => n.toFixed(1)
const surname = (p) => (positionOf(p) === 'D/ST' ? p.name : p.name.replace(/^\S+\s+/, ''))

// ---- Connecting ----

function readLink() {
  const text = $('league').value
  const found = readLeagueLink(text)
  $('step-copy').inert = $('step-paste').inert = !found
  $('link').value = found ? dataLink(found.league) : ''
  $('league-note').textContent = !text.trim() ? '' : found ? 'League ' + found.league : 'There’s no league number in that. It comes after “leagueId=” in the link.'
  chosen = found
  if (found) remember(found)
}

function copyLink() {
  const link = $('link')
  link.focus()
  link.setSelectionRange(0, link.value.length)
  // The newer clipboard call isn’t allowed inside another page’s frame.
  const copied = document.execCommand('copy')
  $('copy').textContent = copied ? 'Copied' : 'Press copy'
  setTimeout(() => ($('copy').textContent = 'Copy link'), 2000)
}

function take(text) {
  $('data-note').textContent = ''
  try {
    const league = readLeague(text)
    // Team numbers repeat between leagues, so make sure this is the same one.
    if (chosen?.league === league.id && league.teams.some((t) => t.id === chosen.team)) showMatchup(league, chosen.team)
    else pickTeam(league)
  } catch (e) {
    $('data-note').textContent = e instanceof Problem ? e.message : 'This league is set up in a way this page can’t read yet.'
    if (!(e instanceof Problem)) console.warn(e)
  }
}

function pickTeam(league) {
  $('teams').replaceChildren(
    ...league.teams.map((t) =>
      el('li', {}, el('button', { type: 'button', onclick: () => {
        $('league').value = `leagueId=${league.id}&teamId=${t.id}`
        readLink()
        showMatchup(league, t.id)
      } }, el('b', {}, t.name), el('span', {}, t.record))),
    ),
  )
  show('pick')
}

$('league').addEventListener('input', readLink)
$('copy').addEventListener('click', copyLink)
$('link').addEventListener('focus', (e) => e.target.select())
// A league is a lot of text, so it is read straight from the clipboard
// instead of being drawn in the box first.
$('data').addEventListener('paste', (e) => {
  const text = e.clipboardData?.getData('text')
  if (!text) return
  e.preventDefault()
  take(text)
})
$('data').addEventListener('input', (e) => {
  const text = e.target.value
  e.target.value = ''
  if (text.trim()) take(text)
})
$('file').addEventListener('change', async (e) => {
  const file = e.target.files[0]
  e.target.value = ''
  if (file) take(await file.text())
})
$('sample').addEventListener('click', () => showMatchup(readLeague(demo.data, demo.now), demo.team, true))
$('switch').addEventListener('click', () => {
  show('connect')
  $(($('league').value ? 'copy' : 'league')).focus()
})

// ---- The matchup ----

function showMatchup(league, teamId, sample = false) {
  const p = predict(league, teamId)
  $('switch').textContent = sample ? 'Use my league' : 'Update'
  $('matchup').replaceChildren(...(p ? matchup(league, p, sample) : noGame(league, teamId)))
  show('matchup')
}

function noGame(league, teamId) {
  const team = league.teams.find((t) => t.id === teamId)
  return [el('h2', {}, 'No matchup this week'), el('p', { class: 'lead' }, `${team.name} isn’t playing anyone in week ${league.week}.`)]
}

function matchup(league, p, sample) {
  const lead = p.mine.mean - p.theirs.mean
  const over = p.mine.variance + p.theirs.variance < 1e-6
  const headline = over
    ? lead > 0 ? 'You won this one' : lead < 0 ? 'You lost this one' : 'It’s a tie'
    : `You have a ${percent(p.chance)} chance to win`
  const when = new Date(league.now).toLocaleString([], { weekday: 'long', hour: 'numeric', minute: '2-digit' })
  return [
    el('p', { class: 'where' }, `${league.name}, week ${league.week}. ${sample ? 'A made-up league with real players, frozen' : 'As of'} ${when}.`),
    p.stale && el('p', { class: 'warning' }, 'Some games have started since you copied this. Update for the latest scores.'),
    el('h2', { class: 'chance' }, headline),
    field(p),
    el('div', { class: 'score' }, side(p.me, p.mine, 'you'), side(p.them, p.theirs, 'them')),
    league.longMatchup && el('p', { class: 'fine' }, league.weeksLeft ? 'This matchup runs over more than one week. The weeks to come count at each team’s season average.' : 'This matchup includes the points from its earlier weeks.'),
    advice(league, p, over),
    p.swing.length > 0 && swing(p),
    lineups(league, p),
    el('p', { class: 'fine' }, 'The chance comes from ESPN’s projections and how far off they usually are at each position. Tried on 150 matchups from this season, the favorite was given a 64% chance on average and won 63% of the time.'),
  ].filter(Boolean)
}

function side(team, outcome, who) {
  const now = team.banked + team.players.filter(isStarter).reduce((sum, p) => sum + (p.state === 'before' ? 0 : p.actual), 0)
  const left = team.players.filter((p) => isStarter(p) && outlook(p).variance > 0).length
  return el('div', { class: who },
    el('h3', {}, team.name),
    el('p', { class: 'final' }, points(outcome.mean), el('small', {}, ' projected')),
    el('p', {}, `${points(now)} so far, ${left} still to score`),
  )
}

// A football field where the ball sits at your chance of winning. The right
// end zone is yours.
function field(p) {
  const lines = Array.from({ length: 9 }, (_, i) => (i + 1) * 10)
  const at = (yard) => 60 + yard * 8.8
  const ball = at(Math.min(98, Math.max(2, p.chance * 100)))
  const best = at(Math.min(98, p.best * 100))
  const box = el('div', { class: 'field' })
  box.innerHTML = `
    <svg viewBox="0 0 1000 250" role="img" aria-label="${percent(p.chance)} of the way to your end zone">
      <rect class="turf" width="1000" height="250"/>
      ${[0, 2, 4, 6, 8].map((i) => `<rect class="stripe" x="${at(i * 10)}" width="88" height="250"/>`).join('')}
      <rect class="zone them" width="60" height="250"/><rect class="zone you" x="940" width="60" height="250"/>
      <text class="end" transform="translate(41 125) rotate(-90)">THEM</text><text class="end" transform="translate(959 125) rotate(90)">YOU</text>
      ${lines.map((y) => `<path class="yard" d="M${at(y)} 0V250"/><text class="number" x="${at(y)}" y="226">${y}</text>`).join('')}
      ${Array.from({ length: 49 }, (_, i) => `<path class="hash" d="M${at((i + 1) * 2)} 84v9m0 64v9"/>`).join('')}
      ${p.best - p.chance >= 0.01 ? `<path class="gain" d="M${ball} 125H${best}"/><path class="marker" d="M${best} 0V250"/>` : ''}
      <g class="ball" style="--from:${at(50) - ball}px"><g transform="translate(${ball} 125)">
        <path class="leather" d="M-44 0C-26-32 26-32 44 0 26 32-26 32-44 0Z"/><path class="lace" d="M-17 0H17M-10-7V7M0-7V7M10-7V7"/>
      </g></g>
    </svg>`
  return box
}

function advice(league, p, over) {
  const items = p.changes.map((c) =>
    el('li', { class: 'flag' },
      el('h4', {}, c.drop ? `Start ${c.add.name} over ${c.drop.name}` : `Start ${c.add.name} in your empty ${SLOTS[c.slot] || 'lineup'} spot`),
      el('p', {}, `${reason(c)} ${percent(c.before) === percent(c.after) ? `Your chance stays about ${percent(c.after)}.` : `Your chance goes from ${percent(c.before)} to ${percent(c.after)}.`}${shuffle(c)}`),
    ),
  )
  const notes = []
  const waiting = p.me.players.filter((x) => isStarter(x) && !x.locked && x.projected > 0)
  if (!p.changes.length && waiting.length) notes.push(['Leave your lineup alone', 'Nobody on your bench projects better than who you’re starting.'])
  if (!p.changes.length && !waiting.length && !over) notes.push(['Your lineup is locked', 'Everyone you started has kicked off, so there’s nothing left to change.'])
  const useless = p.me.players.filter((x) => isStarter(x) && !x.locked && x.projected <= 0 && !p.changes.some((c) => c.drop === x))
  for (const x of useless) notes.push([`Find a replacement for ${x.name}`, `${x.state === 'bye' ? 'There’s no game this week' : 'ESPN projects no points'}, and nobody on your bench fits the spot. Check the waiver wire.`])
  if (p.theirGain >= 2) notes.push([`Don’t count on ${p.them.name} standing still`, `They could gain ${points(p.theirGain)} points from their own bench. If you both set your best lineup, your chance is ${percent(p.ifTheyFix)}.`])
  if (p.thin) {
    const what = { QB: 'quarterback', RB: 'running back', WR: 'receiver', TE: 'tight end' }[p.thin.position]
    notes.push([`Look for help at ${what}`, `You rank ${p.thin.rank} of ${p.thin.of} in the league there this week, ${points(p.thin.middle - p.thin.own)} points behind the middle team.`])
  }
  items.push(...notes.map(([title, text]) => el('li', {}, el('h4', {}, title), el('p', {}, text))))
  return items.length > 0 && el('section', {}, el('h3', {}, 'What to do'), el('ul', { class: 'advice' }, items))
}

// Some changes only fit if someone else moves to another spot.
function shuffle({ add, slot, moves }) {
  if (!moves.length) return ''
  return ` To make it fit, put ${surname(add)} at ${SLOTS[slot]} and move ${moves.map(([p, to]) => `${surname(p)} to ${SLOTS[to]}`).join(' and ')}.`
}

function reason({ add, drop }) {
  if (drop?.state === 'bye') return `${surname(drop)} has no game this week.`
  if (drop && drop.projected <= 0) return `ESPN projects nothing for ${surname(drop)}.`
  return `${surname(add)} projects for ${points(add.projected)}${drop ? ` and ${surname(drop)} for ${points(drop.projected)}` : ''}.`
}

function swing(p) {
  return el('section', {}, el('h3', {}, 'Who decides it'), el('p', {}, 'Your chance of winning after a bad day and a good day from each of these players.'),
    el('ul', { class: 'swing' }, p.swing.map((s) => {
      const [low, high] = [Math.min(s.ifLow, s.ifHigh), Math.max(s.ifLow, s.ifHigh)]
      return el('li', { class: s.isMine ? 'you' : 'them' },
        el('p', {}, el('b', {}, s.player.name), el('span', {}, s.isMine ? 'yours' : 'theirs')),
        el('div', { class: 'range' }, el('i', { style: `left:${low * 100}%;right:${100 - high * 100}%` })),
        el('p', { class: 'ends' },
          el('span', {}, `${Math.round(s.low)} points: ${percent(s.ifLow)}`),
          el('span', {}, `${Math.round(s.high)} points: ${percent(s.ifHigh)}`)),
      )
    })))
}

function lineups(league, p) {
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
  return el('section', {}, el('h3', {}, 'Lineups'),
    el('div', { class: 'lineups' },
      el('div', { class: 'names' }, el('b', { class: 'you' }, p.me.name), el('b', { class: 'them' }, p.them.name)),
      slots.map((slot, i) => el('div', { class: 'spot' }, player(mine[i]), el('span', { class: 'slot' }, SLOTS[slot] || 'Slot'), player(theirs[i])))),
    el('details', {}, el('summary', {}, 'Your bench'), el('div', { class: 'bench' }, bench(p.me).map(player))),
  )
}

function player(p) {
  if (!p) return el('div', { class: 'player empty' }, el('b', {}, 'Empty'))
  const status = {
    bye: 'No game this week',
    done: `Final, projected ${points(p.projected)}`,
    live: `Playing, projected ${points(p.projected)}`,
    before: p.kickoff ? new Date(p.kickoff).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) + ' ' + p.opponent : 'Projected',
  }[p.state]
  const started = p.state === 'done' || p.state === 'live'
  return el('div', { class: 'player ' + p.state }, el('b', {}, p.name), el('span', { class: 'points' }, points(started ? p.actual : p.projected)), el('small', {}, status))
}

$('league').value = memory.get()
readLink()
