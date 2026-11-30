import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { test } from 'node:test'
import { startBrowser } from './helpers/browser.mjs'
import { exercisePickerActions } from './helpers/exercisePicker.mjs'

const key = 'liftboard.workouts.v1'
const fixture = {
  id: 'programme', title: 'Programme initial', status: 'planned', date: '2026-11-24',
  notes: { before: 'Échauffement', during: 'Technique', after: 'Récupération' },
  exercises: [{ id: 'bloc', exerciseId: 'snatch', sets: [
    { id: 'modifier', reps: 2, intensityPct: 60, rounding: { mode: 'exact' }, load: { exactKg: 60, selectedKg: 60 } },
    { id: 'figee', reps: 2, intensityPct: 50, rounding: { mode: 'exact' }, load: { exactKg: 40, selectedKg: 40 } },
    { id: 'libre', schemaVersion: 2, kind: 'load-reps', reps: 5, loading: { method: 'manual', loadKg: 12.5 } },
    { id: 'chrono', schemaVersion: 2, kind: 'duration', durationSeconds: 30 },
  ] }],
}
const performance = structuredClone(fixture)
performance.id = 'temoin'
performance.title = 'Séance témoin'
performance.exercises[0].sets[0].execution = { completed: true, reps: 2, loadKg: 60 }

function interceptStorage(key) {
  const { getItem, setItem } = Storage.prototype
  const probe = window.recordsProbe = { fail: true, reads: 0, writes: 0 }
  Storage.prototype.getItem = function (name) {
    if (this === localStorage && name === 'liftboard.personal-records.v1') {
      probe.reads++
      if (probe.fail) throw new DOMException('Lecture de test', 'SecurityError')
    }
    return getItem.call(this, name)
  }
  Storage.prototype.setItem = function (name, value) {
    if (this === localStorage && name === key) probe.writes++
    return setItem.call(this, name, value)
  }
  probe.restore = () => Object.assign(Storage.prototype, { getItem, setItem })
}

for (const edit of [false, true]) {
  const name = edit ? 'Modification' : 'Création'
  test(name, async () => {
    const browser = await startBrowser(process.argv[2], tmpdir())
    const { call, click, enter, reload, settle } = browser
    const action = edit ? 'Enregistrer les modifications' : 'Enregistrer la séance'
    const raw = () => call(key => localStorage.getItem(key), key)
    const snapshot = () => call(() => {
      const form = document.querySelector('.workout-editor')
      return form && {
        fields: [...form.querySelectorAll('input, select, textarea')].map(el => [el.id, el.value]),
        blocks: [...form.querySelectorAll('.workout-exercise')].map(el => el.getAttribute('aria-labelledby')),
        open: [...form.querySelectorAll('[aria-expanded]')].map(el => el.getAttribute('aria-expanded')),
        dirty: document.querySelector('.workout-draft-state').textContent,
      }
    })
    async function method(value) {
      await call(value => {
        const field = document.querySelector('.workout-set select[id$="-method"]')
        field.value = value
        field.dispatchEvent(new Event('change', { bubbles: true }))
      }, value)
      await settle()
    }
    try {
      await click('Records', '.primary-nav')
      await click('Ajouter un record : Snatch')
      await enter('#record-snatch', '100')
      await click('Enregistrer', '.record-editor-dialog[open]')
      await click('Séances', '.primary-nav')
      if (edit) {
        await call((key, items) => localStorage.setItem(key, JSON.stringify(items)), key, [fixture, performance])
        await reload()
        await click('Ouvrir : Programme initial')
        await click('Modifier', '.workout-detail')
      } else {
        await click('+ Nouvelle séance')
        await exercisePickerActions(browser).addExercise('snatch')
      }
      await enter('#workout-title', name)
      await enter('#workout-date', '2026-11-30')
      await method('manual')
      await enter('.workout-set [id$="-manual-load"]', '37,5')
      await method('legacy')
      await enter('.workout-set [id$="-reps"]', '003')
      await enter('.workout-set [id$="-intensity"]', '75')
      const before = await raw()
      const fields = await snapshot()
      const preview = await call(() => document.querySelector('.workout-load strong').textContent.trim())
      assert.equal(preview, '75 kg')
      await call(interceptStorage, key)
      for (let attempt = 1; attempt <= 2; attempt++) {
        await click(action)
        await call(() => { window.recordsProbe.fail = false })
        const persisted = await raw()
        const counts = await call(() => [window.recordsProbe.reads, window.recordsProbe.writes])
        const actual = JSON.parse(persisted ?? '[]').find(item => item.id !== performance.id)
        console.log(name, { attempt, preview, reads: counts[0], writes: counts[1],
          workouts: JSON.parse(persisted ?? '[]').length, storedLoad: actual?.exercises[0].sets[0].load,
          editorOpen: Boolean(await snapshot()) })
        assert.deepEqual(counts, [attempt, 0])
        assert.equal(persisted, before)
        assert.deepEqual(await snapshot(), fields)
        assert.match(await call(() => document.querySelector('.workout-editor > [role=alert]').textContent),
          /Impossible de lire vos records.*pas été enregistrée.*conservées.*Réessayez/)
        if (attempt === 1) await call(() => { window.recordsProbe.fail = true })
      }
      await method('manual')
      assert.equal(await call(() => document.querySelector('.workout-set [id$="-manual-load"]').value), '37,5')
      await method('legacy')
      await enter('#workout-title', name + ' après reprise')
      await click(action)
      assert.deepEqual(await call(() => [window.recordsProbe.reads, window.recordsProbe.writes]), [3, 1])
      await call(() => { window.recordsProbe.restore() })
      assert.equal(await snapshot(), null)
      assert.equal(await call(() => document.querySelector('.workout-sessions [role=alert]')?.textContent ?? ''), '')
      const saved = JSON.parse(await raw())
      assert.equal(saved.length, edit ? 2 : 1)
      const item = saved.find(w => w.title === name + ' après reprise')
      assert.deepEqual(item.exercises[0].sets[0].load, { exactKg: 75, selectedKg: 75 })
      assert.equal(item.exercises[0].sets[0].reps, 3)
      assert.equal(item.date, '2026-11-30')
      if (edit) {
        assert.equal(item.id, fixture.id)
        assert.equal(item.exercises[0].id, fixture.exercises[0].id)
        assert.equal(item.exercises[0].sets[0].id, 'modifier')
        assert.deepEqual(item.exercises[0].sets.slice(1), fixture.exercises[0].sets.slice(1))
        assert.deepEqual(item.notes, fixture.notes)
        assert.deepEqual(saved.find(w => w.id === performance.id), performance)
      }
      await reload()
      assert.deepEqual(JSON.parse(await raw()), saved)
      await click('Ouvrir : ' + item.title)
      assert.equal(await call(() => document.querySelector('.workout-comparison-planned strong').textContent.trim()), '75 kg')
      await click('Démarrer le suivi', '.workout-detail')
      assert.equal(await call(() => document.querySelector('.workout-execution-result strong').textContent.trim()), '75 kg')
      console.log(name, 'Reprise : 1 écriture, 75 kg dans le stockage, le détail et le suivi après F5.')
      assert.deepEqual(browser.errors, [])
    } finally {
      browser.close()
    }
  })
}

test('Modification indépendante des records pendant la panne', async () => {
  const browser = await startBrowser(process.argv[2], tmpdir())
  const { call, click, enter, reload } = browser
  try {
    await call((key, fixture) => localStorage.setItem(key, JSON.stringify([fixture])), key, fixture)
    await reload()
    await click('Ouvrir : Programme initial')
    await click('Modifier', '.workout-detail')
    await enter('#workout-title', 'Titre modifié')
    await call(interceptStorage, key)
    await click('Enregistrer les modifications')
    assert.deepEqual(await call(() => [window.recordsProbe.reads, window.recordsProbe.writes]), [0, 1])
    await call(() => { window.recordsProbe.restore() })
    assert.deepEqual(await call(key => JSON.parse(localStorage.getItem(key)), key), [{ ...fixture, title: 'Titre modifié' }])
    assert.deepEqual(browser.errors, [])
  } finally {
    browser.close()
  }
})
