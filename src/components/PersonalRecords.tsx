import { useEffect, useRef, useState } from 'react'
import {
  type PersonalRecord,
  type RecordMutation,
  type RecordsLoadResult,
} from '../data/personalRecords'
import ExerciseCard from './ExerciseCard'
import { exercises, isRecordExerciseId, type Exercise } from '../data/exercises'
import ExercisePicker from './ExercisePicker'
import { isTouchActivation } from './exercisePickerViewport'
import WorkoutConfirmation from './WorkoutConfirmation'
import { recordDiscardMessage, type RecordEditDraft } from '../lib/recordDiscard'
import './PersonalRecords.css'

type PersonalRecordsProps = {
  isActive: boolean
  storedRecords: RecordsLoadResult
  onPersist: (mutation: RecordMutation) => string | null
  onReload: () => void
  onPendingChange: (pending: boolean) => void
}

function PersonalRecords({ isActive, storedRecords, onPersist, onReload, onPendingChange }: PersonalRecordsProps) {
  const [editingExerciseId, setEditingExerciseId] = useState<Exercise['id'] | null>(null)
  const [unsavedDraft, setUnsavedDraft] = useState<RecordEditDraft | null>(null)
  const hasUnsavedChanges = unsavedDraft !== null
  const [pendingExerciseId, setPendingExerciseId] = useState<Exercise['id'] | null>(null)
  const [picker, setPicker] = useState<{ openedByTouch: boolean } | null>(null)
  const [addedExerciseId, setAddedExerciseId] = useState<Exercise['id'] | null>(null)
  const catalog = useRef<HTMLDivElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const focusAfterDeletion = useRef<HTMLButtonElement[] | null>(null)
  useEffect(() => {
    const candidates = focusAfterDeletion.current
    focusAfterDeletion.current = null
    if (!isActive || !candidates) return
    const next = candidates.find(button => button.isConnected && !button.disabled) ?? addButton.current
    next?.focus()
  }, [storedRecords, isActive])
  useEffect(() => { onPendingChange(editingExerciseId !== null) }, [editingExerciseId, onPendingChange])

  useEffect(() => {
    if (!hasUnsavedChanges) return
    function protectDraft(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', protectDraft)
    return () => window.removeEventListener('beforeunload', protectDraft)
  }, [hasUnsavedChanges])

  function changeEditor(exerciseId: Exercise['id']) {
    if (hasUnsavedChanges) { setPendingExerciseId(exerciseId); return }
    setAddedExerciseId(exerciseId)
    setEditingExerciseId(exerciseId)
  }

  const { records, error } = storedRecords
  const displayed = exercises.filter((exercise) => isRecordExerciseId(exercise.id) ||
    records?.some((record) => record.exerciseId === exercise.id) || exercise.id === editingExerciseId ||
    exercise.id === addedExerciseId || exercise.id === pendingExerciseId)
  const categoryOf = (exercise: Exercise) => 'category' in exercise ? exercise.category : 'Autres mouvements'
  const discardMessage = unsavedDraft && pendingExerciseId ? recordDiscardMessage(unsavedDraft, pendingExerciseId) : null

  function deleteRecord(original: PersonalRecord) {
    const error = onPersist({ exerciseId: original.exerciseId, original, oneRepMaxKg: null })
    if (!error && !isRecordExerciseId(original.exerciseId)) {
      // L'ordre du catalogue affiché tient compte du regroupement des cartes.
      const buttons = Array.from(catalog.current?.querySelectorAll<HTMLButtonElement>('.record-actions button') ?? [])
      const index = buttons.findIndex(button => button.closest('li')?.id === `record-${original.exerciseId}-row`)
      focusAfterDeletion.current = index < 0 ? [] : [...buttons.slice(index + 1), ...buttons.slice(0, index).reverse()]
    }
    return error
  }

  return (
    <>
      <button ref={addButton} className="record-button records-add-movement" type="button" disabled={records === null}
        aria-haspopup="dialog" onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true })
          setPicker({ openedByTouch: isTouchActivation(event.nativeEvent) })
        }}>Ajouter un mouvement</button>
      {records === null && (
        <div className="records-storage-error">
          <p role="alert">{error}</p>
          <p>Les modifications sont bloquées pour protéger vos données.</p>
          <button className="record-button" type="button" onClick={onReload}>
            Réessayer le chargement
          </button>
        </div>
      )}
      {(records !== null || editingExerciseId !== null) && (
        <div ref={catalog} className="records-catalog">
          {[...new Set(displayed.map(categoryOf))].map((category, index) => (
            <section className="records-group" key={category} aria-labelledby={`records-category-${index}`}>
              <div className="records-group-heading">
                <h2 id={`records-category-${index}`}>{category}</h2>
                <span aria-hidden="true">Record 1RM</span>
              </div>
              <ul className="exercise-grid">
                {displayed.filter((exercise) => categoryOf(exercise) === category).map((exercise) => (
                  <li key={exercise.id} id={`record-${exercise.id}-row`}>
                    <ExerciseCard
                      exercise={exercise}
                      record={records?.find((record) => record.exerciseId === exercise.id)}
                      storageUnavailable={records === null}
                      isEditing={editingExerciseId === exercise.id}
                      isActive={isActive}
                      onStartEditing={() => changeEditor(exercise.id)}
                      onStopEditing={() => { setEditingExerciseId(null); setUnsavedDraft(null); setAddedExerciseId(null) }}
                      onDirtyChange={setUnsavedDraft}
                      onSave={(oneRepMaxKg, original) => onPersist({ exerciseId: exercise.id, original, oneRepMaxKg })}
                      onDelete={deleteRecord}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <p className="records-storage-note records-footer">
        Vos records sont enregistrés uniquement dans ce navigateur, sur cet appareil.
      </p>
      {picker && <ExercisePicker purpose="record" openedByTouch={picker.openedByTouch} onCancel={() => setPicker(null)} onSelect={(id) => {
        setAddedExerciseId(id)
        setPicker(null)
        requestAnimationFrame(() => document.getElementById(`record-${id}-row`)?.querySelector<HTMLButtonElement>('.record-actions button')?.click())
      }} />}
      {pendingExerciseId && discardMessage && (
        <WorkoutConfirmation title="Modifications non enregistrées" cancelLabel="Continuer à modifier" confirmLabel="Abandonner les modifications"
          onCancel={() => { setPendingExerciseId(null); setAddedExerciseId(editingExerciseId) }}
          onConfirm={() => {
            setEditingExerciseId(pendingExerciseId)
            setAddedExerciseId(pendingExerciseId)
            setUnsavedDraft(null)
            setPendingExerciseId(null)
          }}>
          <p>{discardMessage.change}</p>
          <p>{discardMessage.consequence}</p>
        </WorkoutConfirmation>
      )}
    </>
  )
}

export default PersonalRecords
