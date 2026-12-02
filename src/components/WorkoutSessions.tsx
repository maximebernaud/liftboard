import { useEffect,useRef,useState,type ReactNode,type SubmitEvent } from 'react'
import { loadPersonalRecords, type RecordsLoadResult } from '../data/personalRecords'
import { createWorkout,deleteWorkout,loadWorkouts,sortWorkouts,updateWorkout,type WorkoutsResult } from '../data/workouts'
import { createWorkoutDraft } from '../lib/workoutDraft'
import { duplicateAppWorkoutDraft,validateAppWorkoutDraft,workoutDraftNeedsRecords,workoutToAppDraft } from '../lib/workoutEditorDraft'
import { hasWorkoutExecution } from '../lib/workoutExecution'
import { formatWorkoutDate } from '../lib/workoutHistory'
import type { AppWorkout as Workout,AppWorkoutDraft as WorkoutDraft } from '../types/workout'
import SectionIcon from './SectionIcon'
import WorkoutConfirmation from './WorkoutConfirmation'
import WorkoutDetail from './WorkoutDetail'
import WorkoutEditor from './WorkoutEditor'
import WorkoutExecution from './WorkoutExecution'
import WorkoutQuickNotes from './WorkoutQuickNotes'
import './WorkoutEditor.css'
import './WorkoutSessions.css'

export type WorkoutSessionsScreen={
  selected: Workout|null
  view: 'list'|'editor'|'detail'|'notes'|'tracking'
}

export type WorkoutSessionsPending={
  restoreBlocked: boolean
  replacement: { title: string; onReplaced: () => void }|null
}

type WorkoutSessionsProps={
  storedRecords: RecordsLoadResult
  onOpenRecords: () => void
  screen: WorkoutSessionsScreen
  onScreenChange: (update: (current: WorkoutSessionsScreen) => WorkoutSessionsScreen) => void
  onTrackingChange: (id: string|null) => void
  stored: WorkoutsResult
  onStoredChange: (result: WorkoutsResult) => void
  onCompleted: (result: Extract<WorkoutsResult,{ ok: true }>,id: string) => void
  onPendingChange: (pending: WorkoutSessionsPending) => void
  backupPanel: ReactNode
}

function WorkoutSessions({ storedRecords,onOpenRecords,screen,onScreenChange,onTrackingChange,stored,onStoredChange: setStored,onCompleted,onPendingChange,backupPanel }: WorkoutSessionsProps) {
  const [draft,setDraft]=useState<WorkoutDraft|null>(null)
  const [original,setOriginal]=useState<Workout|null>(null)
  const [duplicateSource,setDuplicateSource]=useState<string|null>(null)
  const { selected,view }=screen
  const setSelected=(selected: Workout|null) => onScreenChange((current) => ({ ...current,selected }))
  const setView=(view: WorkoutSessionsScreen['view']) => onScreenChange((current) => ({ ...current,view }))
  const [notesReturn,setNotesReturn]=useState<'list'|'tracking'>('list')
  const [hasEdits,setHasEdits]=useState(false)
  const [pendingNotes,setPendingNotes]=useState(false)
  const [pendingExecution,setPendingExecution]=useState(false)
  const [discardExecution,setDiscardExecution]=useState<(() => void)|null>(null)
  const [showErrors,setShowErrors]=useState(false)
  const [error,setError]=useState<string|null>(null)
  const [deleteTarget,setDeleteTarget]=useState<Workout|null>(null)
  const [deleteError,setDeleteError]=useState<string|null>(null)
  const [discard,setDiscard]=useState<(() => void)|null>(null)
  const heading=useRef<HTMLHeadingElement>(null)
  const editorForm=useRef<HTMLFormElement>(null)
  const focusOnViewChange=useRef(false)
  const latest=stored.ok? stored.workouts.find(item => item.id===selected?.id)??null:undefined
  const editable=latest?.status==='planned'
  const unavailable=selected&&!editable&&(view==='tracking'||view==='detail')
  const trackingVisible=view==='tracking'&&(editable||pendingExecution||!stored.ok)
  const trackingId=editable&&(view==='tracking'||(view==='notes'&&notesReturn==='tracking'))? selected?.id??null:null

  useEffect(() => { onTrackingChange(trackingId) },[onTrackingChange,trackingId])
  useEffect(() => {
    onPendingChange({
      restoreBlocked: Boolean(draft)||pendingNotes||pendingExecution,
      // Le brouillon d'édition reste monté ; seuls suivi et notes seront remplacés.
      replacement: pendingNotes||pendingExecution? {
        title: selected?.title??'la séance en cours',
        onReplaced: () => { setPendingNotes(false); setPendingExecution(false) },
      }:null,
    })
  },[draft,pendingNotes,pendingExecution,selected?.title,onPendingChange])

  useEffect(() => {
    if(focusOnViewChange.current) {
      heading.current?.focus({ preventScroll: true })
      focusOnViewChange.current=false
    }
  },[view])

  useEffect(() => {
    if(!hasEdits&&!pendingNotes&&!pendingExecution) return
    function preventDraftLoss(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue=''
    }
    window.addEventListener('beforeunload',preventDraftLoss)
    return () => window.removeEventListener('beforeunload',preventDraftLoss)
  },[hasEdits,pendingNotes,pendingExecution])

  function changeView(next: typeof view) {
    setError(null)
    focusOnViewChange.current=true
    setView(next)
  }

  function guardDraft(action: () => void) {
    if(hasEdits) setDiscard(() => action)
    else action()
  }

  function startWorkout() {
    guardDraft(() => {
      setDraft(createWorkoutDraft())
      setOriginal(null)
      setDuplicateSource(null)
      setHasEdits(false)
      setShowErrors(false)
      changeView('editor')
    })
  }

  function openWorkout(id: string,nextView: 'detail'|'notes'|'tracking'='detail') {
    const current=loadWorkouts()
    if(!current.ok) { setError(current.error); return }
    setStored(current)
    const workout=current.workouts.find((item) => item.id===id)
    if(!workout) { setError('Cette séance n’existe plus. La liste a été actualisée.'); return }
    if(workout.status!=='planned') { setError('Cette séance est terminée. Consultez-la dans l’Historique.'); return }
    setSelected(workout)
    if(nextView==='notes') setNotesReturn('list')
    changeView(nextView)
  }

  function leaveTracking(nextView: 'detail'|'list') {
    const leave=() => { setPendingExecution(false); changeView(nextView) }
    if(pendingExecution) setDiscardExecution(() => leave)
    else leave()
  }

  const returnToSessions=() => leaveTracking('list')

  function duplicateWorkout(id: string) {
    guardDraft(() => {
      const current=loadWorkouts()
      if(!current.ok) { setError(current.error); return }
      const source=current.workouts.find((item) => item.id===id)
      if(!source) { setError('Cette séance n’existe plus.'); return }
      setStored(current)
      setDraft(duplicateAppWorkoutDraft(source,loadPersonalRecords().records??[]))
      setOriginal(null)
      setSelected(null)
      setDuplicateSource(source.title)
      setHasEdits(true)
      setShowErrors(false)
      changeView('editor')
      window.scrollTo({ top: 0,behavior: 'instant' })
    })
  }

  function editWorkout() {
    if(!selected) return
    guardDraft(() => {
      const current=loadWorkouts()
      if(!current.ok) { setError(current.error); return }
      const workout=current.workouts.find((item) => item.id===selected.id)
      if(!workout) { setError('Cette séance n’existe plus.'); return }
      if(hasWorkoutExecution(workout)) {
        setError('Le suivi a commencé : la programmation est protégée pour conserver les résultats. Les notes restent modifiables ; dupliquez la séance pour préparer une autre programmation.')
        return
      }
      setStored(current)
      setSelected(workout)
      setOriginal(workout)
      setDuplicateSource(null)
      setDraft(workoutToAppDraft(workout))
      setHasEdits(false)
      setShowErrors(false)
      changeView('editor')
    })
  }

  function cancelEditing() {
    guardDraft(() => {
      if(original) setSelected(stored.ok? stored.workouts.find((item) => item.id===original.id)??original:original)
      setDraft(null)
      setOriginal(null)
      setDuplicateSource(null)
      setHasEdits(false)
      changeView(original? 'detail':'list')
    })
  }

  function saveWorkout(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if(!draft) return
    setShowErrors(true)
    const records=workoutDraftNeedsRecords(draft)? loadPersonalRecords().records:[]
    if(records===null) {
      setError('Impossible de lire vos records. La séance n’a pas été enregistrée. Vos modifications sont conservées dans l’éditeur. Réessayez.')
      return
    }
    const validation=validateAppWorkoutDraft(draft,records)
    if(!validation.valid) {
      setError('Corrigez les champs indiqués avant d’enregistrer la séance.')
      requestAnimationFrame(() => editorForm.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    const result=original? updateWorkout(validation.workout,original):createWorkout(validation.workout)
    if(!result.ok) { setError(result.error); return }
    setStored(result)
    setDraft(null)
    setOriginal(null)
    setDuplicateSource(null)
    setHasEdits(false)
    changeView('list')
  }

  function closeDeleteToList(message: string|null = null) {
    setDeleteTarget(null)
    setSelected(null)
    changeView('list')
    setError(message)
  }

  function cancelDelete() {
    if(!editable) { closeDeleteToList(); return }
    setDeleteTarget(null)
    // Le bouton d'origine peut avoir été démonté pendant une panne de lecture.
    requestAnimationFrame(() => {
      if(document.activeElement===document.body) heading.current?.focus({ preventScroll: true })
    })
  }

  function confirmDelete() {
    if(!deleteTarget) return
    const result=deleteWorkout(deleteTarget)
    if(!result.ok) {
      if('workouts' in result) {
        setStored({ ok: true,workouts: result.workouts })
        closeDeleteToList(result.error)
      } else {
        const current=result.reason==='read'? result:loadWorkouts()
        setStored(current)
        if(current.ok) {
          const latest=current.workouts.find(item => item.id===deleteTarget.id)
          if(latest?.status!=='planned') { closeDeleteToList(result.error); return }
          setSelected(latest)
        }
        setDeleteError(result.error)
      }
      return
    }
    setStored(result)
    if(original?.id===deleteTarget.id) { setDraft(null); setOriginal(null); setHasEdits(false) }
    closeDeleteToList()
  }

  const unavailableReturn=unavailable&&(
    <button className="record-button" type="button" onClick={returnToSessions}>Retour aux séances</button>
  )

  return (
    <div className="workout-sessions workout-sessions-forge">
      {unavailable&&(
        <>
          <h1 id="workout-page-title" className={view==='tracking'? 'workout-tracking-unavailable-title':undefined}>Séance indisponible pour le suivi</h1>
          <p className="record-error" role="alert">{!stored.ok? stored.error:latest? 'Cette séance a été terminée ailleurs. Consultez-la dans l’Historique.':'Cette séance a été supprimée ailleurs.'} {pendingExecution&&'Votre saisie reste en mémoire. Pour l’abandonner, revenez aux séances.'}</p>
          {!stored.ok&&<button className="record-button" type="button" onClick={() => setStored(loadWorkouts())}>Réessayer la lecture</button>}
          {!trackingVisible&&unavailableReturn}
        </>
      )}
      {selected&&(view==='tracking'||(view==='notes'&&notesReturn==='tracking'))&&(
        <div hidden={!trackingVisible}>
          <WorkoutExecution key={selected.id} initialWorkout={selected} latest={latest} active={view==='tracking'&&editable} editable={editable} onPendingChange={setPendingExecution}
            headerAction={trackingVisible&&unavailableReturn} records={storedRecords.records}
            onSaved={(result) => {
              setStored(result)
              setSelected(result.workouts.find((item) => item.id===selected.id)??selected)
            }} onCompleted={(result) => {
              setPendingExecution(false)
              setSelected(null)
              changeView('list')
              onCompleted(result,selected.id)
            }} onBack={() => leaveTracking('detail')}
            onNotes={() => { setNotesReturn('tracking'); changeView('notes') }} />
        </div>
      )}
      {selected&&trackingVisible&&<button className="record-button workout-tracking-return" type="button" onClick={returnToSessions}>Retour aux séances</button>}
      {!unavailable&&view!=='tracking'&&(view==='editor'&&draft? (
        <>
          <div className="page-heading forge-heading workout-heading">
            <p className="forge-kicker">Programmation / Édition</p>
            <h1 id="workout-page-title" ref={heading} tabIndex={-1}>{original? 'Modifier la séance':'Nouvelle séance'}</h1>
            <p>Préparez vos exercices et les charges prévues.</p>
            <p className="workout-draft-state">{original? (hasEdits? 'Modifications non enregistrées':'Édition de la séance enregistrée'):'Brouillon non enregistré'}</p>
            {duplicateSource&&<p className="record-hint">Copie de « {duplicateSource} ». Charges calculées avec les Records actuels. Seules les notes Avant sont reprises ; Pendant et Après sont vides.</p>}
            <p className="record-hint">Saisies conservées pendant la navigation entre onglets. Enregistrez avant de recharger ou de quitter la page.</p>
          </div>
          <button className="record-button workout-back" type="button" onClick={() => changeView('list')}>
            <span aria-hidden="true">←</span> Retour aux séances
          </button>
          <form ref={editorForm} className="workout-editor" onSubmit={saveWorkout} noValidate>
            <WorkoutEditor key={draft.id} draft={draft} storedRecords={storedRecords} onOpenRecords={onOpenRecords} showErrors={showErrors}
              onChange={(update) => {
                setDraft((current) => current? update(current):current)
                setHasEdits(true)
              }} />
            {error&&<p className="record-error" role="alert">{error}</p>}
            <div className="workout-form-actions">
              <button className="record-button record-button-primary" type="submit">{original? 'Enregistrer les modifications':'Enregistrer la séance'}</button>
              <button className="record-button" type="button" onClick={cancelEditing}>Annuler</button>
            </div>
          </form>
        </>
      ):view==='notes'&&selected? (
        <WorkoutQuickNotes key={selected.id} workout={selected} onPendingChange={setPendingNotes} forge
          returnLabel={notesReturn==='tracking'? 'Retour au suivi':'Retour aux séances'}
          onClose={() => changeView(notesReturn)} onSaved={(result) => {
            setStored(result)
            setSelected(result.workouts.find((item) => item.id===selected.id)??selected)
          }} />
      ):view==='detail'&&selected? (
        <>
          <div className="page-heading forge-heading workout-detail-heading">
            <p className="forge-kicker">Programmation / Détail</p>
            <h1 id="workout-page-title" ref={heading} tabIndex={-1}>{selected.title}</h1>
            <p><time dateTime={selected.date}>{formatWorkoutDate(selected.date)}</time> · {selected.status==='planned'? 'Planifiée':'Terminée'}</p>
          </div>
          {error&&<p className="record-error" role="alert">{error}</p>}
          <WorkoutDetail workout={latest??selected} records={storedRecords.records} forge onBack={() => changeView('list')} onTrack={() => openWorkout(selected.id,'tracking')} onEdit={editWorkout} onNotes={() => openWorkout(selected.id,'notes')} onDelete={() => {
            setDeleteError(null)
            setDeleteTarget(structuredClone(selected))
          }} />
        </>
      ):(
        <>
          <div className="page-heading forge-heading workout-list-heading">
            <p className="forge-kicker">Programmation / Séances</p>
            <h1 id="workout-page-title" ref={heading} tabIndex={-1}>Mes séances</h1>
            <p>Vos séances planifiées, prêtes pour l’entraînement.</p>
            <button className="record-button record-button-primary" type="button" onClick={startWorkout}>+ Nouvelle séance</button>
          </div>
          {draft&&(
            <section className="workout-resume" aria-labelledby="workout-resume-title">
              <h2 className="sessions-section-title">Brouillon en cours</h2>
              <div className="workout-resume-row">
                <div>
                  <h3 id="workout-resume-title">{draft.title.trim()||'Séance sans titre'}</h3>
                  <p className="record-hint">{original? 'Modifications non enregistrées':'Brouillon non enregistré'} · conservé pendant la navigation, en mémoire uniquement.</p>
                </div>
                <button className="record-button" type="button" onClick={() => changeView('editor')}>{original? 'Reprendre la modification':'Reprendre le brouillon'}</button>
              </div>
            </section>
          )}
          {error&&<p className="record-error" role="alert">{error}</p>}
          <section className="workout-planned-section" aria-labelledby="workout-planned-title">
            <h2 id="workout-planned-title" className="sessions-section-title">Séances planifiées</h2>
            {!stored.ok? (
              <div className="records-storage-error">
                <p className="record-error" role="alert">{stored.error}</p>
                <button className="record-button" type="button" onClick={() => setStored(loadWorkouts())}>Réessayer la lecture</button>
              </div>
            ):stored.workouts.filter((item) => item.status==='planned').length===0? (
              <section className="empty-state" aria-labelledby="workouts-empty-title">
                <span className="empty-state-icon"><SectionIcon name="sessions" /></span>
                <h2 id="workouts-empty-title">Aucune séance planifiée</h2>
              </section>
            ):(
              <ul className="workout-session-list">
                {sortWorkouts(stored.workouts.filter((item) => item.status==='planned')).map((workout) => (
                  <li key={workout.id}>
                    <article className="workout-details workout-session-row" aria-labelledby={`card-${workout.id}`}>
                      <div className="workout-session-identity">
                        <h2 id={`card-${workout.id}`}>{workout.title}</h2>
                        <p className="record-hint"><time dateTime={workout.date}>{formatWorkoutDate(workout.date)}</time> · {workout.exercises.length} exercice{workout.exercises.length>1? 's':''}</p>
                      </div>
                      <div className="workout-card-actions workout-session-actions">
                        <button className="record-button record-button-primary" type="button" aria-label={`Ouvrir : ${workout.title}`} onClick={() => openWorkout(workout.id)}>Ouvrir</button>
                        <button className="record-button record-button-notes" type="button" aria-label={`Notes : ${workout.title}`} onClick={() => openWorkout(workout.id,'notes')}>Notes</button>
                        <button className="record-button workout-duplicate" type="button" aria-label={`Dupliquer : ${workout.title}`} onClick={() => duplicateWorkout(workout.id)}>Dupliquer</button>
                      </div>
                    </article>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <p className="records-storage-note workout-list-storage">Séances et notes enregistrées uniquement dans ce navigateur, sur cet appareil.</p>
          {backupPanel}
        </>
      ))}
      {deleteTarget&&(
        <WorkoutConfirmation title="Supprimer cette séance ?" confirmLabel="Supprimer la séance" error={deleteError}
          onCancel={cancelDelete} onConfirm={confirmDelete}>
          <p><strong>{deleteTarget.title}</strong> du {formatWorkoutDate(deleteTarget.date)} et ses notes seront définitivement supprimées.</p>
        </WorkoutConfirmation>
      )}
      {discard&&(
        <WorkoutConfirmation title="Abandonner les modifications ?" confirmLabel="Abandonner les modifications"
          onCancel={() => setDiscard(null)} onConfirm={() => { setDiscard(null); discard() }}>
          <p>Les saisies non enregistrées de <strong>{draft?.title.trim()||'cette séance'}</strong> seront perdues. La version enregistrée sera conservée.</p>
        </WorkoutConfirmation>
      )}
      {discardExecution&&(
        <WorkoutConfirmation title="Quitter sans enregistrer ?" confirmLabel="Abandonner la saisie"
          onCancel={() => setDiscardExecution(null)} onConfirm={() => { setDiscardExecution(null); discardExecution() }}>
          <p>Certaines performances ne sont pas enregistrées. Les saisies invalides, corrections en cours ou écritures en échec seront perdues. Restez dans le suivi pour les corriger ou réessayer. Les résultats déjà enregistrés seront conservés.</p>
        </WorkoutConfirmation>
      )}
    </div>
  )
}

export default WorkoutSessions
