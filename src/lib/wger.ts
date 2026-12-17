import type { ExerciseId } from '../data/exercises.ts'
import { wgerLicenses, wgerReferences } from '../data/exerciseSources.ts'
import type { ImageRef, TranslationRef, WgerReference } from '../data/exerciseSources.ts'

type WgerErrorKind = 'network' | 'aborted' | 'not-found' | 'rate-limit' | 'server' | 'http' | 'invalid-json' | 'incompatible'
export class WgerError extends Error {
  readonly kind: WgerErrorKind
  readonly status?: number

  constructor(kind: WgerErrorKind, status?: number) {
    super(`Wger: ${kind}`)
    this.name = 'WgerError'
    this.kind = kind
    this.status = status
  }
}

type Credit = {
  source: string
  author: string
  license: (typeof wgerLicenses)[1 | 2]
  contributors?: readonly string[]
  title?: string
  originalSource?: string
}

export type WgerDetail = {
  exerciseId: ExerciseId
  source: string
  description: ({ text: string, language: 'fr' | 'en', blocks?: DescriptionBlock[] } & Credit) | null
  muscles: string[]
  secondaryMuscles: string[]
  equipment: string[]
  images: ({ id: number, url: string } & Credit)[]
}

export type DescriptionBlock = { tag: 'p' | 'ul' | 'ol', lines: string[] }

// Conserver les listes simples seulement si la structure restitue tout le texte validé.
function descriptionBlocks(html: string, text: string): DescriptionBlock[] | undefined {
  if (!/<[ou]l>/i.test(html)) return
  const blocks: DescriptionBlock[] = []
  for (const part of html.split(/(<ul>[\s\S]*?<\/ul>|<ol>[\s\S]*?<\/ol>)/gi)) {
    const list = /^<(ul|ol)>/i.exec(part)
    if (list) {
      const lines = Array.from(part.matchAll(/<li>([\s\S]*?)<\/li>/gi), match => descriptionText(match[1]))
      blocks.push({ tag: list[1].toLowerCase() === 'ul' ? 'ul' : 'ol', lines })
    } else {
      for (const line of descriptionText(part).split('\n').filter(Boolean)) blocks.push({ tag: 'p', lines: [line] })
    }
  }
  return blocks.flatMap(block => block.lines).join('\n') === text ? blocks : undefined
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function objects(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isObject) : []
}

// Formatage du sous-ensemble rédactionnel de Wger, exclusivement pour un nœud texte React.
// Un balisage inconnu écarte la traduction. Aucun parseur DOM ni chargement de ressource.
function descriptionText(value: unknown): string {
  if (typeof value !== 'string') return ''
  const plain = value.replace(/<\/?(?:p|ol|ul|li|br)\s*\/?>/gi, '\n')
    .replace(/<\/?(?:strong|em|b|i)>/gi, '')
  if (/[<>]/.test(plain)) return ''
  return plain.replace(/&nbsp;/gi, ' ').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&').replace(/[^\S\n]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim()
}

function validCredit(item: Record<string, unknown>, ref: TranslationRef | ImageRef): boolean {
  const contributors = 'contributors' in ref ? ref.contributors : []
  const history = item.author_history ?? []
  return item.license === ref.license && item.license_author === ref.author
    && Array.isArray(history) && history.every(name => name === ref.author || contributors.includes(name))
    && (item.license_title ?? '') === ('title' in ref ? ref.title : '')
    && (item.license_derivative_source_url ?? '') === ('originalSource' in ref ? ref.originalSource : '')
    && !(item.license_author_url || item.license_object_url)
}

function getDescription(data: unknown, ref: WgerReference, source: string): WgerDetail['description'] {
  const translations = objects(data)
  for (const language of [12, 2]) {
    const approved = ref.translations.find(item => item.language === language)
    if (!approved) continue
    const item = translations.find(item => item.id === approved.id && item.language === language && item.exercise === ref.id)
    if (!item || !validCredit(item, approved)) continue
    if (typeof item.description !== 'string') continue
    const text = descriptionText(item.description)
    const blocks = text && descriptionBlocks(item.description, text)
    if (text) return {
      text, language: language === 12 ? 'fr' : 'en', source, author: approved.author,
      ...(blocks && { blocks }),
      contributors: approved.contributors, license: wgerLicenses[approved.license],
    }
  }
  return null
}

function names(data: unknown, preferEnglish = false): string[] {
  return objects(data).flatMap(item => {
    const name = preferEnglish && item.name_en ? item.name_en : item.name
    return typeof name === 'string' && name.trim() ? [name.trim()] : []
  })
}

function normalize(data: unknown, localId: ExerciseId, ref: WgerReference, source: string, status: number): WgerDetail {
  if (!isObject(data) || data.id !== ref.id || data.uuid !== ref.uuid ||
      ['translations', 'images', 'equipment', 'muscles', 'muscles_secondary'].some(
        field => data[field] != null && !Array.isArray(data[field]),
      )) throw new WgerError('incompatible', status)

  const remoteImages = objects(data.images)
  const images = ref.images.flatMap(approved => {
    const item = remoteImages.find(item => item.id === approved.id && item.uuid === approved.uuid)
    // Égalité stricte à l’URL HTTPS du média audité, chemin compris.
    if (!item || item.exercise !== ref.id || item.exercise_uuid !== ref.uuid ||
        item.image !== approved.url || !validCredit(item, approved)) return []
    return [{ id: approved.id, url: approved.url, source, author: approved.author,
      license: wgerLicenses[approved.license], title: approved.title, originalSource: approved.originalSource }]
  })
  const includeMetadata = localId !== 'good-morning'
  return {
    exerciseId: localId, source, description: getDescription(data.translations, ref, source), images,
    muscles: includeMetadata ? names(data.muscles, true) : [],
    secondaryMuscles: includeMetadata ? names(data.muscles_secondary, true) : [],
    equipment: includeMetadata ? names(data.equipment) : [],
  }
}

function transportError(error: unknown, signal?: AbortSignal, status?: number): WgerError {
  if (signal?.aborted || (isObject(error) && error.name === 'AbortError')) return new WgerError('aborted', status)
  return new WgerError('network', status)
}

export async function fetchWgerDetail(
  exerciseId: ExerciseId, signal?: AbortSignal, request: typeof fetch = fetch,
): Promise<WgerDetail | null> {
  const ref = wgerReferences[exerciseId]
  if (!ref) return null
  if (signal?.aborted) throw new WgerError('aborted')
  const source = `https://wger.de/api/v2/exerciseinfo/${ref.id}/`
  let response: Response
  try {
    response = await request(source, { signal, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' })
  } catch (error) {
    throw transportError(error, signal)
  }
  const status = response.status
  if (signal?.aborted) throw new WgerError('aborted', status)
  if (!response.ok) {
    if (status === 404) throw new WgerError('not-found', status)
    if (status === 429) throw new WgerError('rate-limit', status)
    throw new WgerError(status >= 500 ? 'server' : 'http', status)
  }

  let data: unknown
  try {
    data = await response.json()
  } catch (error) {
    if (!signal?.aborted && error instanceof SyntaxError) throw new WgerError('invalid-json', status)
    throw transportError(error, signal, status)
  }
  if (signal?.aborted) throw new WgerError('aborted', status)
  return normalize(data, exerciseId, ref, source, status)
}
