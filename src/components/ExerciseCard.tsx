import type { Exercise } from '../data/exercises'
import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { parseOneRepMax, type PersonalRecord } from '../data/personalRecords'
import { handleNumericArrow } from '../lib/numericInput'
import type { RecordEditDraft } from '../lib/recordDiscard'

type ExerciseCardProps = {
  exercise: Exercise
  record?: PersonalRecord
  storageUnavailable: boolean
  isEditing: boolean
  isActive: boolean
  onStartEditing: () => void
  onStopEditing: () => void
  onDirtyChange: (draft: RecordEditDraft | null) => void
  onSave: (oneRepMaxKg: number, original: PersonalRecord | null) => string | null
  onDelete: (original: PersonalRecord) => string | null
}

function focusInput(input: HTMLInputElement | null) {
  input?.focus({ preventScroll: true })
}

function ExerciseCard({
  exercise,
  record,
  storageUnavailable,
  isEditing,
  isActive,
  onStartEditing,
  onStopEditing,
  onDirtyChange,
  onSave,
  onDelete,
}: ExerciseCardProps) {
  const [draft, setDraft] = useState('')
  const [initialDraft, setInitialDraft] = useState('')
  const [originalRecord, setOriginalRecord] = useState<PersonalRecord | null>(null)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [editorExpanded, setEditorExpanded] = useState(false)
  const editorDialog = useRef<HTMLDialogElement>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  const deleteButton = useRef<HTMLButtonElement>(null)
  const cancelDeleteButton = useRef<HTMLButtonElement>(null)
  const deleteDialog = useRef<HTMLDialogElement>(null)
  const restoreEditFocus = useRef(false)
  const { id, name } = exercise
  const inputId = `record-${id}`
  const formattedRecord = record?.oneRepMaxKg.toString().replace('.', ',')

  // Masquer le dialogue conserve le brouillon monté et sa référence de conflit.
  useEffect(() => {
    const dialog = editorDialog.current
    if (isEditing && isActive && editorExpanded) {
      dialog?.showModal()
      if (dialog) dialog.scrollTop = 0
      dialog?.querySelector('input')?.focus({ preventScroll: true })
    } else {
      deleteDialog.current?.close()
      dialog?.close()
    }
    return () => { dialog?.close() }
  }, [isEditing, isActive, editorExpanded])

  // Le bouton revient dans le DOM après la fermeture de l'éditeur.
  useEffect(() => {
    if (!isEditing && restoreEditFocus.current) {
      editButton.current?.focus({ preventScroll: true })
      restoreEditFocus.current = false
    }
  }, [isEditing])

  function startEditing() {
    setEditorExpanded(true)
    if (isEditing) return
    setDraft(formattedRecord ?? '')
    setInitialDraft(formattedRecord ?? '')
    // Cette référence reste stable, même si les props changent après un événement storage.
    setOriginalRecord(record ? { ...record } : null)
    setValidationError(null)
    setSaveError(null)
    onStartEditing()
  }

  function stopEditing() {
    setEditorExpanded(false)
    setDraft('')
    setValidationError(null)
    setSaveError(null)
    restoreEditFocus.current = true
    onStopEditing()
  }

  function suspendEditing() {
    editorDialog.current?.close()
    setEditorExpanded(false)
    editButton.current?.focus({ preventScroll: true })
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaveError(null)
    const oneRepMaxKg = parseOneRepMax(draft)

    if (oneRepMaxKg === null) {
      setValidationError('Saisissez un nombre supérieur à 0, avec une virgule ou un point si nécessaire.')
      return
    }

    setValidationError(null)
    const error = onSave(oneRepMaxKg, originalRecord)
    if (error) {
      setSaveError(error)
      return
    }

    stopEditing()
  }

  function changeDraft(value: string) {
    setDraft(value)
    onDirtyChange(value !== initialDraft ? { exerciseId: id, original: originalRecord, input: value } : null)
    setValidationError(null)
    setSaveError(null)
  }

  function openDeleteDialog() {
    setDeleteError(null)
    deleteDialog.current?.showModal()
    cancelDeleteButton.current?.focus({ preventScroll: true })
  }

  function handleDelete() {
    if (!deleteDialog.current?.open || !originalRecord) return

    const error = onDelete(originalRecord)
    if (error) {
      setDeleteError(error)
      return
    }

    deleteDialog.current.close()
    stopEditing()
  }

  return (
    <article className="exercise-card" aria-labelledby={`${inputId}-title`}>
      <h3 id={`${inputId}-title`}>{name}</h3>
      <p className="exercise-record" aria-live="polite" aria-atomic="true">
        {storageUnavailable ? 'Records indisponibles' : record ? (
          <span className="record-value">{formattedRecord} <span>kg</span></span>
        ) : (
          <><span className="record-indicator" aria-hidden="true" />Record non renseigné</>
        )}
      </p>
      <div className="record-actions">
        <button
          ref={editButton}
          className={record && !isEditing ? 'record-button record-button-edit' : 'record-button'}
          type="button"
          disabled={storageUnavailable && !isEditing}
          aria-label={`${isEditing ? 'Reprendre la saisie' : record ? 'Modifier le record' : 'Ajouter un record'} : ${name}`}
          aria-haspopup="dialog"
          onClick={startEditing}
        >
          {isEditing ? 'Reprendre la saisie' : record ? 'Modifier' : 'Ajouter un record'}
        </button>
      </div>
      <dialog ref={editorDialog} className="record-dialog record-editor-dialog"
        aria-labelledby={`${inputId}-editor-title`} aria-describedby={`${inputId}-hint`}
        onCancel={(event) => { event.preventDefault(); suspendEditing() }}>
        {isEditing && (
          <>
            <p className="record-editor-kicker">{originalRecord ? 'Modifier le record' : 'Ajouter un record'}</p>
            <h2 id={`${inputId}-editor-title`}>{name}</h2>
            <form id={`${inputId}-form`} className="record-form" onSubmit={handleSubmit} noValidate>
              <label htmlFor={inputId}>Record pour {name} (kg)</label>
              <div className="record-input-unit">
                <input
                  id={inputId}
                  name="oneRepMaxKg"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  ref={focusInput}
                  value={draft}
                  onChange={(event) => changeDraft(event.target.value)}
                  onKeyDown={(event) => handleNumericArrow(event.nativeEvent, event.currentTarget.value, 'record', changeDraft)}
                  aria-invalid={validationError !== null}
                  aria-describedby={`${inputId}-hint${validationError ? ` ${inputId}-error` : ''}${saveError ? ` ${inputId}-save-error` : ''}`}
                />
                <span aria-hidden="true">kg</span>
              </div>
              <p id={`${inputId}-hint`} className="record-hint">Par exemple : 82,5 ou 82.5.</p>
              {validationError && (
                <p id={`${inputId}-error`} className="record-error" role="alert">{validationError}</p>
              )}
              {saveError && (
                <p id={`${inputId}-save-error`} className="record-error" role="alert">{saveError}</p>
              )}
              <div className="record-form-actions">
                <button className="record-button" type="button" onClick={stopEditing}>Annuler</button>
                <button className="record-button record-button-primary" type="submit">Enregistrer</button>
              </div>
              <button className="record-button record-suspend" type="button" onClick={suspendEditing}>Reprendre plus tard</button>
              <p className="record-hint">Entrée : enregistrer · Échap : conserver la saisie pour plus tard.</p>
              {originalRecord && (
                <div className="record-delete-action">
                  <button
                    ref={deleteButton}
                    className="record-button record-button-delete"
                    type="button"
                    aria-label={`Effacer ce record : ${name}`}
                    aria-haspopup="dialog"
                    onClick={openDeleteDialog}
                  >
                    Effacer ce record
                  </button>
                </div>
              )}
            </form>
          </>
        )}
      </dialog>
      <dialog
        ref={deleteDialog}
        className="record-dialog"
        aria-labelledby={`${inputId}-dialog-title`}
        aria-describedby={`${inputId}-dialog-description`}
        onClose={() => {
          setDeleteError(null)
          if (isActive && isEditing) deleteButton.current?.focus({ preventScroll: true })
        }}
      >
        <h3 id={`${inputId}-dialog-title`}>Effacer ce record ?</h3>
        <p id={`${inputId}-dialog-description`} className="record-dialog-description">
          Le record <strong>{name} de {originalRecord?.oneRepMaxKg.toString().replace('.', ',')} kg</strong> sera définitivement supprimé.
        </p>
        {deleteError && <p className="record-error" role="alert">{deleteError}</p>}
        <div className="record-dialog-actions">
          <button
            ref={cancelDeleteButton}
            className="record-button record-button-primary"
            type="button"
            onClick={() => deleteDialog.current?.close()}
          >
            Annuler
          </button>
          <button
            className="record-button record-button-confirm-delete"
            type="button"
            onClick={handleDelete}
          >
            Effacer le record
          </button>
        </div>
      </dialog>
    </article>
  )
}

export default ExerciseCard
