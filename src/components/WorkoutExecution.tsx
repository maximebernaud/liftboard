import { plannedSetLoad, setPrescription } from '../lib/workoutPresentation'
import type { PersonalRecord } from '../data/personalRecords'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { exercises } from '../data/exercises'
import { completeWorkout, loadWorkouts, updateWorkoutSetExecution, type WorkoutsResult } from '../data/workouts'
import { workoutCompletionError, workoutCompletionMessage } from '../lib/workoutHistory'
import {
  executionNumberInput, getWorkoutProgress, resolvePlannedLoads,
} from '../lib/workoutExecution'
import {
  appExecutionInputs, confirmAppSetExecution, hasPendingAppExecutionInputs, parseSetExecutionField,
  partialAppSetExecution, plannedExecutionValue, requiresSetExecutionCorrection, setExecutionFields,
  type SetExecutionInputs,
} from '../lib/workoutSetExecution'
import { findWorkoutSet, sameExecutionTarget } from '../lib/workoutComparison'
import { handleNumericArrow } from '../lib/numericInput'
import type { AppWorkout as Workout, AppWorkoutSet as WorkoutSet, AppSetExecution } from '../types/workout'
import WorkoutConfirmation from './WorkoutConfirmation'
import WorkoutSetValue from './WorkoutSetValue'

type SavedResult = Extract<WorkoutsResult, { ok: true }>

type PerformanceDraft = {
  blockId: string
  setId: string
  base: Workout
  inputs: SetExecutionInputs
  attempt: AppSetExecution | null
  error: string | null
  conflict: boolean
}

function focusExecutionControl(control: HTMLElement | null) {
  control?.focus({ preventScroll: true })
  control?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
}

function nextUnstartedSetId(workout: Workout, afterId?: string): string | null {
  const sets = workout.exercises.flatMap((block) => block.sets)
  // Les résultats partiels ou anciens à corriger restent prioritaires et ouverts.
  if (sets.some((set) => set.execution && (!set.execution.completed || requiresSetExecutionCorrection(set)))) return null
  const start = afterId === undefined ? 0 : sets.findIndex((set) => set.id === afterId) + 1
  return sets.slice(start).find((set) => set.execution === undefined)?.id ?? null
}

function ExecutionSet({ workout, blockId, set: latestSet, trackingRecords, number, selected, onSelect, onSaved, draft, onDraft, onReload }: {
  workout: Workout
  blockId: string
  set: WorkoutSet
  trackingRecords: readonly PersonalRecord[] | null
  number: number
  selected: boolean
  onSelect: (id: string | null) => void
  onSaved: (result: SavedResult, newlyConfirmed: boolean) => void
  draft?: PerformanceDraft
  onDraft: (draft: PerformanceDraft | null) => void
  onReload: (result: SavedResult) => void
}) {
  const base = draft?.base ?? workout
  const set = draft ? findWorkoutSet(resolvePlannedLoads(base, trackingRecords), blockId, latestSet.id)! : latestSet
  // Une écriture partielle peut déjà être enregistrée pendant que le champ conserve sa graphie.
  const [display, setDisplay] = useState<{ base: Workout; inputs: SetExecutionInputs } | null>(null)
  const inputs = draft?.inputs ?? (display && sameExecutionTarget(display.base, workout, blockId, set.id)
    ? display.inputs : appExecutionInputs(latestSet))
  const error = draft?.error
  const conflict = draft?.conflict ?? false
  const [showRequired, setShowRequired] = useState(false)
  const [editing, setEditing] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  const saved = set.execution
  const recorded = latestSet.execution
  const loaded = set.schemaVersion !== 2 || set.kind === 'load-reps'
  const fields = setExecutionFields(set)
  const plannedLoad = plannedSetLoad(set)
  const invalid = (field: keyof SetExecutionInputs) => Boolean(inputs[field]?.trim()) && parseSetExecutionField(field, inputs[field] ?? '') === null
  const pending = Boolean(draft)
  const needsCorrection = requiresSetExecutionCorrection(set)
  const recordedNeedsCorrection = requiresSetExecutionCorrection(latestSet)
  const confirmation = confirmAppSetExecution(set, inputs)
  const untouched = saved === undefined && fields.every((field) => inputs[field] === null)
  const needsAttention = pending || Boolean(error) || needsCorrection || fields.some(invalid) ||
    (showRequired && Object.keys(confirmation.errors).length > 0)
  const canCompact = !needsAttention && (Boolean(saved?.completed) || untouched)
  const compact = canCompact && (saved?.completed ? !editing : !selected)
  const compactUnstarted = compact && !saved?.completed
  const canConfirmPlanned = untouched && !needsAttention && confirmation.execution !== null
  // Sélection et ajustement sont deux présentations distinctes du même brouillon.
  const plannedReady = !compact && canConfirmPlanned && !editing
  const id = `execution-${set.id}`

  function keep(next: SetExecutionInputs, attempt: AppSetExecution | null, message: string | null, blocked = conflict) {
    onDraft({ base, blockId, setId: set.id, inputs: next, attempt, error: message, conflict: blocked })
  }

  function persist(execution: AppSetExecution, fillInputs = false, next = inputs) {
    if (conflict) return
    const result = updateWorkoutSetExecution(base, blockId, set.id, execution, undefined, trackingRecords)
    if (!result.ok) {
      if ('workouts' in result) {
        keep(next, execution, null, true)
        onReload({ ok: true, workouts: result.workouts })
      } else {
        keep(next, execution, result.verificationFailed ? result.error : `Non enregistré. ${result.error}`)
      }
      return
    }
    const updated = result.workouts.find(item => item.id === workout.id)!
    const updatedSet = findWorkoutSet(updated, blockId, set.id)!
    const storedInputs = appExecutionInputs(updatedSet)
    const values = fillInputs ? storedInputs : next
    setDisplay(fields.some(field => values[field] !== storedInputs[field]) ? { base: updated, inputs: values } : null)
    onDraft(hasPendingAppExecutionInputs(updatedSet, values)
      ? { base: updated, blockId, setId: set.id, inputs: values, attempt: null, error: null, conflict: false } : null)
    if (fillInputs) {
      setShowRequired(false)
      if (execution.completed) {
        setEditing(false)
        requestAnimationFrame(() => focusExecutionControl(editButton.current))
      }
    }
    if (saved?.completed && !execution.completed) {
      requestAnimationFrame(() => focusExecutionControl(heading.current))
    }
    onSaved(result, execution.completed && !saved?.completed)
  }

  function change(field: keyof SetExecutionInputs, value: string) {
    const next = { ...inputs, [field]: value }
    if (conflict) { keep(next, null, null); return }
    if (saved?.completed || (value.trim() && parseSetExecutionField(field, value) === null)) {
      if (hasPendingAppExecutionInputs(set, next)) keep(next, null, null)
      else { onDraft(null); setDisplay({ base, inputs: next }) }
      return
    }
    persist(partialAppSetExecution(set, next), false, next)
  }

  function restore() {
    const result = loadWorkouts()
    if (!result.ok) { keep(inputs, draft?.attempt ?? null, result.error); return }
    // La lecture fiable détermine aussi si la carte peut encore être éditée ou affichée.
    onReload(result)
    setDisplay(null)
    onDraft(null)
    setShowRequired(false)
  }

  const openButton = <button ref={editButton} className={`record-button workout-execution-toggle${saved?.completed ? ' record-button-edit' : ''}`} type="button" hidden={!compact && !plannedReady}
    aria-label={`${saved?.completed ? 'Modifier' : 'Ajuster'} la série ${number}`} aria-expanded={!compact && !plannedReady} aria-controls={`${id}-editor`}
    aria-describedby={compact || plannedReady ? saved?.completed ? `${id}-result ${id}-planned-summary` : `${id}-planned-result` : undefined}
    onClick={() => {
      setEditing(true)
      if (!saved?.completed) onSelect(set.id)
      requestAnimationFrame(() => focusExecutionControl(form.current?.querySelector<HTMLInputElement>('input') ?? null))
    }}>{saved?.completed ? 'Modifier' : 'Ajuster'}</button>

  const confirmPlannedButton = canConfirmPlanned && <button className="record-button workout-execution-confirm-planned" type="button"
    aria-label={`Confirmer tel que prévu : série ${number}`}
    aria-describedby={`${id}-planned-result workout-execution-hint`} onClick={() => {
      if (canConfirmPlanned && confirmation.execution) persist(confirmation.execution, true)
    }}>Confirmer tel que prévu</button>

  return (
    <form ref={form} id={`${id}-form`} aria-labelledby={`${id}-title`} className={`workout-execution-set${compact ? ' workout-execution-set-compact' : ''}${compactUnstarted ? ' workout-execution-set-unstarted' : ''}${plannedReady ? ' workout-execution-set-ready' : ''}`} noValidate onSubmit={(event) => {
      event.preventDefault()
      if (compact || conflict) return
      setShowRequired(true)
      if (confirmation.execution) persist(confirmation.execution, true)
      else requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus())
    }}>
      <div className="workout-block-heading">
        <div className="workout-execution-identity">
          <h3 id={`${id}-title`} ref={heading} tabIndex={-1}>Série {number}</h3>
          <span className={`workout-status${recordedNeedsCorrection ? ' record-error' : recorded?.completed ? ' workout-execution-completed' : ''}`}>
            {recordedNeedsCorrection ? 'À corriger' : recorded?.completed ? '✓ Réalisée' : recorded ? 'Saisie en cours' : 'À réaliser'}
          </span>
        </div>
        {!compactUnstarted && !plannedReady && openButton}
      </div>
      {(compactUnstarted || plannedReady) && <div className="workout-execution-compact-summary" role="group" aria-label="Programmation de la série">
        {plannedReady && <p className="workout-label">Prévu</p>}
        <p id={`${id}-planned-result`} className="workout-execution-result">
          <WorkoutSetValue set={set} />{' '}
          {loaded && <span className="workout-execution-intensity">{setPrescription(set)}</span>}
        </p>
        {!confirmation.execution && <p className="record-hint">
          {plannedLoad === null ? 'Charge prévue non renseignée.' : 'Charge prévue à vérifier.'} Ajustez la charge réalisée.
        </p>}
        <div className="workout-execution-planned-actions">
          {plannedReady && confirmPlannedButton}
          {openButton}
          {!plannedReady && confirmPlannedButton}
        </div>
      </div>}
      {compact && saved?.completed && <div className="workout-execution-compact-summary">
        <p id={`${id}-result`} className="workout-execution-result">
          <WorkoutSetValue set={set} execution={saved} />
        </p>
        <p id={`${id}-planned-summary`} className="workout-execution-compact-planned">
          Prévu : <WorkoutSetValue set={set} missingLoad="charge non renseignée" />{loaded && ` · ${setPrescription(set)}`}
        </p>
      </div>}
      {/* Le formulaire reste monté : replier ne réinitialise ni saisie ni référence de conflit. */}
      <div id={`${id}-editor`} className="workout-execution-editor" hidden={compact || plannedReady}>
        <div className="workout-execution-planned">
          <p className="workout-label">Prévu</p>
          <p><WorkoutSetValue set={set} />{loaded && <><span aria-hidden="true"> · </span>{setPrescription(set)}</>}</p>
        </div>
        <fieldset className="workout-execution-fields">
          <legend>Réalisé</legend>
          <div className="workout-set-fields">
            {fields.map((field) => {
              const fieldId = `${id}-${field}`
              const fieldError = invalid(field) || showRequired ? confirmation.errors[field] : undefined
              return (
                <div className="workout-field" key={field}>
                  <label htmlFor={fieldId}>{field === 'reps' ? 'Répétitions effectuées' : field === 'durationSeconds' ? 'Durée effectuée (secondes)' : 'Charge réellement soulevée (kg)'}</label>
                  <input id={fieldId} type="text" inputMode={field === 'loadKg' ? 'decimal' : 'numeric'}
                    autoComplete="off" spellCheck={false} value={inputs[field] ?? ''}
                    placeholder={inputs[field] === null ? executionNumberInput(plannedExecutionValue(set, field)) : undefined}
                    aria-invalid={Boolean(fieldError)} aria-describedby={`${id}-hint${fieldError ? ` ${fieldId}-error` : ''}`}
                    onChange={(event) => change(field, event.target.value)}
                    onKeyDown={(event) => handleNumericArrow(event.nativeEvent,
                      inputs[field] ?? executionNumberInput(plannedExecutionValue(set, field)),
                      field === 'loadKg' ? 'execution-load' : 'execution-reps', (value) => change(field, value))} />
                  {fieldError && <p id={`${fieldId}-error`} className="record-error">{fieldError}</p>}
                </div>
              )
            })}
          </div>
        </fieldset>
        {needsCorrection && <p className="record-error">Ancien résultat à corriger : répétitions et charge doivent être strictement positives et dans les limites numériques sûres. Les valeurs enregistrées sont conservées.</p>}
        <p id={`${id}-hint`} className="record-hint">Les champs laissés intacts reprennent le prévu à la confirmation. {loaded && plannedLoad === null && 'Charge absente : renseignez les kg.'}</p>
        {(recorded?.completed || conflict) && <p className="record-hint">Enregistré : {recorded
          ? <WorkoutSetValue set={latestSet} execution={recorded} /> : 'aucun résultat'}.</p>}
        {conflict && <div className="workout-notes-error">
          <p className="record-error" role="alert">Les résultats ou la programmation de cette série ont changé ailleurs. Votre saisie locale est conservée. Son enregistrement est bloqué.</p>
        </div>}
        <div className="workout-form-actions">
          {(!saved?.completed || pending || needsCorrection) && <button className="record-button record-button-primary" type="submit" disabled={conflict}>
            {saved?.completed ? 'Enregistrer la correction' : 'Série réalisée'}
          </button>}
          {saved?.completed && <button className="record-button" type="button" disabled={pending}
            onClick={() => persist({ ...saved, completed: false })}>Annuler l’état réalisé</button>}
          {pending && (saved?.completed || conflict || error) && <>
            <p id={`${id}-discard`} className="record-hint">Rétablir les valeurs enregistrées abandonnera votre saisie locale.</p>
            <button className="record-button" type="button" aria-describedby={`${id}-discard`} onClick={restore}>Rétablir les valeurs enregistrées</button>
          </>}
          <button className="record-button workout-execution-close" type="button" disabled={!canCompact}
            aria-controls={`${id}-editor`} aria-expanded="true" aria-describedby={!canCompact ? `${id}-close-hint` : undefined}
            onClick={() => {
              if (!canCompact) return
              if (saved?.completed) setEditing(false)
              else { setEditing(false); onSelect(null) }
              requestAnimationFrame(() => focusExecutionControl(editButton.current))
            }}>Fermer l’édition</button>
        </div>
        {!canCompact && <p id={`${id}-close-hint`} className="record-hint">
          {needsCorrection ? 'Corrigez l’ancien résultat avant de refermer.' : saved?.completed
            ? 'Enregistrez la correction ou rétablissez les valeurs enregistrées avant de refermer.'
            : 'Les saisies partielles ou à corriger restent ouvertes jusqu’à leur confirmation.'}
        </p>}
        {error ? (
          <div className="workout-notes-error">
            <p className="record-error" role="alert">{error}</p>
            {!conflict && draft?.attempt && <button className="record-button" type="button" onClick={() => draft.attempt && persist(draft.attempt, draft.attempt.completed)}>Réessayer</button>}
          </div>
        ) : (
          <p className="record-hint">{pending ? 'Non enregistré · saisie à corriger ou à confirmer.' : saved ? 'Enregistré localement.' : 'Aucun résultat enregistré.'}</p>
        )}
      </div>
    </form>
  )
}

export default function WorkoutExecution({ initialWorkout, latest, records, active, editable, headerAction, onSaved, onCompleted, onPendingChange, onBack, onNotes }: {
  initialWorkout: Workout
  records: readonly PersonalRecord[] | null
  latest: Workout | null | undefined
  active: boolean
  editable: boolean
  headerAction: ReactNode
  onSaved: (result: SavedResult) => void
  onCompleted: (result: SavedResult) => void
  onPendingChange: (pending: boolean) => void
  onBack: () => void
  onNotes: () => void
}) {
  const [lastReliable, setLastReliable] = useState(initialWorkout)
  if (latest && latest !== lastReliable) setLastReliable(latest)
  const workout = latest ?? lastReliable
  const [trackingRecords] = useState(records)
  const plan = resolvePlannedLoads(workout, trackingRecords)
  const [drafts, setDrafts] = useState<PerformanceDraft[]>([])
  // Mémoriser le premier conflit observé, même si la valeur distante revient ensuite à sa valeur initiale.
  if (latest !== undefined && drafts.some(d => !d.conflict && !sameExecutionTarget(d.base, latest, d.blockId, d.setId))) {
    setDrafts(drafts.map(d => d.conflict || sameExecutionTarget(d.base, latest, d.blockId, d.setId) ? d : { ...d, conflict: true }))
  }
  function changeDraft(blockId: string, setId: string, next: PerformanceDraft | null) {
    setDrafts(current => {
      const remaining = current.filter(d => d.blockId !== blockId || d.setId !== setId)
      return next ? [...remaining, next] : remaining.length === current.length ? current : remaining
    })
  }
  const [selectedSetId, setSelectedSetId] = useState(() => nextUnstartedSetId(initialWorkout))
  const [completing, setCompleting] = useState<Workout | null>(null)
  const [completionError, setCompletionError] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const progress = getWorkoutProgress(workout)
  const [year, month, day] = workout.date.split('-')
  const pending = drafts.length > 0
  useEffect(() => { onPendingChange(pending) }, [onPendingChange, pending])
  useEffect(() => { if (active) heading.current?.focus({ preventScroll: true }) }, [active])

  const kicker = <p className="forge-kicker">Entraînement / En cours</p>
  return (
    <>
      <div className="page-heading forge-heading workout-tracking-heading">
        {headerAction ? <div className="workout-tracking-heading-row">{kicker}{headerAction}</div> : kicker}
        <div className="workout-tracking-title-row">
          <h1 id={active ? 'workout-page-title' : undefined} ref={heading} tabIndex={-1}>Suivi de séance</h1>
          {editable && <button className="record-button" type="button" onClick={onBack}><span aria-hidden="true">←</span> Retour à la séance</button>}
        </div>
        <p className="workout-heading-context">{workout.title} · <time dateTime={workout.date}>{day}/{month}/{year}</time> · {workout.status === 'planned' ? 'Planifiée' : 'Terminée'}</p>
        <p className="record-hint">Confirmez uniquement les séries réellement effectuées.</p>
      </div>
      <div className="workout-tracking-navigation">
        <button className="record-button record-button-notes" type="button" disabled={!editable} onClick={onNotes}>Notes de séance</button>
      </div>
      {drafts.filter(d => !findWorkoutSet(workout, d.blockId, d.setId)).map(d => {
        const original = findWorkoutSet(d.base, d.blockId, d.setId)!
        const block = d.base.exercises.find(item => item.id === d.blockId)!
        return <section className="workout-details" key={d.setId} aria-label="Saisie locale conservée">
          <h2>{exercises.find(item => item.id === block.exerciseId)?.name} · Série {block.sets.indexOf(original) + 1}</h2>
          <p role="alert">Cette série a été retirée. Votre saisie locale est conservée mais ne peut plus être enregistrée.</p>
          {setExecutionFields(original).map(field => <p key={field}>{field === 'loadKg' ? 'Charge (kg)' : field === 'reps' ? 'Répétitions' : 'Durée (s)'} : {(d.inputs[field] ?? executionNumberInput(plannedExecutionValue(original, field))) || 'vide'}</p>)}
          <button className="record-button" type="button" onClick={() => {
            const result = loadWorkouts()
            if (!result.ok) { changeDraft(d.blockId, d.setId, { ...d, error: result.error }); return }
            onSaved(result)
            changeDraft(d.blockId, d.setId, null)
          }}>Abandonner cette saisie locale</button>
          {d.error && <p role="alert" className="record-error">{d.error}</p>}
        </section>
      })}
      <fieldset className="workout-editor workout-execution-content" disabled={!editable}>
        <section className="workout-details" aria-label="Progression de la séance">
          <p className="workout-execution-progress"><strong>{progress.completed} / {progress.total}</strong> séries réalisées</p>
          <progress max={progress.total} value={progress.completed} aria-label={`${progress.completed} séries réalisées sur ${progress.total}`} />
          <p id="workout-execution-hint" className="record-hint">Saisie valide sauvegardée automatiquement dans ce navigateur. Confirmez uniquement les séries réellement effectuées.</p>
        </section>
        {plan.exercises.map((block, index) => (
          <section className="workout-exercise" key={block.id} aria-labelledby={`tracking-${block.id}`}>
            <h2 id={`tracking-${block.id}`}>{index + 1}. {exercises.find((item) => item.id === block.exerciseId)?.name}</h2>
            {block.sets.map((set, number) => <ExecutionSet key={set.id} workout={workout} blockId={block.id} set={set} trackingRecords={trackingRecords}
              number={number + 1} selected={selectedSetId === set.id} onSelect={setSelectedSetId}
              draft={drafts.find(d => d.blockId === block.id && d.setId === set.id)}
              onDraft={next => changeDraft(block.id, set.id, next)} onReload={onSaved} onSaved={(result, newlyConfirmed) => {
                const updated = result.workouts.find((item) => item.id === workout.id)!
                if (newlyConfirmed) setSelectedSetId((current) => current === null || current === set.id
                  ? nextUnstartedSetId(updated, set.id) : current)
                onSaved(result)
              }} />)}
          </section>
        ))}
        <section className="workout-details" aria-label="Clôture de la séance">
          <p>Terminez la séance pour la retrouver dans l’Historique avec ses performances et ses notes.</p>
          <button className="record-button record-button-primary" type="button" aria-haspopup="dialog" onClick={() => {
            const error = pending
              ? 'Des performances ne sont pas enregistrées. Corrigez ou confirmez les saisies en cours avant de terminer la séance.'
              : workoutCompletionError(workout)
            setCompletionError(error)
            if (!error) setCompleting(workout)
          }}>Terminer la séance</button>
          {completionError && !completing && <p className="record-error" role="alert">{completionError}</p>}
        </section>
      </fieldset>
      {completing && editable && <WorkoutConfirmation title="Terminer cette séance ?" confirmLabel="Terminer la séance" destructive={false}
        error={completionError} onCancel={() => { setCompleting(null); setCompletionError(null) }} onConfirm={() => {
          if (pending) {
            setCompletionError('Des performances ne sont pas enregistrées. Annulez pour les corriger avant de terminer.')
            return
          }
          const result = completeWorkout(completing)
          if (!result.ok) { setCompletionError(result.error); return }
          setCompleting(null)
          onCompleted(result)
        }}>
        <p>{workoutCompletionMessage(completing)}</p>
        {completing.exercises.some((block) => block.sets.some((set) => set.execution && !set.execution.completed)) &&
          <p className="record-hint">Les saisies non confirmées sont conservées sans compter comme séries effectuées.</p>}
      </WorkoutConfirmation>}
    </>
  )
}
