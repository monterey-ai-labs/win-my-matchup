// Small builders shared by the page: elements, faces and number formats.
import { nflTeams } from './teams.js'
import { photos } from './photos.js'
import { positionOf } from './model.js'

// Builds an element. Text goes in as text, so a team name can’t add markup.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue
    if (key === 'class') node.className = value
    else if (key in node && key !== 'style') node[key] = value
    else node.setAttribute(key, value)
  }
  node.append(...children.flat(3).filter((c) => c !== null && c !== undefined && c !== false))
  return node
}

export const percent = (chance) => (chance >= 0.9995 ? '100%' : chance <= 0.0005 ? '0%' : chance > 0.99 ? '99%' : chance < 0.01 ? '1%' : Math.round(chance * 100) + '%')
export const points = (n) => n.toFixed(1)
export const surname = (p) => (positionOf(p) === 'D/ST' ? p.name : p.name.replace(/^\S+\s+/, '').replace(/\s+(Jr\.|Sr\.|I{2,3}|IV|V)$/, ''))
export const teamName = (id) => nflTeams[id]?.[0] || 'NFL'
export const clock = (time) => new Date(time).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })
export const colors = (id) => {
  const [, main, trim] = nflTeams[id] || ['', '#4a5866', '#c9d1d8']
  return `--main:${main};--trim:${trim}`
}

export const hasPhoto = (p) => Boolean(photos[p.id])
export const photo = (p) => `photos/${p.id}.webp`

// A player in front of their team’s colors. Anyone without a photo that is
// free to use gets a helmet, and so does every defense.
export function face(p, size = '') {
  const box = el('span', { class: 'face ' + size, style: colors(p.teamId) })
  if (hasPhoto(p)) box.append(el('img', { src: photo(p), alt: '', loading: 'lazy', width: 120, height: 120 }))
  else box.append(helmet())
  return box
}

export function helmet() {
  const box = el('span', { class: 'helmet' })
  box.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">
    <path class="shell" d="M14 58C10 30 30 13 53 13c24 0 37 17 37 36l-1 7H62c-6 0-8 4-7 9l4 17H34C22 82 16 72 14 58Z"/>
    <path class="band" d="M44 14c6-1 12-1 18 0-16 6-26 18-29 34l-8 34c-5-3-8-8-10-15 1-26 11-46 29-53Z"/>
    <circle class="ear" cx="45" cy="60" r="5"/>
    <path class="mask" d="M58 65h30l-3 17-14 6-11-6M60 74h27M74 65l-2 22"/>
  </svg>`
  return box
}
