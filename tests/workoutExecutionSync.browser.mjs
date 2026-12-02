import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { startBrowser } from './helpers/browser.mjs'

const key = 'liftboard.workouts.v1'
const fixture = {
  id: 'suivi', title: 'Technique', date: '2026-11-30', status: 'planned',
  notes: { before: 'Consigne', during: 'Technique', after: 'Récupération' },
  exercises: [{ id: 'bloc', exerciseId: 'back-squat', sets: [75, 80].map((loadKg, i) => ({
    schemaVersion: 2, kind: 'load-reps', id: 's' + (i + 1), reps: 3, loading: { method: 'manual', loadKg },
  })) }],
}
const a = await startBrowser(process.argv[2], tmpdir())
// Installer l’interception avant les abonnements de l’application dans A uniquement.
function installGate(key) {
  window.heldEvents = 0
  window.addEventListener('storage', event => {
    if (window.holdWorkoutEvents && event.key === key) {
      window.heldEvents++
      event.stopImmediatePropagation()
    }
  }, true)
}
async function wait(condition, description) {
  const end = Date.now() + 5000
  do {
    if (await condition()) return
    await delay(35)
  } while (Date.now() < end)
  assert.fail(description)
}
async function seed(workout = fixture) {
  await a.call((key, workout) => {
    window.peer?.close()
    localStorage.setItem(key, JSON.stringify([workout]))
    sessionStorage.setItem('liftboard.navigation.v1', JSON.stringify({ section: 'sessions', trackingWorkoutId: workout.id }))
  }, key, workout)
  await a.reload()
  await a.call(() => { window.peer = window.open(location.href) })
  await wait(() => a.call(() => Boolean(window.peer?.document.querySelector('.workout-execution-set'))), 'ouverture du suivi B')
  await a.command('Page.bringToFront')
  await a.call(key => {
    for (const tab of [window, window.peer]) {
      tab.writes = 0
      const original = tab.Storage.prototype.setItem
      tab.Storage.prototype.setItem = function(name, value) {
        if (this === tab.localStorage && name === key) tab.writes++
        return original.call(this, name, value)
      }
    }
  }, key)
}
async function click(tab, label, selector = 'body') {
  await wait(() => a.call((tab, label, selector) => {
    const doc = (tab === 'B' ? window.peer : window).document
    const button = [...(doc.querySelector(selector)?.querySelectorAll('button') ?? [])]
      .find(el => el.getClientRects().length && !el.matches(':disabled') &&
        (el.getAttribute('aria-label') === label || el.textContent.trim() === label))
    if (button) button.click()
    return Boolean(button)
  }, tab, label, selector), tab + ' : ' + label)
}
const persisted = () => a.call(key => JSON.parse(localStorage.getItem(key)), key)
const writes = () => a.call(() => [window.writes, window.peer.writes])
const form = '#execution-s1-form'
const loadField = '#execution-s1-loadKg'
const localValue = () => a.call(selector => document.querySelector(selector).value, loadField)
const conflictVisible = () => a.call(selector => Boolean(document.querySelector(selector)?.innerText.includes('Son enregistrement est bloqué')), form)
const savedLoad = async () => (await persisted())[0].exercises[0].sets.find(s => s.id === 's1')?.execution?.loadKg
async function completedFixture() {
  const item = structuredClone(fixture)
  item.exercises[0].sets[0].execution = { completed: true, reps: 3, loadKg: 75 }
  await seed(item)
}
async function enter(tab, selector, value) {
  await a.call((tab, selector, value) => {
    const win = tab === 'B' ? window.peer : window
    const input = win.document.querySelector(selector)
    if (!input || input.matches(':disabled') || !input.getClientRects().length) throw Error(selector + ' indisponible')
    input.focus()
    Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value').set.call(input, value)
    input.dispatchEvent(new win.Event('input', { bubbles: true }))
  }, tab, selector, value)
}
async function edit(tab, value) {
  await click(tab, 'Modifier la série 1')
  if (tab === 'A') await a.settle()
  await enter(tab, loadField, value)
}
async function peerSave(value) {
  await edit('B', value)
  await click('B', 'Enregistrer la correction', form)
}
async function leaveByButton(index, dirty, screen = 'indisponible') {
  const before = await persisted()
  const counts = await writes()
  const buttons = await a.call(index => {
    const buttons = [...document.querySelectorAll('.workout-sessions button')].filter(el =>
      el.getClientRects().length && ['← Retour à la séance', 'Retour aux séances'].includes(el.textContent.trim()))
    window.returnButton = buttons[index]
    return buttons.map(el => el.matches(':enabled') && el.textContent.trim())
  }, index)
  console.log('Retour haut/bas activables', buttons, 'bouton testé', index + 1)
  const list = 'Retour aux séances'
  assert.deepEqual(buttons, screen === 'normal' ? ['← Retour à la séance', list] :
    screen === 'sans suivi' ? [list] : [list, list])
  await a.call(() => window.returnButton.focus())
  await a.key('Tab', 9, 8)
  assert.ok(await a.call(() => document.activeElement !== window.returnButton))
  await a.key('Tab', 9)
  assert.ok(await a.call(() => document.activeElement === window.returnButton &&
    window.returnButton.matches(':focus-visible') && getComputedStyle(window.returnButton).outlineStyle !== 'none' &&
    document.documentElement.scrollWidth <= innerWidth))
  await a.key('Enter', 13)
  if (dirty) {
    assert.equal(await a.evaluate('document.querySelector("dialog[open] h3").textContent'), 'Quitter sans enregistrer ?')
    assert.equal(await a.evaluate('document.activeElement.textContent'), 'Annuler')
    await a.key('Enter', 13)
    assert.equal(await localValue(), '77,')
    assert.ok(await a.call(() => document.activeElement === window.returnButton))
    await a.key('Enter', 13)
    await a.click('Abandonner la saisie', 'dialog[open]')
  }
  assert.equal(await a.evaluate('document.querySelector("#workout-page-title").textContent'),
    screen === 'normal' && index === 0 ? before[0].title : 'Mes séances')
  assert.equal(await a.evaluate('document.querySelector("dialog[open]") === null'), true)
  assert.deepEqual(await writes(), counts)
  assert.deepEqual(await persisted(), before)
}
async function delayEvents(block) {
  await a.call(block => { window.holdWorkoutEvents = block; window.heldEvents = 0 }, block)
}
async function failReads(block) {
  await a.call((key, block) => {
    if (block) {
      window.normalRead = Storage.prototype.getItem
      Storage.prototype.getItem = function(name) {
        if (this === localStorage && name === key) throw new DOMException('Lecture fictive', 'SecurityError')
        return window.normalRead.call(this, name)
      }
    } else Storage.prototype.getItem = window.normalRead
  }, key, block)
}
async function state(tab) {
  return a.call(tab => {
    const doc = (tab === 'B' ? window.peer : window).document
    return { progress: doc.querySelector('progress')?.value,
      cards: [...doc.querySelectorAll('.workout-execution-set')].map(form => ({
        id: form.id, status: form.querySelector('.workout-status').textContent,
        text: form.innerText, actions: [...form.querySelectorAll('button')].filter(el => el.getClientRects().length && !el.matches(':disabled')).map(el => el.textContent.trim()),
      })) }
  }, tab)
}
try {
  await a.command('Page.addScriptToEvaluateOnNewDocument', { source: `(${installGate})(${JSON.stringify(key)})` })
  await seed()
  await click('A', 'Confirmer tel que prévu : série 1')
  await click('B', 'Confirmer tel que prévu : série 2')
  const [stored] = await persisted()
  assert.deepEqual(stored.exercises[0].sets.map(s => [s.id, s.execution]), [
    ['s1', { completed: true, reps: 3, loadKg: 75 }], ['s2', { completed: true, reps: 3, loadKg: 80 }],
  ])
  console.log('Après les deux confirmations', JSON.stringify({ A: await state('A'), B: await state('B'), writes: await writes() }))
  for (const tab of ['A', 'B']) {
    await wait(async () => { const s = await state(tab); return s.progress === 2 && s.cards.every(c => c.status.includes('Réalisée')) }, 'Compteur et cartes désynchronisés dans ' + tab)
    const s = await state(tab)
    for (const [i, kg] of [75, 80].entries()) {
      assert.match(s.cards[i].text, new RegExp(kg + ' kg'))
      assert.deepEqual(s.cards[i].actions, ['Modifier'])
    }
  }
  assert.deepEqual(await writes(), [1, 1])
  console.log('OK — deux confirmations, cartes, compteur et actions sans F5')

  await completedFixture()
  await edit('A', '77')
  await a.call(sel => { window.localField = document.querySelector(sel) }, loadField)
  assert.ok(await a.call(() => document.activeElement === window.localField), 'focus initial sur la charge locale')
  await click('B', 'Confirmer tel que prévu : série 2')
  await wait(async () => (await state('A')).progress === 2, 'progression indépendante')
  assert.equal(await localValue(), '77')
  assert.ok(await a.call(() => document.activeElement === window.localField))
  assert.equal(await conflictVisible(), false)
  assert.equal(await savedLoad(), 75)
  await click('A', 'Enregistrer la correction', form)
  await wait(async () => (await state('B')).cards[0].text.includes('77 kg'), 'correction reçue par B')
  assert.deepEqual(await writes(), [1, 1])
  const independent = await persisted()
  assert.deepEqual(independent[0].exercises[0].sets.map(s => [s.id, s.execution.loadKg]), [['s1', 77], ['s2', 80]])
  assert.deepEqual(independent[0].notes, fixture.notes)
  await a.call(() => window.peer.close())
  await a.reload()
  assert.deepEqual(await persisted(), independent)
  console.log('OK — autre série, focus, 77/80 kg et notes conservés après F5 ; écritures 1/1')

  await completedFixture()
  await a.viewport(390, 844)
  await edit('A', '77')
  await peerSave('80')
  await wait(conflictVisible, 'conflit direct')
  assert.equal(await localValue(), '77')
  assert.equal(await savedLoad(), 80)
  await a.call(sel => document.querySelector(sel).requestSubmit(), form)
  assert.deepEqual(await writes(), [0, 1])
  const accessible = await a.call(sel => {
    const f = document.querySelector(sel)
    const button = [...f.querySelectorAll('button')].find(b => b.textContent.startsWith('Rétablir'))
    button.scrollIntoView({ block: 'center' })
    const bounds = button.getBoundingClientRect()
    return f.querySelector('[role=alert]').getClientRects().length > 0 &&
      document.getElementById(button.getAttribute('aria-describedby')).textContent.includes('abandonnera') &&
      bounds.left >= 0 && bounds.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth
  }, form)
  assert.ok(accessible, 'alerte et action de résolution à 390 px')
  console.log('OK — conflit 77/80, soumission bloquée et résolution accessible à 390 px ; écritures 0/1')
  await peerSave('85')
  await wait(async () => (await state('A')).cards[0].text.includes('85 kg'), '85 kg enregistrés affichés')
  assert.equal(await localValue(), '77')
  await failReads(true)
  await click('A', 'Rétablir les valeurs enregistrées', form)
  assert.equal(await localValue(), '77')
  assert.ok(await conflictVisible())
  assert.match((await state('A')).cards[0].text, /Impossible de lire/)
  await failReads(false)
  await delayEvents(true)
  await peerSave('87')
  await wait(() => a.call(() => window.heldEvents > 0), 'notification 87 kg interceptée')
  assert.match((await state('A')).cards[0].text, /85 kg/)
  await click('A', 'Rétablir les valeurs enregistrées', form)
  assert.equal(await localValue(), '87')
  assert.equal(await conflictVisible(), false)
  assert.deepEqual(await writes(), [0, 3])
  await delayEvents(false)
  await enter('A', loadField, '88')
  await click('A', 'Enregistrer la correction', form)
  assert.equal(await savedLoad(), 88)
  assert.deepEqual(await writes(), [1, 3])
  console.log('OK — 77 conservé face à 80 puis 85, lecture échouée, reprise de 87 sans notification, correction à 88 ; écritures 1/3')
  await a.viewport(1280)

  for (const action of ['confirmation', 'correction', 'annulation']) {
    if (action === 'confirmation') await seed()
    else await completedFixture()
    await delayEvents(true)
    if (action === 'confirmation') await click('B', 'Confirmer tel que prévu : série 1')
    else {
      await click('A', 'Modifier la série 1')
      if (action === 'correction') await enter('A', loadField, '77')
      await peerSave('85')
    }
    await wait(() => a.call(() => window.heldEvents > 0), 'notification interceptée avant ' + action)
    assert.equal(await conflictVisible(), false)
    const before = await persisted()
    await click('A', action === 'confirmation' ? 'Confirmer tel que prévu : série 1' :
      action === 'correction' ? 'Enregistrer la correction' : 'Annuler l’état réalisé', form)
    await wait(conflictVisible, 'conflit sans événement : ' + action)
    assert.deepEqual(await writes(), [0, 1])
    assert.deepEqual(await persisted(), before)
    if (action === 'correction') assert.equal(await localValue(), '77')
    await delayEvents(false)
    console.log('OK — ' + action + ' obsolète refusée avant notification ; écritures 0/1')
  }

  await completedFixture()
  await edit('A', '77,')
  await failReads(true)
  await click('B', 'Confirmer tel que prévu : série 2')
  await wait(() => a.call(() => document.querySelector('.workout-sessions').innerText.includes('Impossible de lire les séances')), 'panne de synchronisation visible')
  assert.equal(await localValue(), '77,')
  assert.equal((await state('A')).progress, 1)
  assert.ok(await a.call(sel => document.querySelector(sel).matches(':disabled'), loadField))
  await failReads(false)
  await click('A', 'Réessayer la lecture')
  assert.equal((await state('A')).progress, 2)
  assert.equal(await localValue(), '77,')
  assert.equal(await conflictVisible(), false)
  assert.deepEqual(await writes(), [0, 1])
  console.log('OK — lecture normale en panne, dernier compteur fiable et décimale brute conservés ; écritures 0/1')
  await click('B', 'Terminer la séance')
  await click('B', 'Terminer la séance', 'dialog[open]')
  await wait(() => a.call(() => document.querySelector('.workout-sessions').innerText.includes('terminée ailleurs')), 'clôture distante')
  const terminal = await persisted()
  assert.equal(terminal[0].status, 'completed')
  assert.equal(await localValue(), '77,')
  assert.ok(await a.call(sel => document.querySelector(sel).matches(':disabled'), loadField))
  await leaveByButton(0, true)
  assert.deepEqual(await writes(), [0, 2])
  assert.deepEqual(await persisted(), terminal)
  console.log('OK — clôture distante, brouillon lisible, sortie explicitement confirmée ; écritures 0/2')

  for (const index of [0, 1]) {
    await seed()
    await a.viewport(390, 844)
    await click('A', 'Confirmer tel que prévu : série 1')
    await click('B', 'Confirmer tel que prévu : série 2')
    await edit('A', '77,')
    await click('B', 'Terminer la séance')
    await click('B', 'Terminer la séance', 'dialog[open]')
    await wait(() => a.call(() => document.querySelector('.workout-sessions').innerText.includes('terminée ailleurs')), 'clôture dans B')
    assert.equal(await localValue(), '77,')
    assert.ok(await a.call(() => [...document.querySelectorAll('.workout-execution-content input, .workout-execution-content button')]
      .filter(el => el.textContent.trim() !== 'Retour aux séances').every(el => el.matches(':disabled'))))
    assert.deepEqual((await persisted())[0].exercises[0].sets.map(s => s.execution), [
      { completed: true, reps: 3, loadKg: 75 }, { completed: true, reps: 3, loadKg: 80 },
    ])
    assert.deepEqual((await persisted())[0].notes, fixture.notes)
    if (index === 0) {
      for (const width of [320, 390, 768, 1440]) {
        await a.viewport(width)
        const layout = await a.call(() => {
          const heading = document.querySelector('.workout-tracking-heading')
          const label = heading.querySelector('.forge-kicker').getBoundingClientRect()
          const button = heading.querySelector('button').getBoundingClientRect()
          const alert = document.querySelector('.workout-sessions > [role=alert]').getBoundingClientRect()
          return {
            aligned: Math.abs(heading.getBoundingClientRect().right - button.right) < 1,
            sameLine: Math.abs(label.top + label.height / 2 - button.top - button.height / 2) < 1 && label.right < button.left,
            wrapped: button.top > label.bottom, spaced: Math.min(button.top, label.top) > alert.bottom &&
              Math.abs(alert.top - document.querySelector('#workout-page-title').getBoundingClientRect().bottom - 8) < 1,
            fits: button.height >= 44 && button.left >= 0 && button.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth,
          }
        })
        assert.ok(layout.aligned && layout.spaced && layout.fits && (layout.sameLine || (width < 768 && layout.wrapped)),
          width + ' px ' + JSON.stringify(layout))
        await a.call(() => window.scrollTo(0, 0))
        await a.capture('retour-suivi-' + width)
      }
    }
    await leaveByButton(index, true)
    assert.deepEqual(await writes(), [1, 2])
    console.log('OK — clôture distante, retour ' + (index === 0 ? 'supérieur' : 'inférieur') + ', notes et 75/80 kg intacts ; sortie 0/0')
  }
  await a.viewport(1280)

  for (const index of [0, 1]) {
    for (const mode of ['direct', 'brouillon']) {
      await completedFixture()
      if (mode === 'brouillon') await edit('A', '77,')
      if (index === 0 && mode === 'direct') {
        for (const width of [320, 390, 768, 1440]) {
          await a.viewport(width)
          assert.ok(await a.call(() => {
            const rect = selector => document.querySelector(selector).getBoundingClientRect()
            const back = rect('.workout-tracking-title-row button')
            const title = rect('.workout-tracking-title-row h1')
            const right = rect('.workout-tracking-heading').right
            return Math.abs(back.right - right) <= 1 && Math.abs(rect('.workout-tracking-navigation button').right - right) <= 1 &&
              (back.left > title.right && Math.abs(back.top + back.height / 2 - title.top - title.height / 2) <= 1 ||
                innerWidth < 768 && back.top >= title.bottom)
          }), 'Alignement des retours et des notes à ' + width)
          await a.capture('suivi-normal-' + width)
        }
      }
      await leaveByButton(index, mode === 'brouillon', 'normal')
      console.log('OK — retour ' + (index === 0 ? 'supérieur' : 'inférieur') + ', ' + mode + ' ; sortie 0/0')
    }
  }

  await completedFixture()
  await click('B', 'Terminer la séance')
  await click('B', 'Terminer la séance', 'dialog[open]')
  await wait(() => a.call(() => document.querySelector('.workout-sessions').innerText.includes('terminée ailleurs')), 'clôture sans brouillon')
  await leaveByButton(0, false, 'sans suivi')
  console.log('OK — indisponibilité sans suivi conservé, retour unique vers la liste ; sortie 0/0')

  await completedFixture()
  await click('A', 'Modifier la série 1')
  await peerSave('81')
  await wait(async () => (await localValue()) === '81', 'formulaire intact actualisé')
  await enter('A', loadField, '')
  await peerSave('82')
  await wait(conflictVisible, 'champ vide conservé')
  assert.equal(await localValue(), '')
  assert.deepEqual(await writes(), [0, 2])
  console.log('OK — carte ouverte intacte, puis champ vide conservé ; écritures 0/2')

  await completedFixture()
  await edit('A', '77')
  await peerSave('80')
  await wait(conflictVisible, 'premier conflit')
  await peerSave('75')
  await wait(async () => (await state('A')).cards[0].text.includes('Enregistré : 75 kg'), 'retour à la valeur de référence')
  assert.ok(await conflictVisible())
  assert.equal(await localValue(), '77')
  assert.deepEqual(await writes(), [0, 2])
  console.log('OK — conflit maintenu au retour à la référence initiale ; écritures 0/2')

  await seed()
  await click('A', 'Ajuster la série 1')
  await enter('A', loadField, '77,')
  await click('B', '← Retour à la séance')
  await click('B', 'Supprimer la séance')
  await click('B', 'Supprimer la séance', 'dialog[open]')
  await wait(() => a.call(() => document.querySelector('.workout-sessions').innerText.includes('supprimée ailleurs')), 'suppression distante')
  assert.equal(await localValue(), '77,')
  assert.ok(await a.call(sel => document.querySelector(sel).matches(':disabled'), loadField))
  assert.deepEqual(await persisted(), [])
  await leaveByButton(1, true)
  assert.deepEqual(await writes(), [0, 1])
  console.log('OK — suppression depuis le détail, brouillon préservé et aucune recréation ; écritures 0/1')

  await completedFixture()
  await click('A', 'Terminer la séance')
  await peerSave('85')
  await click('A', 'Terminer la séance', 'dialog[open]')
  assert.match(await a.call(() => document.querySelector('dialog[open]').innerText), /performances.*changé/)
  assert.equal((await persisted())[0].status, 'planned')
  assert.equal(await savedLoad(), 85)
  assert.deepEqual(await writes(), [0, 1])
  console.log('OK — confirmation de clôture ancienne refusée ; écritures 0/1')
  assert.deepEqual(a.errors, [])
} finally { a.close() }
