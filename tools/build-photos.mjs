#!/usr/bin/env node
// Adds player photos that are free to reuse, and writes who took them to
// photos.js. Needs a Mac (for the cutouts) and cwebp. Run it with a folder for
// the downloads and how many new photos to fetch at most:
//   node tools/build-photos.mjs ~/player-photos 50
//
// Photos come from Wikimedia Commons, matched by the ESPN id on Wikidata.
// Wikimedia limits how fast anyone can download, so this stops when it is told
// to wait. Run it again later and it carries on.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { players } from '../players.js'

const [folder, most = '50'] = process.argv.slice(2)
if (!folder) throw new Error('Say which folder to keep the downloads in.')
const here = (path) => fileURLToPath(new URL(path, import.meta.url))
const headers = { 'user-agent': 'fantasy-photo-builder/1.0' }
const raw = join(folder, 'raw')
const cut = join(folder, 'cut')
for (const dir of [raw, cut, here('../photos')]) mkdirSync(dir, { recursive: true })

// Photos where the cutout is the back of a head, a blur, or two people.
const SKIP = new Set(['2473037', '4568490'])
const FREE = /^(CC0|Public domain|CC BY(-SA)? \d)/

// Which photo Wikidata has for each ESPN id.
const query = 'SELECT ?espn ?photo WHERE { ?player wdt:P3686 ?espn ; wdt:P18 ?photo }'
const found = await (await fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(query), { headers })).json()
const files = new Map(found.results.bindings.map((b) => [b.espn.value, decodeURIComponent(b.photo.value.split('FilePath/')[1])]))
const wanted = Object.keys(players).filter((id) => files.has(id)).sort((a, b) => players[b].owned - players[a].owned)

// Who took each one, and on what terms.
const plain = (html = '') => html.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&#0?39;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim()
const credits = new Map()
for (let i = 0; i < wanted.length; i += 40) {
  const batch = wanted.slice(i, i + 40)
  const titles = batch.map((id) => 'File:' + files.get(id)).join('|')
  const { query: q } = await (await fetch('https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=960&titles=' + encodeURIComponent(titles), { headers })).json()
  const renamed = new Map((q.normalized || []).map((n) => [n.from, n.to]))
  for (const id of batch) {
    const title = 'File:' + files.get(id)
    const info = Object.values(q.pages).find((p) => p.title === (renamed.get(title) || title))?.imageinfo?.[0]
    const license = plain(info?.extmetadata.LicenseShortName?.value)
    if (!info || !FREE.test(license)) continue
    credits.set(id, { url: info.thumburl || info.url, by: plain(info.extmetadata.Artist?.value).slice(0, 90), license, licenseUrl: info.extmetadata.LicenseUrl?.value, source: info.descriptionurl })
  }
}

let fetched = 0
for (const [id, { url }] of credits) {
  if (fetched >= Number(most)) break
  if (existsSync(join(raw, id + '.img'))) continue
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(20000) }).catch(() => null)
  if (response?.status === 429) {
    console.log(`Wikimedia asks to wait ${Math.round((response.headers.get('retry-after') || 600) / 60)} minutes. Run this again after that.`)
    break
  }
  if (!response?.ok) continue
  writeFileSync(join(raw, id + '.img'), Buffer.from(await response.arrayBuffer()))
  fetched++
  await new Promise((done) => setTimeout(done, 1000))
}

const tool = join(folder, 'cutout')
execFileSync('swiftc', ['-O', here('cutout.swift'), '-o', tool], { stdio: ['ignore', 'ignore', 'inherit'] })
const photos = readdirSync(raw).filter((f) => credits.has(f.replace('.img', ''))).map((f) => join(raw, f))
const results = execFileSync(tool, [cut, ...photos], { encoding: 'utf8' })
const good = results.split('\n').map((line) => line.split(' ')).filter(([id, how]) => how === 'ok' && !SKIP.has(id)).map(([id]) => id)

const lines = good.sort((a, b) => players[a].name.localeCompare(players[b].name)).map((id) => {
  execFileSync('cwebp', ['-quiet', '-q', '78', '-alpha_q', '80', '-resize', '400', '400', join(cut, id + '.png'), '-o', here(`../photos/${id}.webp`)])
  const { by, license, licenseUrl, source } = credits.get(id)
  return `  ${id}: ${JSON.stringify({ name: players[id].name, by, license, licenseUrl, source })},`
})
writeFileSync(here('../photos.js'), `// Made by tools/build-photos.mjs: who took each picture in photos/, by ESPN player
// id. All are from Wikimedia Commons under licenses that allow reuse. Each was
// cropped and its background removed.
export const photos = {
${lines.join('\n')}
}
`)
console.log(`${fetched} new, ${lines.length} photos in all, ${credits.size} available`)
