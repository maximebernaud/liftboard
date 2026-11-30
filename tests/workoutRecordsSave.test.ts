import assert from 'node:assert/strict'
import { it } from 'node:test'
import { loadPersonalRecords, recordsStorageKey } from '../src/data/personalRecords.ts'
import { newE2LoadDraft, recordSnapshot, validateAppWorkoutDraft, workoutDraftNeedsRecords, workoutToAppDraft } from '../src/lib/workoutEditorDraft.ts'
import { plannedSetLoad } from '../src/lib/workoutPresentation.ts'
import type { AppSetDraft, AppWorkoutDraft } from '../src/types/workout.ts'

const snatch = { exerciseId: 'snatch', oneRepMaxKg: 100 } as const
const base: AppSetDraft = { id: 's', repsInput: '003', intensityInput: '75', rounding: { mode: 'exact' } }
const percentage = { ...newE2LoadDraft(base), reference: recordSnapshot(snatch) }
function draft(...sets: AppSetDraft[]): AppWorkoutDraft {
  return { id: 'séance', title: 'Technique', date: '2026-11-30', notes: { before: '', during: '', after: '' },
    exercises: [{ id: 'bloc', exerciseId: 'snatch', sets }] }
}

for (const [label, raw] of [
  ['clé absente', null], ['collection vide', '[]'],
  ['autre mouvement', '[{"exerciseId":"front-squat","oneRepMaxKg":150}]'],
] as const) {
  it('conserve les règles sans record Snatch — ' + label, () => {
    const read = loadPersonalRecords({ getItem: () => raw })
    assert.equal(read.error, null)
    const legacy = validateAppWorkoutDraft(draft(base), read.records)
    assert.ok(legacy.valid)
    assert.equal(plannedSetLoad(legacy.workout.exercises[0].sets[0]), null)
    const chosen = validateAppWorkoutDraft(draft({ ...base, e2: percentage }), read.records)
    assert.equal(chosen.valid, false)
    assert.match(chosen.errors.blocks.bloc.fields.s.reference ?? '', /plus disponible/)
  })
}

for (const [label, readFault] of [
  ['accès refusé', () => { throw new Error('Lecture de test') }],
  ['JSON illisible', () => '['], ['structure invalide', () => '{}'],
  ['record invalide', () => '[{"exerciseId":"snatch","oneRepMaxKg":0}]'],
] as const) {
  it('refuse la résolution, puis relit la collection rétablie — ' + label, () => {
    let failing = true
    const storage = { getItem(key: string) {
      assert.equal(key, recordsStorageKey)
      return failing ? readFault() : JSON.stringify([snatch])
    } }
    const source = draft(base, { ...base, id: 'ref', e2: percentage })
    const before = structuredClone(source)
    const failure = loadPersonalRecords(storage)
    assert.equal(failure.records, null)
    assert.ok(failure.error)
    assert.equal(validateAppWorkoutDraft(draft(base), failure.records).valid, false)
    assert.equal(validateAppWorkoutDraft(source, failure.records).workout, null)
    failing = false
    const recovered = loadPersonalRecords(storage)
    assert.equal(recovered.error, null)
    const result = validateAppWorkoutDraft(source, recovered.records)
    assert.ok(result.valid)
    assert.deepEqual(result.workout.exercises[0].sets.map(s => plannedSetLoad(s)?.selectedKg), [75, 75])
    assert.deepEqual(source, before)
  })
}

it('ne consulte que les références de la méthode active et conserve les plans figés', () => {
  const source = draft(base, { ...base, id: 'pourcentage', e2: percentage },
    { ...base, id: 'libre', e2: { ...percentage, method: 'manual', manualInput: '32,5' } },
    { ...base, id: 'sans', e2: { ...percentage, method: 'none' } },
    { ...base, id: 'reps', kind: 'reps', repsOnlyInput: '5', e2: percentage },
    { ...base, id: 'temps', kind: 'duration', durationInput: '30', e2: percentage })
  const initial = validateAppWorkoutDraft(source, [snatch])
  assert.ok(initial.valid)
  const frozen = workoutToAppDraft(initial.workout)
  assert.equal(workoutDraftNeedsRecords(frozen), false)
  assert.deepEqual(validateAppWorkoutDraft(frozen, null).workout, initial.workout)
  for (const set of source.exercises[0].sets) {
    assert.equal(workoutDraftNeedsRecords(draft(set)), ['s', 'pourcentage'].includes(set.id), set.id)
  }
  const plan = frozen.exercises[0].sets[1].e2
  assert.ok(plan?.savedPlan)
  for (const changed of [{ intensityInput: '80' }, { rounding: { mode: 'up', increment: 5 } } as const,
    { reference: recordSnapshot({ exerciseId: 'front-squat', oneRepMaxKg: 120 }) }]) {
    assert.equal(workoutDraftNeedsRecords(draft({ ...base, e2: { ...plan, ...changed } })), true)
  }
  assert.equal(workoutDraftNeedsRecords(draft({ ...base, savedLoad: null })), false)
  const variant = draft(base)
  variant.exercises[0].exerciseId = 'power-snatch'
  assert.equal(workoutDraftNeedsRecords(variant), false)
  assert.ok(validateAppWorkoutDraft(variant, null).valid)
})

it('demande une référence explicite avant tout accès au stockage pour le % du 1RM', () => {
  const source = draft({ ...base, e2: { ...percentage, reference: null } })
  assert.equal(workoutDraftNeedsRecords(source), false)
  const validation = validateAppWorkoutDraft(source, [])
  assert.equal(validation.valid, false)
  assert.match(validation.errors.blocks.bloc.fields.s.reference ?? '', /explicitement/)
})
