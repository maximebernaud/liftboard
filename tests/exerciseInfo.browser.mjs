import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startBrowser } from './helpers/browser.mjs'
import { wgerReferences } from '../src/data/exerciseSources.ts'

const live = process.argv.includes('--live')
const artifacts = await mkdtemp(join(tmpdir(), 'liftboard-fiches-'))
console.log('Captures', artifacts)
const browser = await startBrowser(process.argv[2] ?? 'http://localhost:5173', artifacts, async ({ requestId }, command) => {
  // Image de test locale pour les URL média approuvées interceptées par Chrome.
  await command('Fetch.fulfillRequest', { requestId, responseCode: 200,
    responseHeaders: [{ name: 'Content-Type', value: 'image/gif' }],
    body: 'R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==' })
})
const { call, evaluate, click, capture, enter, settle, viewport, command } = browser
const back = () => click('Retour aux mouvements')
const select = () => click('Sélectionner ce mouvement')
const open = name => click('Voir la fiche de ' + name)
const body = () => evaluate('document.querySelector(".exercise-info-body").textContent')
const storage = () => evaluate('JSON.stringify(localStorage)')
const activeCalls = () => evaluate('window.requests.filter(r => !r.signal.aborted).length')

function installMock() {
  const request = window.fetch
  window.requests = []
  window.fetch = (url, options) => {
    if (!String(url).startsWith('https://wger.de/')) return request(url, options)
    // Le transport ignore volontairement abort() pour exercer les réponses obsolètes.
    return new Promise((resolve, reject) => window.requests.push({ url, signal: options.signal, resolve, reject }))
  }
}

async function reply(id, language = 12) {
  const ref = wgerReferences[id]
  const payload = {
    id: ref.id, uuid: ref.uuid, equipment: [{ name: 'Métadonnée non validée' }],
    translations: ref.translations.filter(t => t.language === language).map(t => ({
      id: t.id, language, exercise: ref.id, license: t.license, license_author: t.author, description: '<p>Texte de recette</p>',
    })),
    images: ref.images.map(i => ({ id: i.id, uuid: i.uuid, exercise: ref.id, exercise_uuid: ref.uuid, image: i.url,
      license: i.license, license_author: i.author, license_title: i.title, license_derivative_source_url: i.originalSource })),
  }
  await call(data => window.requests.at(-1).resolve(Response.json(data)), payload)
  await settle()
}

async function runMock() {
  await command('Fetch.enable', { patterns: [{ urlPattern: 'https://wger.de/media/*' }] })
  await command('Page.addScriptToEvaluateOnNewDocument', { source: '(' + installMock.toString() + ')()' })
  await browser.reload()
  await viewport(390)
  await click('+ Nouvelle séance')
  await click('+ Ajouter un exercice')
  const before = await storage()
  assert.equal(await evaluate('document.querySelectorAll("[data-info-id]").length'), 130)
  await capture('selecteur-mobile')
  await enter('.exercise-picker-search input', 'clean')
  await call(() => {
    const filter = document.querySelector('.exercise-picker-family-select')
    filter.value = 'clean'
    filter.dispatchEvent(new Event('change', { bubbles: true }))
    document.querySelector('[data-info-id="low-hang-clean"]').scrollIntoView()
  })
  await settle()
  const top = await evaluate('document.querySelector(".exercise-picker-scroll").scrollTop')
  await open('Low Hang Clean')
  assert.match(await body(), /Aucune information/)
  assert.equal(await evaluate('document.activeElement.className.includes("exercise-info-back")'), true)
  await call(() => document.querySelector('.exercise-info-footer button').focus())
  await browser.key('Tab', 9)
  assert.equal(await evaluate('document.activeElement.matches(".exercise-info-back")'), true)
  await back()
  assert.equal(await evaluate('document.activeElement.dataset.infoId'), 'low-hang-clean')
  assert.equal(await evaluate('document.querySelector(".exercise-picker-family-select").value'), 'clean')
  assert.equal(await evaluate('document.querySelector(".exercise-picker-search input").value'), 'clean')
  assert.equal(await evaluate('document.querySelector(".exercise-picker-scroll").scrollTop'), top)
  await open('Power Clean')
  assert.match(await body(), /Aucune information/)
  assert.equal(await evaluate('window.requests.length'), 0)
  await back()
  await click('Tout réinitialiser')
  await open('Snatch')
  await call(() => window.requests.at(-1).resolve(Response.json({
    id: 1447, uuid: '127033e0-46c5-44a6-825b-fbecfe60ed9a', equipment: [{ name: 'Métadonnée non validée' }],
  })))
  await settle()
  assert.match(await body(), /Aucune information/)
  assert.doesNotMatch(await body(), /Métadonnée non validée/)
  await back()
  await open('Clean & Jerk')
  assert.equal(await activeCalls(), 1)
  assert.match(await body(), /Chargement/)
  assert.match(await body(), /Épaulé-jeté/i)
  await back()
  assert.equal(await activeCalls(), 0)
  await open('Bench Press')
  await reply('bench-press')
  assert.match(await body(), /Texte de recette/)
  assert.match(await body(), /Everkinetic/)
  assert.equal(await evaluate('document.querySelector(".exercise-info-sources").open'), false)
  await call(() => document.querySelector('.exercise-info-sources summary').focus())
  await browser.key('Enter', 13)
  assert.equal(await evaluate('document.querySelector(".exercise-info-sources").open'), true)
  assert.match(await evaluate('document.querySelector(".exercise-info-sources").innerText'), /Formaté en texte simple/)
  assert.deepEqual(await evaluate('Array.from(document.querySelectorAll(".exercise-info-credit a"), a => a.href)'), [
    'https://wger.de/api/v2/exerciseinfo/73/', 'https://creativecommons.org/licenses/by-sa/3.0/',
    'https://wger.de/api/v2/exerciseinfo/73/', 'https://creativecommons.org/licenses/by-sa/4.0/',
  ])
  assert.doesNotMatch(await body(), /Métadonnée non validée|Description en anglais/)
  await call(() => {
    for (const [i, r] of window.requests.entries()) {
      if (r.signal.aborted && i % 2) r.reject(new TypeError())
      else if (r.signal.aborted) r.resolve(Response.json({ id: 1446, uuid: '8c509754-c86f-4c1b-bfa9-29c906ffc409',
        translations: [{ id: 2410, exercise: 1446, language: 2, license: 2, license_author: 'M9', description: 'Ancien résultat' }] }))
    }
  })
  await settle()
  assert.match(await body(), /Texte de recette/)
  assert.doesNotMatch(await body(), /indisponibles|Ancien résultat/)
  assert.equal(await evaluate('document.querySelector("figure img").referrerPolicy'), 'no-referrer')
  await call(() => document.querySelector('figure img').dispatchEvent(new Event('error')))
  await settle()
  assert.equal(await evaluate('document.querySelectorAll("figure").length'), 0)
  assert.doesNotMatch(await body(), /Everkinetic/)
  assert.match(await body(), /Texte de recette/)
  await back()
  await open('Good Morning')
  await reply('good-morning')
  assert.equal(await evaluate('document.querySelectorAll("figure").length'), 2)
  assert.match(await body(), /Illustrations 1 et 2/)
  assert.equal((await body()).match(/Everkinetic/g)?.length, 1)
  await call(() => document.querySelector('figure img').dispatchEvent(new Event('error')))
  await settle()
  assert.equal(await evaluate('document.querySelectorAll("figure").length'), 1)
  assert.doesNotMatch(await body(), /Description|Métadonnée non validée/)
  await back()
  await open('Clean & Jerk')
  await reply('clean-and-jerk', 2)
  assert.match(await body(), /Description en anglais/)
  await capture('fiche-anglais-sans-image')
  await call(() => document.querySelector('.exercise-info-sources summary').click())
  for (const width of [320, 390, 768, 1440]) {
    await viewport(width)
    for (const size of ['100%', '200%']) {
      await call(value => { document.documentElement.style.fontSize = value }, size)
      await settle()
      assert.equal(await evaluate(`[...document.querySelectorAll('.exercise-info-body,.exercise-info-footer,dialog[open]')]
        .every(el => el.scrollWidth <= el.clientWidth + 1)`), true, width + ' ' + size)
    }
  }
  await call(() => { document.documentElement.style.fontSize = '' })
  await back()
  await open('Bench Press')
  await call(() => window.requests.at(-1).resolve(new Response('', { status: 500 })))
  await settle()
  assert.match(await body(), /indisponibles/)
  await click('Réessayer')
  assert.match(await body(), /Chargement/)
  await call(() => window.requests.at(-1).reject(new TypeError()))
  await settle()
  await capture('erreur-desktop')
  assert.equal(await storage(), before)
  assert.equal(await evaluate('document.querySelectorAll(".workout-exercise").length'), 0)
  await select()
  assert.match(await evaluate('document.querySelector(".workout-movement-button").innerText'), /Bench Press/i)
  await click('Records', '.primary-nav')
  await call(() => document.querySelector('.records-add-movement').click())
  await settle()
  await open('Snatch')
  await browser.key('Escape', 27)
  assert.equal(await activeCalls(), 0)
  assert.equal(await evaluate('document.activeElement.matches(".records-add-movement")'), true)
  await call(() => document.querySelector('.records-add-movement').click())
  await settle()
  await open('Low Hang Clean')
  await select()
  assert.ok(await evaluate('document.querySelector(".record-editor-dialog[open]")?.textContent.includes("Low Hang Clean")'))
}

async function runLive() {
  await viewport(1440)
  await click('+ Nouvelle séance')
  await click('+ Ajouter un exercice')
  await open('Front Squat')
  for (let i = 0; i < 100; i++) {
    if (await evaluate('document.querySelector("figure img")?.naturalWidth > 0')) break
    await new Promise(resolve => setTimeout(resolve, 150))
  }
  assert.ok(await evaluate('document.querySelector("figure img")?.naturalWidth > 0'), await body())
  assert.match(await body(), /Cette variante du squat/)
  assert.match(await body(), /Traduit en français par LiftBoard/)
  assert.equal(await evaluate('document.querySelector(".exercise-info-description").lang'), 'fr')
  assert.match(await body(), /Everkinetic/)
  assert.match(await body(), /CC BY-SA 3.0/)
  assert.ok(await evaluate('document.querySelector(".exercise-info-description").textContent.length > 10'))
  console.log(await evaluate(`performance.getEntriesByName('https://wger.de/api/v2/exerciseinfo/257/').map(r => r.name)`))
  await capture('front-squat-desktop')
  await viewport(390)
  await capture('front-squat-mobile')
  await back()
  assert.equal(await evaluate('document.activeElement.dataset.infoId'), 'front-squat')
  await viewport(1440)
  for (const [name, count] of [['Clean & Jerk', 0], ['Bench Press', 1], ['Good Morning', 2]]) {
    await open(name)
    for (let i = 0; i < 100; i++) {
      if (await call(n => document.querySelector('.exercise-info-sources') &&
        [...document.querySelectorAll('figure img')].filter(img => img.naturalWidth > 0).length === n, count)) break
      await new Promise(resolve => setTimeout(resolve, 150))
    }
    assert.equal(await evaluate('[...document.querySelectorAll("figure img")].filter(img => img.naturalWidth > 0).length'), count)
    if (count) assert.equal(await evaluate('getComputedStyle(document.querySelector("figure img")).backgroundColor'), 'rgb(241, 239, 232)')
    if (name === 'Bench Press') assert.equal(await evaluate('document.querySelectorAll(".exercise-info-description ul li").length'), 2)
    if (name === 'Clean & Jerk') assert.match(await body(), /Traduit en français par LiftBoard/)
    await capture(name.replaceAll(' ', '-'))
    await back()
  }
  await click('Choisir Front Squat')
  assert.match(await evaluate('document.querySelector(".workout-movement-button").innerText'), /Front Squat/i)
}

try {
  if (live) await runLive()
  else await runMock()
  assert.deepEqual(browser.errors, [])
  console.log(live ? 'OK Wger réel' : 'OK fiches simulées')
} finally { browser.close() }
