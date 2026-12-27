// The parts you move through: bringing in a league, picking a team, and
// opening the matchup. report.js draws the matchup itself.
import { Problem, dataLink, readData, readLeague, readLeagueLink, freeAgents, trim } from './espn.js'
import { isStarter, predict } from './model.js'
import { report } from './report.js'
import { el, face, hasPhoto, photo } from './draw.js'
import { demo } from './demo.js'

const $ = (id) => document.getElementById(id)
const views = ['connect', 'pick', 'loading', 'matchup']
const framed = window.top !== window
const apple = /Mac|iPhone|iPad/.test(navigator.platform)
let chosen = null // the league and team numbers from the link
let pool = null // players.js, fetched when it is first needed

// What is kept between visits, all of it in this browser: the league and team
// numbers, and the last league that was pasted.
const memory = {
  get: (key) => { try { return localStorage.getItem(key) || '' } catch { return '' } },
  set: (key, value) => { try { localStorage.setItem(key, value) } catch {} },
  clear: (key) => { try { localStorage.removeItem(key) } catch {} },
}
const LINK = 'win-my-matchup'
const LAST = 'win-my-matchup-last'

function show(view) {
  for (const v of views) $(v).hidden = v !== view
  $('switch').hidden = view === 'connect' || view === 'loading'
  scrollTo(0, 0)
}

// ---- Bringing in a league ----

// Shows one of the two tickets on the front page.
function ticket(id) {
  $('ask').hidden = id !== 'ask'
  $('carry').hidden = id !== 'carry'
}

function readLink() {
  const text = $('league').value
  chosen = readLeagueLink(text)
  $('league-note').textContent = !text.trim() || chosen ? '' : 'There’s no league number in that. It comes after “leagueId=” in the link.'
  if (chosen) {
    $('link').value = dataLink(chosen.league)
    memory.set(LINK, `leagueId=${chosen.league}` + (chosen.team ? `&teamId=${chosen.team}` : ''))
  }
  return chosen
}

// Copies the link in the same keypress or click that asked for it.
function startCarrying() {
  if (!readLink()) {
    $('league-note').textContent ||= 'Paste a link to your league first.'
    $('league').focus()
    return
  }
  const copied = copyLink()
  ticket('carry')
  $('carry-title').textContent = copied ? 'Link copied. Two hops and you’re in.' : 'Copy the link, then two hops.'
  step('espn')
  $('carry').querySelector('h2').scrollIntoView({ block: 'nearest' })
}

function copyLink() {
  // The newer clipboard call isn’t allowed inside another page’s frame.
  const box = el('textarea', { value: $('link').value, readOnly: true, style: 'position:fixed;top:0;opacity:0' })
  document.body.append(box)
  box.select()
  const copied = document.execCommand('copy')
  box.remove()
  return copied
}

const step = (name) => { for (const li of $('steps').children) li.classList.toggle('now', li.dataset.step === name) }

async function take(text) {
  $('data-note').textContent = ''
  try {
    const data = trim(readData(text))
    const now = Date.now()
    const league = readLeague(data, now)
    // Team numbers repeat between leagues, so make sure this is the same one.
    const known = chosen?.league === league.id && league.teams.some((t) => t.id === chosen.team)
    if (known) open(league, chosen.team, { data, now })
    else pickTeam(league, { data, now })
  } catch (e) {
    show('connect')
    ticket('carry')
    $('data-note').textContent = e instanceof Problem ? e.message : 'This league is set up in a way this page can’t read yet.'
    if (!(e instanceof Problem)) console.warn(e)
  }
}

function pickTeam(league, saved) {
  $('teams').replaceChildren(
    ...league.teams.map((t) => {
      const stars = t.players.filter((p) => isStarter(p) && hasPhoto(p)).sort((a, b) => b.projected - a.projected).slice(0, 3)
      return el('li', {}, el('button', { type: 'button', onclick: () => {
        $('league').value = `leagueId=${league.id}&teamId=${t.id}`
        readLink()
        open(league, t.id, saved)
      } }, el('span', { class: 'stars' }, stars.map((p) => face(p))), el('b', {}, t.name), el('small', {}, t.record)))
    }),
  )
  show('pick')
}

// Works everything out while the ball spins. saved is null for the sample.
async function open(league, teamId, saved) {
  show('loading')
  const [players] = await Promise.all([
    pool || import('./players.js').catch(() => ({ season: 0, players: {} })),
    new Promise((done) => setTimeout(done, matchMedia('(prefers-reduced-motion: reduce)').matches ? 50 : 900)),
  ])
  pool = players
  if (saved) memory.set(LAST, JSON.stringify({ ...saved, teamId }))
  const p = predict(league, teamId, freeAgents(league, pool))
  $('switch').textContent = saved ? 'Update' : 'Use my league'
  $('matchup').replaceChildren(...(p ? report(league, p, { sample: !saved, pool }) : noGame(league, teamId)))
  show('matchup')
}

function noGame(league, teamId) {
  const team = league.teams.find((t) => t.id === teamId)
  return [el('h2', {}, 'No matchup this week'), el('p', { class: 'lead' }, `${team.name} isn’t playing anyone in week ${league.week}.`)]
}

// The last league someone pasted, one tap away.
function offerLast() {
  $('resume').hidden = true
  try {
    const last = JSON.parse(memory.get(LAST) || 'null')
    if (!last) return
    const league = readLeague(last.data, last.now)
    const team = league.teams.find((t) => t.id === last.teamId)
    const star = team.players.filter((p) => isStarter(p) && hasPhoto(p)).sort((a, b) => b.projected - a.projected)[0]
    const when = new Date(last.now).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    $('resume').replaceChildren(...[star && face(star), el('span', {}, el('b', {}, 'Back to ' + team.name), el('small', {}, `Week ${league.week}, from ${when}`))].filter(Boolean))
    $('resume').onclick = () => open(league, last.teamId, last)
    $('resume').hidden = false
  } catch {
    memory.clear(LAST)
  }
}

$('league').addEventListener('input', readLink)
$('league').addEventListener('keydown', (e) => e.key === 'Enter' && startCarrying())
$('go').addEventListener('click', startCarrying)
$('copy').addEventListener('click', () => {
  $('copy').textContent = copyLink() ? 'Copied' : 'Copy it from below'
  setTimeout(() => ($('copy').textContent = 'Copy the link again'), 2000)
})
$('back').addEventListener('click', () => { ticket('ask'); $('league').select() })
$('link').addEventListener('focus', (e) => e.target.select())
$('sample').addEventListener('click', () => open(readLeague(demo.data, demo.now), demo.team, null))
$('switch').addEventListener('click', () => {
  show('connect')
  offerLast()
  if (chosen && $('switch').textContent === 'Update') startCarrying()
  else ticket('ask')
})

// Pasting works anywhere on the page: a link starts things off, and league
// data opens the matchup. A league is a lot of text, so it is read straight
// from the clipboard instead of being drawn in a box first.
document.addEventListener('paste', (e) => {
  const text = e.clipboardData?.getData('text') || ''
  if (/^\s*[[{]/.test(text) || text.length > 2000) {
    e.preventDefault()
    take(text)
  } else if (readLeagueLink(text) && !/lm-api-reads/.test(text)) {
    e.preventDefault()
    show('connect')
    $('league').value = text.trim()
    startCarrying()
  } else if (e.target === $('data')) {
    e.preventDefault()
    $('data-note').textContent = 'That’s only the link. Open it in a new tab first, then copy everything on that page.'
  }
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
document.addEventListener('dragover', (e) => e.preventDefault())
document.addEventListener('drop', async (e) => {
  const file = e.dataTransfer?.files[0]
  if (!file) return
  e.preventDefault()
  take(await file.text())
})

// Coming back from the ESPN tab means it is time to paste.
let away = false
const left = () => { away = !$('carry').hidden && !$('connect').hidden }
const returned = () => {
  if (!away) return
  away = false
  $('carry-title').textContent = 'Welcome back. Now paste.'
  step('paste')
  $('data').focus()
}
addEventListener('blur', left)
addEventListener('focus', returned)
document.addEventListener('visibilitychange', () => (document.hidden ? left() : returned()))

for (const box of document.querySelectorAll('[data-keys]')) {
  box.append(...box.dataset.keys.split(' ').map((combo) => el('span', {}, combo.split('+').map((key) => el('kbd', {}, key === 'mod' ? (apple ? '⌘' : 'Ctrl') : key === 'Enter' ? (apple ? 'return' : 'Enter') : key)))))
}
if (!framed) {
  // Opened on its own, the page may open a tab itself.
  const link = el('a', { class: 'open', target: '_blank', rel: 'noreferrer' }, 'Open it for me')
  link.addEventListener('click', () => { link.href = $('link').value })
  $('steps').children[0].append(link)
}
$('crowd').append(...[4262921, 4360310, 3918298].map((id) => el('img', { src: photo({ id }), alt: '' })))
$('league').value = memory.get(LINK)
readLink()
offerLast()
