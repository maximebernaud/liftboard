import assert from 'node:assert/strict'
import { it } from 'node:test'
import type { PersonalRecord } from '../src/data/personalRecords.ts'
import { createWorkout, loadWorkouts, updateWorkout } from '../src/data/workouts.ts'
import {
  changeAppMovement, duplicateAppSetDraft, getAppSetLoad, newE2LoadDraft, recordSnapshot,
  updateAppSet, validateAppWorkoutDraft, workoutToAppDraft,
} from '../src/lib/workoutEditorDraft.ts'
import { plannedSetLoad } from '../src/lib/workoutPresentation.ts'
import type { AppSetDraft, AppWorkoutDraft, E2LoadDraft } from '../src/types/workout.ts'

const snatch = { exerciseId: 'snatch', oneRepMaxKg: 100 } as const
const squat = { exerciseId: 'front-squat', oneRepMaxKg: 160 } as const
const records = [snatch, squat]
const base: AppSetDraft = { id: 'serie', repsInput: '3', intensityInput: '75', rounding: { mode: 'exact' } }
const notes = { before: 'Préparer la barre', during: 'Pause', after: 'Débrief' }
function draft(...sets: AppSetDraft[]): AppWorkoutDraft {
  return { id: 'seance', title: 'Technique', date: '2026-11-28', notes: { ...notes },
    exercises: [{ id: 'bloc', exerciseId: 'snatch', sets }] }
}
function percentage(record: PersonalRecord): AppSetDraft {
  return { ...base, e2: { ...newE2LoadDraft(base), reference: recordSnapshot(record) } }
}
function save(source: AppWorkoutDraft, current: PersonalRecord[]) {
  const result = validateAppWorkoutDraft(source, current)
  assert.ok(result.valid, JSON.stringify(result.errors))
  return result.workout
}
function method(set: AppSetDraft, method: E2LoadDraft['method']): AppSetDraft {
  return { ...set, e2: { ...(set.e2 ?? newE2LoadDraft(set)), method } }
}
function withMethod(source: AppWorkoutDraft, index: number, next: E2LoadDraft['method']) {
  const block = source.exercises[0], set = block.sets[index]
  return updateAppSet(source, block.id, set.id, { e2: method(set, next).e2 })
}

// Même entrée de validation, écriture ciblée et relecture JSON que dans l'éditeur.
function roundTrip(initial: AppWorkoutDraft, previous: PersonalRecord[], current: PersonalRecord[],
  edit: (draft: AppWorkoutDraft) => AppWorkoutDraft, expected: number[]) {
  const values = new Map<string, string>()
  const storage = { getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) } }
  const original = save(initial, previous)
  assert.ok(createWorkout(original, storage).ok)
  const read = () => {
    const loaded = loadWorkouts(storage)
    assert.ok(loaded.ok)
    return loaded.workouts[0]
  }
  const edited = edit(workoutToAppDraft(read()))
  const block = edited.exercises[0]
  const displayed = block.sets.map(set => getAppSetLoad(set, current, block.exerciseId))
  assert.ok(updateWorkout(save(edited, current), original, storage).ok)
  const restored = read()
  assert.deepEqual(restored.notes, notes)
  assert.deepEqual(displayed, expected.map(kg => ({ status: 'ready', exactKg: kg, selectedKg: kg })))
  assert.deepEqual(restored.exercises[0].sets.map(set => plannedSetLoad(set)?.selectedKg), expected)
  return restored
}

it('recalcule 75 % du Front Squat après le passage en charge libre, jusque dans le stockage', () => {
  const restored = roundTrip(draft(base), records, records, source => {
    const hidden = withMethod(source, 0, 'manual')
    return withMethod(changeAppMovement(hidden, 'bloc', 'front-squat'), 0, 'legacy')
  }, [120])
  assert.equal(restored.exercises[0].exerciseId, 'front-squat')
})

it('duplique le % du 1RM masqué après changement de Record en gardant 60 kg et en enregistrant 75 kg', () => {
  const old = { ...snatch, oneRepMaxKg: 80 }
  const restored = roundTrip(draft(percentage(old)), [old], [snatch], source => {
    const hidden = method(source.exercises[0].sets[0], 'legacy')
    const copy = duplicateAppSetDraft(hidden, [snatch])
    return { ...source, exercises: [{ ...source.exercises[0], sets: [method(hidden, 'percentage'), method(copy, 'percentage')] }] }
  }, [60, 75])
  const [original, copy] = restored.exercises[0].sets
  assert.notEqual(original.id, copy.id)
  assert.deepEqual(original, save(draft(percentage(old)), [old]).exercises[0].sets[0])
  assert.ok(copy.schemaVersion === 2 && copy.kind === 'load-reps' && copy.loading?.method === 'percentage')
  assert.deepEqual(copy.loading.reference, recordSnapshot(snatch))
})

it('invalide toutes les charges historiques du bloc, conserve les saisies et laisse les autres blocs intacts', () => {
  const source = draft(base, { ...base, id: 'serie2', rounding: { mode: 'down', increment: 5 } })
  source.exercises.push({ id: 'autre', exerciseId: 'snatch', sets: [{ ...base, id: 'intacte' }] })
  const editing = workoutToAppDraft(save(source, records))
  const second = editing.exercises[0].sets[1]
  const hidden = updateAppSet(editing, 'bloc', second.id, {
    kind: 'duration', durationInput: '45', repsOnlyInput: '7',
    e2: { ...newE2LoadDraft(second), method: 'manual', manualInput: '62,5', reference: recordSnapshot(snatch) },
  })
  const before = structuredClone(hidden)
  const changed = changeAppMovement(hidden, 'bloc', 'front-squat')
  assert.deepEqual(hidden, before)
  assert.deepEqual(changed.exercises[1], hidden.exercises[1])
  const [direct, inactive] = changed.exercises[0].sets
  assert.deepEqual(getAppSetLoad(direct, records, 'front-squat'), { status: 'ready', exactKg: 120, selectedKg: 120 })
  assert.deepEqual({ ...inactive, savedLoad: second.savedLoad }, hidden.exercises[0].sets[1])
  assert.equal(inactive.savedLoad, undefined)
  assert.equal(getAppSetLoad({ ...inactive, kind: 'load-reps' }, records, 'front-squat').status, 'ready')
  const loaded = updateAppSet(changed, 'bloc', second.id, { kind: 'load-reps' })
  const again = changeAppMovement(withMethod(loaded, 1, 'none'), 'bloc', 'back-squat')
  const missing = withMethod(again, 1, 'legacy')
  for (const set of missing.exercises[0].sets) assert.deepEqual(getAppSetLoad(set, records, 'back-squat'), { status: 'missing-record' })
  assert.deepEqual(save(missing, records).exercises[0].sets.map(plannedSetLoad), [null, null])
})

it('conserve la charge figée après changement de méthode et sélection du même mouvement', () => {
  const editing = workoutToAppDraft(save(draft(base), records))
  const hidden = withMethod(editing, 0, 'manual')
  const unchanged = withMethod(changeAppMovement(hidden, 'bloc', 'snatch'), 0, 'legacy')
  const current = [{ ...snatch, oneRepMaxKg: 200 }]
  assert.deepEqual(save(unchanged, current).exercises[0].sets[0], save(draft(base), records).exercises[0].sets[0])
})

for (const active of ['legacy', 'percentage', 'manual', 'none'] as const) {
  it(`duplique en méthode ${active} avec les deux calculs à jour, le choix explicite et la charge libre`, () => {
    const programmed = percentage(squat)
    programmed.e2!.rounding = { mode: 'up', increment: 5 }
    const source = workoutToAppDraft(save(draft(programmed), records)).exercises[0].sets[0]
    const set = method(source, active)
    // Le formulaire peut conserver simultanément les saisies des trois méthodes.
    set.intensityInput = '50'
    set.e2!.manualInput = '82,5'
    const current = [snatch, { ...squat, oneRepMaxKg: 175 }]
    const original = structuredClone(set)
    const copy = duplicateAppSetDraft(set, current)
    assert.equal(copy.e2?.method, active)
    assert.equal(copy.e2?.savedPlan, undefined)
    assert.deepEqual(copy.e2?.reference, recordSnapshot(current[1]))
    assert.equal(copy.repsInput, '3')
    assert.notEqual(copy.id, set.id)
    for (const [next, exactKg, selectedKg] of [
      ['percentage', 131.25, 135], ['legacy', 50, 50], ['manual', 82.5, 82.5],
    ] as const) {
      assert.deepEqual(getAppSetLoad(method(copy, next), current, 'snatch'), { status: 'ready', exactKg, selectedKg })
    }
    assert.notEqual(copy.e2?.rounding, set.e2?.rounding)
    assert.notEqual(copy.rounding, set.rounding)
    copy.e2!.manualInput = '12'
    assert.deepEqual(set, original)
  })
}

it('retire la charge historique également quand sa copie est créée en charge libre', () => {
  const set = workoutToAppDraft(save(draft(base), records)).exercises[0].sets[0]
  const current = [{ ...snatch, oneRepMaxKg: 120 }]
  const copy = duplicateAppSetDraft(method(set, 'manual'), current)
  assert.deepEqual(getAppSetLoad(method(copy, 'legacy'), current, 'snatch'), { status: 'ready', exactKg: 90, selectedKg: 90 })
  assert.deepEqual(set.savedLoad, { exactKg: 75, selectedKg: 75 })
})

it('garde le mouvement de référence disparu sans recopier ses kilos ni choisir le Record du bloc', () => {
  const source = workoutToAppDraft(save(draft(percentage(squat)), records)).exercises[0].sets[0]
  const copy = method(duplicateAppSetDraft(method(source, 'legacy'), [snatch]), 'percentage')
  assert.equal(copy.e2?.reference?.exerciseId, 'front-squat')
  assert.equal(copy.e2?.reference?.oneRepMaxKg, null)
  assert.deepEqual(getAppSetLoad(copy, [snatch], 'snatch'), { status: 'invalid-input' })
  const result = validateAppWorkoutDraft(draft(copy), [snatch])
  assert.equal(result.valid, false)
  assert.match(result.errors.blocks.bloc.fields[copy.id].reference!, /plus disponible/)
  assert.deepEqual(getAppSetLoad(source, [snatch], 'snatch'), { status: 'ready', exactKg: 120, selectedKg: 120 })
})
