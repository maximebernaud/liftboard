import { useEffect, useState } from 'react'
import { exerciseFamilies, type Exercise } from '../data/exercises'
import { wgerReferences } from '../data/exerciseSources'
import { translatedText } from '../data/exerciseTranslations'
import { fetchWgerDetail, WgerError, type WgerDetail } from '../lib/wger'

type Props = {
  exercise: Exercise
  titleId: string
  onBack: () => void
  onClose: () => void
  onSelect: () => void
}

type RemoteState =
  | { status: 'loading' | 'error' }
  | { status: 'ready', detail: WgerDetail | null }

function Credit({ content }: { content: WgerDetail['images'][number] | NonNullable<WgerDetail['description']> }) {
  return <p className="exercise-info-credit">
    {content.title && <>{content.title} · </>}
    {content.author}{!!content.contributors?.length && <> · Contributions de {content.contributors.join(', ')}</>}
    {' · '}<a href={content.source} target="_blank" rel="noopener noreferrer">Wger</a>
    {' · '}<a href={content.license.url} target="_blank" rel="noopener noreferrer">{content.license.name}</a>
    {content.originalSource && <> · <a href={content.originalSource} target="_blank" rel="noopener noreferrer">Source originale</a></>}
    {'text' in content && ' · Formaté en texte simple'}
  </p>
}

function WgerContent({ exercise }: { exercise: Exercise }) {
  const [state, setState] = useState<RemoteState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [failedImages, setFailedImages] = useState<number[]>([])
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const detail = await fetchWgerDetail(exercise.id, controller.signal)
        if (!controller.signal.aborted) setState({ status: 'ready', detail })
      } catch (error) {
        if (controller.signal.aborted) return
        if (error instanceof WgerError && error.kind === 'aborted') setState({ status: 'ready', detail: null })
        else setState({ status: 'error' })
      }
    }
    void load()
    return () => controller.abort()
  }, [exercise.id, attempt])

  if (state.status === 'loading') return <p role="status">Chargement des informations complémentaires…</p>
  if (state.status === 'error') return <div className="exercise-picker-error">
    <p className="record-error" role="alert">Les informations de Wger sont momentanément indisponibles.</p>
    <button className="record-button" type="button" onClick={() => {
      setState({ status: 'loading' })
      setAttempt(value => value + 1)
    }}>Réessayer</button>
  </div>
  const detail = state.status === 'ready' ? state.detail : null
  const description = detail?.description
  const images = detail?.images.filter(image => !failedImages.includes(image.id)) ?? []
  const translation = translatedText(exercise.id, description ?? null)
  const blocks = translation || !description?.blocks
    ? (translation ?? description?.text ?? '').split('\n').map(line => ({ tag: 'p' as const, lines: [line] }))
    : description.blocks
  const groups = new Map<string, { image: WgerDetail['images'][number], numbers: number[] }>()
  images.forEach((image, index) => {
    const key = JSON.stringify([image.title, image.author, image.contributors, image.source, image.originalSource, image.license])
    const existing = groups.get(key)
    if (existing) existing.numbers.push(index + 1)
    else groups.set(key, { image, numbers: [index + 1] })
  })
  if (!description && !images.length) return <p>Aucune information complémentaire disponible.</p>
  return <>
    {images.map(image => <figure key={image.id}>
      <img src={image.url} alt={image.title ?? `Illustration de ${exercise.name}`} referrerPolicy="no-referrer"
        onError={() => setFailedImages(ids => [...ids, image.id])} />
    </figure>)}
    {description && <section>
      <h3>{!translation && description.language === 'en' ? 'Description en anglais' : 'Description'}</h3>
      <div className="exercise-info-description" lang={translation ? 'fr' : description.language}>
        {blocks.map(({ tag: Tag, lines }, index) => <Tag key={index}>
          {Tag === 'p' ? lines[0] : lines.map((line, i) => <li key={i}>{line}</li>)}
        </Tag>)}
      </div>
    </section>}
    <details className="exercise-info-sources">
      <summary>Sources et crédits</summary>
      {Array.from(groups, ([key, { image, numbers }]) => <div key={key}>
        <strong>{numbers.length > 1 ? 'Illustrations' : 'Illustration'} {numbers.join(' et ')}</strong>
        <Credit content={image} />
      </div>)}
      {description && <div><strong>Description</strong><Credit content={description} />
        {translation && <p>Traduit en français par LiftBoard</p>}
      </div>}
    </details>
  </>
}

export default function ExerciseInfo({ exercise, titleId, onBack, onClose, onSelect }: Props) {
  const ref = wgerReferences[exercise.id]
  const hasContent = ref && (ref.images.length > 0 || ref.translations.length > 0)
  return <>
    <div className="exercise-picker-header">
      <button className="exercise-info-back" type="button" onClick={onBack}>Retour aux mouvements</button>
      <button className="exercise-picker-close" type="button" onClick={onClose} aria-label="Fermer le sélecteur d’exercices">✕</button>
    </div>
    <div className="exercise-picker-scroll exercise-info-body">
      <header>
        <p className="exercise-picker-kicker">{exerciseFamilies.find(f => f.id === exercise.family)?.name}</p>
        <h2 id={titleId}>{exercise.name}</h2>
        {!!exercise.aliases.length && <p className="exercise-info-alias">Autres appellations · {exercise.aliases.join(' · ')}</p>}
      </header>
      {hasContent ? <WgerContent key={exercise.id} exercise={exercise} /> : <p>Aucune information complémentaire disponible.</p>}
    </div>
    <div className="exercise-info-footer">
      <button type="button" className="record-button record-button-primary" onClick={onSelect}>Sélectionner ce mouvement</button>
    </div>
  </>
}
