import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { test } from 'node:test'
import { startBrowser } from './helpers/browser.mjs'
import { exercisePickerActions } from './helpers/exercisePicker.mjs'

const recordsKey = 'liftboard.personal-records.v1'
const unavailable = 'La programmation historique n’est pas disponible pour ce mouvement.'

test('Messages historiques et référence Clean explicite dans l’éditeur', async () => {
  const b = await startBrowser(process.argv[2], tmpdir())
  const { click, enter, call, settle } = b
  const { chooseExercise, addExercise, changeExercise } = exercisePickerActions(b)
  const context = () => b.evaluate('document.querySelector(".workout-record-context").innerText')
  const preview = () => b.evaluate('document.querySelector(".workout-load").innerText')
  async function select(suffix, value) {
    await call((suffix, value) => {
      const field = document.querySelector(`.workout-set select[id$="-${suffix}"]`)
      field.value = value
      field.dispatchEvent(new Event('change', { bubbles: true }))
    }, suffix, value)
    await settle()
  }
  try {
    await click('Records', '.primary-nav')
    await click('Ajouter un mouvement')
    await chooseExercise('clean')
    await enter('#record-clean', '110')
    await click('Enregistrer', '.record-editor-dialog[open]')
    await click('Ajouter un record : Snatch')
    await enter('#record-snatch', '100')
    await click('Enregistrer', '.record-editor-dialog[open]')
    await click('Séances', '.primary-nav')
    await click('+ Nouvelle séance')
    await enter('#workout-title', 'Charges E4-F')
    await addExercise('clean')
    await enter('.workout-set [id$="-reps"]', '3')
    await enter('.workout-set [id$="-intensity"]', '75')
    for (const width of [1440, 390]) {
      await b.viewport(width)
      assert.equal(await context(), unavailable + ' Utilisez la méthode « % du 1RM » pour exploiter votre record.')
      assert.ok((await preview()).includes(unavailable))
      assert.ok(await call(() => {
        const message = document.querySelector('.workout-record-context p')
        const range = document.createRange()
        range.selectNodeContents(message)
        const rect = range.getBoundingClientRect()
        return rect.height > 0 && rect.left >= 0 && rect.right <= innerWidth &&
          message.scrollHeight <= message.clientHeight + 1 && document.documentElement.scrollWidth <= innerWidth
      }), 'Message lisible à ' + width + ' px')
    }
    await changeExercise('power-clean')
    assert.equal(await context(), unavailable + ' Utilisez la méthode « % du 1RM » avec un record de référence disponible.')
    await changeExercise('clean-and-jerk')
    assert.match(await context(), /Record à renseigner/)
    assert.match(await preview(), /Record à renseigner/)
    await changeExercise('snatch')
    assert.match(await context(), /Record actuel \(1RM\) : 100 kg/)
    assert.match(await preview(), /75 kg/)
    await changeExercise('clean')
    await select('method', 'percentage')
    assert.equal(await b.evaluate('document.querySelector(".workout-set [id$=-reference]").value'), '')
    assert.ok(!(await context()).includes(unavailable))
    await select('reference', 'clean')
    await select('rounding', 'exact')
    await enter('.workout-set [id$="-intensity"]', '75')
    assert.match(await preview(), /82,5 kg/)
    await click('Enregistrer la séance')
    const saved = await call(() => JSON.parse(localStorage.getItem('liftboard.workouts.v1'))[0].exercises[0])
    assert.equal(saved.exerciseId, 'clean')
    assert.equal(saved.sets[0].loading.reference.oneRepMaxKg, 110)
    assert.equal(saved.sets[0].loading.load.selectedKg, 82.5)
    assert.deepEqual(b.errors, [])
  } finally { b.close() }
})

test('Erreur de lecture des Records dans l’éditeur historique', async () => {
  const b = await startBrowser(process.argv[2], tmpdir())
  try {
    await b.call(key => localStorage.setItem(key, 'JSON fictif illisible'), recordsKey)
    await b.reload()
    await b.click('+ Nouvelle séance')
    const { addExercise, changeExercise } = exercisePickerActions(b)
    await addExercise('clean')
    for (const id of ['clean', 'snatch']) {
      if (id === 'snatch') await changeExercise(id)
      assert.match(await b.evaluate('document.querySelector(".workout-record-context").innerText'), /Records indisponibles/)
      assert.match(await b.evaluate('document.querySelector(".workout-load").innerText'), /Records indisponibles/)
    }
    assert.deepEqual(b.errors, [])
  } finally { b.close() }
})

test('Focus clavier après effacement, annulation et erreur dans Records', async () => {
  const b = await startBrowser(process.argv[2], tmpdir())
  const { call, key } = b
  const initial = ['snatch', 'power-snatch', 'clean', 'split-jerk', 'deadlift'].map((exerciseId, i) => ({ exerciseId, oneRepMaxKg: 80 + i }))
  const stored = () => call(key => JSON.parse(localStorage.getItem(key)), recordsKey)
  const active = () => b.evaluate('document.activeElement.getAttribute("aria-label") ?? document.activeElement.textContent.trim().slice(0,40)')
  async function tabTo(selector) {
    for (let i = 0; i < 30; i++) {
      if (await call(selector => document.activeElement.matches(selector), selector)) return
      await key('Tab', 9)
    }
    assert.fail('Tab ne rejoint pas ' + selector)
  }
  async function openDelete(id) {
    await tabTo(`#record-${id}-row .record-actions button`)
    await key('Enter', 13)
    await tabTo('.record-editor-dialog[open] .record-button-delete')
    await key('Enter', 13)
    assert.equal(await active(), 'Annuler')
  }
  async function confirm() {
    await tabTo('dialog[open] .record-button-confirm-delete')
    await key('Enter', 13)
  }
  try {
    await b.viewport(390)
    await call((key, items) => localStorage.setItem(key, JSON.stringify(items)), recordsKey, initial)
    await b.reload()
    await b.click('Records', '.primary-nav')
    await openDelete('power-snatch')
    await key('Escape', 27)
    assert.equal(await active(), 'Effacer ce record : Power Snatch')
    assert.deepEqual(await stored(), initial)
    await key('Enter', 13)
    await call(key => {
      const write = Storage.prototype.setItem
      Storage.prototype.setItem = function(name, value) {
        if (this === localStorage && name === key) {
          Storage.prototype.setItem = write
          throw new DOMException('Quota fictif', 'QuotaExceededError')
        }
        return write.call(this, name, value)
      }
    }, recordsKey)
    await confirm()
    assert.match(await b.evaluate('document.querySelector("dialog[open] [role=alert]").textContent'), /sauvegarde n’est pas confirmée/)
    assert.equal(await active(), 'Effacer le record')
    assert.deepEqual(await stored(), initial)
    let remaining = initial
    for (const [id, next] of [['power-snatch', 'clean'], ['split-jerk', 'deadlift'], ['deadlift', 'clean'], ['clean', 'back-squat']]) {
      if (id !== 'power-snatch') await openDelete(id)
      await confirm()
      remaining = remaining.filter(record => record.exerciseId !== id)
      assert.deepEqual(await stored(), remaining)
      const expected = `#record-${next}-row .record-actions button`
      assert.ok(await call(selector => document.activeElement === document.querySelector(selector) &&
        document.activeElement.matches(':enabled:focus-visible') && getComputedStyle(document.activeElement).outlineStyle !== 'none',
      expected), 'Focus attendu sur ' + next + ', obtenu : ' + await b.evaluate('document.activeElement.tagName') + ' ' + await active())
      await key('Tab', 9, 8)
      assert.ok(!await call(selector => document.activeElement.matches(selector), expected))
      await key('Tab', 9)
      assert.ok(await call(selector => document.activeElement.matches(selector), expected))
      await key('Tab', 9, 8)
      const beforeRefresh = await active()
      await call(key => window.dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage })), recordsKey)
      await b.settle()
      assert.equal(await active(), beforeRefresh, 'Focus stable après relecture')
    }
    // Une carte historique reste affichée même après effacement de sa valeur.
    await openDelete('snatch')
    await confirm()
    assert.equal(await active(), 'Ajouter un record : Snatch')
    assert.deepEqual(await stored(), [])
    assert.deepEqual(b.errors, [])
  } finally { b.close() }
})

test('La carte suivante disparaît aussi avant la réception de la notification distante', async () => {
  const b = await startBrowser(process.argv[2], tmpdir())
  const records = ['clean', 'power-clean', 'split-jerk'].map(exerciseId => ({ exerciseId, oneRepMaxKg: 80 }))
  try {
    await b.call((key, items) => localStorage.setItem(key, JSON.stringify(items)), recordsKey, records)
    await b.reload()
    await b.click('Records', '.primary-nav')
    await b.click('Modifier le record : Clean')
    await b.click('Effacer ce record : Clean')
    await b.call(() => new Promise(resolve => {
      window.peer = window.open(location.href)
      window.peer.addEventListener('load', () => resolve(true), { once: true })
    }))
    await b.command('Page.bringToFront')
    await b.call(key => {
      // Même tâche : React voit encore la carte Power Clean au moment de confirmer.
      const peerStorage = window.peer.localStorage
      const latest = JSON.parse(peerStorage.getItem(key)).filter(record => record.exerciseId !== 'power-clean')
      peerStorage.setItem(key, JSON.stringify(latest))
      document.querySelector('dialog[open] .record-button-confirm-delete').click()
    }, recordsKey)
    await b.settle()
    assert.deepEqual(await b.call(key => JSON.parse(localStorage.getItem(key)), recordsKey), records.slice(2))
    assert.ok(await b.evaluate('document.activeElement === document.querySelector("#record-split-jerk-row .record-actions button")'))
    assert.deepEqual(b.errors, [])
  } finally { b.close() }
})
