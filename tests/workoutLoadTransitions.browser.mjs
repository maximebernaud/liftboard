// Deux parcours publics complets, chacun dans un profil Chrome neuf.
import assert from 'node:assert/strict'
import { realpath } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { test } from 'node:test'
import { startBrowser } from './helpers/browser.mjs'
import { exercisePickerActions } from './helpers/exercisePicker.mjs'

const temp = await realpath(tmpdir())
assert.equal(await realpath(process.cwd()), temp, 'Exécuter depuis un dossier temporaire hors dépôt.')
const row = index => `.workout-set:nth-child(${index})`

for (const scenario of ['Changement de mouvement', 'Duplication de série']) {
  test(scenario, async () => {
    const movement = scenario === 'Changement de mouvement'
    const browser = await startBrowser(process.argv[2], temp)
    const { call, click, enter, settle, reload } = browser
    const { addExercise, changeExercise } = exercisePickerActions(browser)
    const labels = selector => call(selector => [...document.querySelectorAll(selector)].map(el => el.textContent.trim()), selector)
    const draftLoads = () => labels('.workout-set .workout-load strong')
    const detailLoads = () => labels('.workout-detail .workout-comparison-planned strong')
    const storedSets = () => call(() => JSON.parse(localStorage.getItem('liftboard.workouts.v1'))[0].exercises[0].sets)
    async function select(index, suffix, value) {
      if (await call(scope => document.querySelector(scope + ' .workout-set-editor').hidden, row(index))) {
        await click('Modifier', row(index))
      }
      await call((scope, suffix, value) => {
        const field = document.querySelector(scope + ' select[id$="-' + suffix + '"]')
        if (!field.getClientRects().length) throw Error('Champ masqué : ' + suffix)
        field.value = value
        field.dispatchEvent(new Event('change', { bubbles: true }))
      }, row(index), suffix, value)
      await settle()
    }
    async function record(action, name, id, kg) {
      await click(action + ' : ' + name)
      await enter('#record-' + id, String(kg))
      await click('Enregistrer', '.record-editor-dialog[open]')
    }
    try {
      await click('Records', '.primary-nav')
      await record('Ajouter un record', 'Snatch', 'snatch', movement ? 100 : 80)
      if (movement) await record('Ajouter un record', 'Front Squat', 'front-squat', 160)
      await click('Séances', '.primary-nav')
      await click('+ Nouvelle séance')
      await enter('#workout-title', scenario)
      await addExercise('snatch')
      await enter('.workout-set [id$="-reps"]', '3')
      if (!movement) {
        await select(1, 'method', 'percentage')
        await select(1, 'reference', 'snatch')
      }
      await enter('.workout-set [id$="-intensity"]', '75')
      await click('Enregistrer la séance')
      const [original] = await storedSets()
      assert.equal((movement ? original.load : original.loading.load).selectedKg, movement ? 75 : 60)
      if (!movement) {
        await click('Records', '.primary-nav')
        await record('Modifier le record', 'Snatch', 'snatch', 100)
        await click('Séances', '.primary-nav')
      }
      await click('Ouvrir', '.workout-session-list')
      await click('Modifier', '.workout-detail')
      assert.deepEqual(await draftLoads(), [movement ? '75 kg' : '60 kg'])
      if (movement) {
        await select(1, 'method', 'manual')
        await changeExercise('front-squat')
        await select(1, 'method', 'legacy')
      } else {
        await select(1, 'method', 'legacy')
        await click('Dupliquer la série', row(1))
        await select(2, 'method', 'percentage')
        await select(1, 'method', 'percentage')
      }
      const draft = await draftLoads()
      assert.deepEqual(await storedSets(), [original])
      await click('Enregistrer les modifications')
      await click('Ouvrir', '.workout-session-list')
      const detail = await detailLoads()
      assert.match((await labels('.workout-detail .workout-exercise h2'))[0], movement ? /Front Squat/ : /Snatch/)
      const saved = await storedSets()
      await reload()
      if (!await call(() => Boolean(document.querySelector('.workout-detail')))) await click('Ouvrir', '.workout-session-list')
      const reloaded = await detailLoads()
      assert.deepEqual(await storedSets(), saved)
      await click('Démarrer le suivi', '.workout-detail')
      const tracking = await labels('.workout-execution-result strong')
      const stored = saved.map(set => (set.load ?? set.loading.load).selectedKg + ' kg')
      const values = { draft, detail, stored, reloaded, tracking }
      console.log(scenario, JSON.stringify(values))
      const expected = movement ? ['120 kg'] : ['60 kg', '75 kg']
      for (const [stage, actual] of Object.entries(values)) assert.deepEqual(actual, expected, stage)
      assert.equal(saved[0].id, original.id)
      if (!movement) {
        assert.deepEqual(saved[0], original)
        assert.notEqual(saved[1].id, original.id)
        assert.deepEqual(saved.map(set => set.loading.reference.oneRepMaxKg), [80, 100])
      }
      assert.deepEqual(await storedSets(), saved)
      assert.deepEqual(browser.errors, [])
    } finally {
      browser.close()
    }
  })
}
