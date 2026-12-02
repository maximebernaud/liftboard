import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { test } from 'node:test'
import { startBrowser } from './helpers/browser.mjs'
import { exercisePickerActions } from './helpers/exercisePicker.mjs'

const recordsKey = 'liftboard.personal-records.v1'
const unavailable = 'La programmation historique n’est pas disponible pour ce mouvement.'

async function checkWarnings(browser, text) {
  assert.ok(await browser.call(() => {
    const movement = document.querySelector('.workout-movement-button').getBoundingClientRect()
    const group = document.querySelector('.workout-record-context')
    const context = (group.querySelector('button') ?? group).getBoundingClientRect()
    return innerWidth >= 768
      ? context.left > movement.right && Math.abs(context.top + context.height / 2 - movement.top - movement.height / 2) < 1
      : context.top >= movement.bottom
  }), 'Alignement du mouvement et du contexte')
  const warnings = await browser.call(() => {
    const palette = document.createElement('span')
    palette.style.color = 'var(--lb-color-warning)'
    document.body.append(palette)
    const amber = getComputedStyle(palette).color
    palette.remove()
    return [...document.querySelectorAll('.workout-record-warning')].map(el => ({
      text: el.textContent, amber: getComputedStyle(el).color === amber,
      weight: getComputedStyle(el).fontWeight,
    }))
  })
  assert.deepEqual(warnings, Array(text === unavailable ? 1 : 2).fill({ text, amber: true, weight: '600' }))
}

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
    assert.equal(await b.evaluate('document.querySelector(".workout-movement-button [aria-hidden]").textContent'), 'Changer')
    for (const [id, advice] of [
      ['clean', 'Utilisez la méthode « % du 1RM » pour exploiter votre record.'],
      ['power-clean', 'Utilisez la méthode « % du 1RM » avec un record de référence disponible.'],
      ['hang-snatch', 'Utilisez la méthode « % du 1RM » avec un record de référence disponible.'],
    ]) {
      if (id !== 'clean') await changeExercise(id)
      for (const width of [320, 390, 768, 1440]) {
        await b.viewport(width)
        await checkWarnings(b, unavailable)
        assert.equal(await context(), unavailable + '\n' + advice)
        assert.ok((await preview()).includes('Méthode incompatible'))
        assert.ok(await call(() => {
          const message = document.querySelector('.workout-record-context p')
          const range = document.createRange()
          range.selectNodeContents(message)
          const rect = range.getBoundingClientRect()
          range.selectNodeContents(message.lastChild)
          const advice = range.getBoundingClientRect()
          const warning = message.firstElementChild.getBoundingClientRect()
          return advice.top >= warning.bottom + 4 && Math.abs(advice.left - warning.left) < 1 &&
            rect.height > 0 && rect.left >= 0 && rect.right <= innerWidth &&
            message.scrollHeight <= message.clientHeight + 1 && document.documentElement.scrollWidth <= innerWidth
        }), 'Message lisible à ' + width + ' px')
      }
    }
    await click('Dupliquer la série 1 de l’exercice 1')
    assert.deepEqual(await call(() => [...document.querySelectorAll('.workout-load')].map(load => [
      load.closest('fieldset').classList.contains('workout-set-compact'), load.querySelector('strong').textContent,
      load.querySelector('.record-hint').textContent, getComputedStyle(load.querySelector('.record-hint')).color,
    ])), [[true, '—', 'Méthode incompatible', 'rgb(170, 176, 173)'], [false, '—', 'Méthode incompatible', 'rgb(170, 176, 173)']])
    assert.equal(await b.evaluate('document.querySelector(".workout-exercise").innerText.split(' + JSON.stringify(unavailable) + ').length - 1'), 1)
    await call(() => document.querySelector('.workout-movement-context').scrollIntoView())
    await b.capture('series-incompatibles')
    await click('Retirer la série 2 de l’exercice 1 : Hang Snatch')
    await click('Modifier la série 1 de l’exercice 1')
    await changeExercise('clean-and-jerk')
    await checkWarnings(b, 'Record à renseigner')
    for (const width of [320, 390, 768, 1440]) {
      await b.viewport(width)
      await checkWarnings(b, 'Record à renseigner')
      const gaps = await call(() => {
        const message = document.querySelector('.workout-record-context .workout-record-warning')
        const range = document.createRange()
        range.selectNodeContents(message)
        const text = range.getBoundingClientRect()
        const button = message.parentElement.querySelector('button').getBoundingClientRect()
        const movement = document.querySelector('.workout-movement-button').getBoundingClientRect()
        return { centerX: Math.abs(text.left + text.width / 2 - button.left - button.width / 2),
          top: Math.abs(movement.top - button.top), bottom: Math.abs(movement.bottom - button.bottom),
          centerY: Math.abs(movement.top + movement.height / 2 - button.top - button.height / 2),
          fits: text.bottom < button.top && document.documentElement.scrollWidth <= innerWidth }
      })
      assert.ok(gaps.centerX <= 1 && gaps.fits && (width < 768 || Math.max(gaps.top, gaps.bottom, gaps.centerY) <= 1))
      console.log('Alignement Record', width, gaps)
      await call(() => document.querySelector('.workout-movement-context').scrollIntoView())
      await b.capture('record-manquant-' + width)
    }
    assert.match(await context(), /Record à renseigner/)
    assert.match(await preview(), /Record à renseigner/)
    await changeExercise('snatch')
    assert.equal(await b.evaluate('document.querySelector(".workout-record-warning")'), null)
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

test('Un Record ajouté après la création complète le prévu, figé à la première performance', async () => {
  const b = await startBrowser(process.argv[2], tmpdir())
  const { click, enter, call } = b
  const saved = () => call(() => localStorage.getItem('liftboard.workouts.v1'))
  const planned = () => call(() => document.querySelector('.workout-comparison-planned strong').textContent.trim())
  try {
    await click('+ Nouvelle séance')
    await enter('#workout-title', 'Record tardif')
    await exercisePickerActions(b).addExercise('snatch')
    await enter('.workout-set [id$="-reps"]', '3')
    await enter('.workout-set [id$="-intensity"]', '75')
    await click('Enregistrer la séance')
    const raw = await saved()
    await click('Ouvrir : Record tardif')
    assert.equal(await planned(), 'Non renseignée')
    await click('Records', '.primary-nav')
    await click('Ajouter un record : Snatch')
    await enter('#record-snatch', '100')
    await click('Enregistrer', '.record-editor-dialog[open]')
    await click('Séances', '.primary-nav')
    await click('Ouvrir : Record tardif')
    assert.equal(await planned(), '75 kg')
    await click('Démarrer le suivi')
    assert.equal(await call(() => document.querySelector('.workout-execution-result strong').textContent.trim()), '75 kg')
    assert.equal(await saved(), raw)
    const colors = await call(() => ['.workout-tracking-title-row button', '.workout-tracking-navigation button', '#record-snatch-row .record-actions button'].map(selector => {
      const style = getComputedStyle(document.querySelector(selector))
      return [style.color, style.borderTopColor]
    }))
    assert.deepEqual(colors, [
      ['rgb(170, 176, 173)', 'rgba(0, 0, 0, 0)'], ['rgb(243, 240, 232)', 'rgb(117, 132, 130)'],
      ['rgb(243, 240, 232)', 'rgba(0, 0, 0, 0)'],
    ])
    await click('Confirmer tel que prévu : série 1')
    const set = JSON.parse(await saved())[0].exercises[0].sets[0]
    assert.deepEqual(set.load, { exactKg: 75, selectedKg: 75 })
    assert.deepEqual(set.execution, { completed: true, reps: 3, loadKg: 75 })
    await click('Records', '.primary-nav')
    await click('Modifier le record : Snatch')
    for (const width of [320, 390, 768, 1440]) {
      await b.viewport(width)
      const actions = await call(() => [...document.querySelectorAll('.record-editor-dialog[open] button')].map(button => {
        const style = getComputedStyle(button)
        const rect = button.getBoundingClientRect()
        return [button.textContent.trim(), style.color, style.backgroundColor, style.borderTopWidth === '0px' ? null : style.borderTopColor,
          rect.left >= 0 && rect.right <= innerWidth && rect.height >= 44]
      }))
      const clear = 'rgba(0, 0, 0, 0)'
      assert.deepEqual(actions, [
        ['Annuler', 'rgb(243, 240, 232)', clear, 'rgb(117, 132, 130)', true],
        ['Enregistrer', 'rgb(17, 24, 39)', 'rgb(250, 204, 21)', 'rgb(250, 204, 21)', true],
        ['Reprendre plus tard', 'rgb(170, 176, 173)', clear, null, true],
        ['Effacer ce record', 'rgb(240, 154, 146)', clear, clear, true],
      ])
      await b.capture('modale-record-' + width)
    }
    await enter('#record-snatch', '120')
    await click('Enregistrer', '.record-editor-dialog[open]')
    await click('Séances', '.primary-nav')
    await click('Ouvrir : Record tardif')
    await click('Reprendre le suivi')
    await click('← Retour à la séance')
    assert.equal(await planned(), '75 kg')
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
      assert.equal(await b.evaluate('document.querySelector(".workout-record-warning")'), null)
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
    for (const width of [320, 768, 1440, 390]) {
      await b.viewport(width)
      assert.ok(await call(() => [...document.querySelectorAll('.records-group')].every(group => {
        const label = group.querySelector('.records-group-heading > span')
        if (group.clientWidth <= 44 * parseFloat(getComputedStyle(group).fontSize)) return !label.getClientRects().length
        const style = getComputedStyle(label)
        const left = label.getBoundingClientRect().left
        return parseFloat(style.fontSize) >= 12 && style.fontWeight === '600' &&
          [...group.querySelectorAll('.exercise-record')].every(cell => Math.abs(cell.getBoundingClientRect().left - left) < 1)
      }) && document.documentElement.scrollWidth <= innerWidth), 'Colonnes Records à ' + width + ' px')
    }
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
