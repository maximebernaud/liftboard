import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { describe, it } from 'node:test'
import { exercises, exerciseFamilies, isExerciseId } from '../src/data/exercises.ts'
import {
  commonsIllustrations, pendingSources, repdbIllustrations, repdbTerms, wgerLicenses, wgerReferences,
} from '../src/data/exerciseSources.ts'
import { fetchWgerDetail, WgerError } from '../src/lib/wger.ts'

const bench = { id: 73, uuid: '3717d144-7815-4a97-9a56-956fb889c996' }
const fr = { id: 4825, exercise: 73, language: 12, license: 2, license_author: 'wger.de', description: '<p>Un <em>texte</em>.</p>' }
const en = { id: 192, exercise: 73, language: 2, license: 1, license_author: 'sistab2', description: '<p>Example.</p>' }
const image = {
  id: 68, uuid: '08517378-bc36-4f6b-9952-1f45a02d936e', exercise: 73, exercise_uuid: bench.uuid,
  image: 'https://wger.de/media/exercise-images/192/Bench-press-1.png', license: 1, license_author: 'Everkinetic',
}

function read(payload: unknown) {
  return fetchWgerDetail('bench-press', undefined, async () => Response.json(payload))
}

function assertUrl(value: string, host: string) {
  const url = new URL(value)
  assert.equal(url.origin, `https://${host}`)
  assert.equal(url.username + url.password, '')
}

describe('registre audité', () => {
  it('conserve le catalogue et ses identifiants dans leur ordre initial', () => {
    assert.equal(exercises.length, 130)
    assert.equal(exerciseFamilies.length, 8)
    const fingerprint = createHash('sha256').update(exercises.map(x => x.id).join('\n')).digest('hex')
    assert.equal(fingerprint, '0f127ea90c9729d703bc2f70596750b556888b25476bc2e5fb981a8478d5051a')
  })

  it('lie les ressources à des exercices existants, sans collision ni chevauchement visuel', () => {
    const refs = Object.values(wgerReferences)
    assert.equal(refs.length, 47)
    assert.equal(new Set(refs.map(r => r.uuid)).size, 47)
    assert.equal(new Set(refs.map(r => r.id)).size, 47)
    assert.equal(refs.filter(r => r.translations.length).length, 37)
    const translations = refs.flatMap(r => r.translations)
    assert.equal(new Set(translations.map(t => t.id)).size, translations.length)
    const images = refs.flatMap(r => r.images)
    assert.equal(new Set(images.map(i => i.id)).size, 26)
    assert.equal(images.length, 26)
    const illustrated = Object.entries(wgerReferences).filter(([, r]) => r.images.length).map(([id]) => id)
    assert.equal(illustrated.length, 25)
    assert.equal(Object.keys(repdbIllustrations).length, 15)
    assert.equal(Object.keys(commonsIllustrations).length, 2)
    assert.equal(new Set([...illustrated, ...Object.keys(repdbIllustrations), ...Object.keys(commonsIllustrations)]).size, 42)
    for (const id of [...Object.keys(wgerReferences), ...Object.keys(repdbIllustrations),
      ...Object.keys(commonsIllustrations), ...Object.values(pendingSources).flat()]) assert.ok(isExerciseId(id))
    for (const id of pendingSources.wgerMatchUncertain) assert.equal(wgerReferences[id], undefined)
    for (const id of pendingSources.wgerImageCreditMissing) assert.deepEqual(wgerReferences[id]?.images, [])
    for (const id of pendingSources.commonsSequenceToExtract) assert.ok(!Object.hasOwn(commonsIllustrations, id))
    for (const id of pendingSources.repdbImageUncertain) assert.ok(!Object.hasOwn(repdbIllustrations, id))
  })

  it('documente les licences, crédits et destinations des médias', () => {
    for (const ref of Object.values(wgerReferences)) {
      for (const item of [...ref.images, ...ref.translations]) {
        assert.ok(item.author.trim())
        assertUrl(wgerLicenses[item.license].url, 'creativecommons.org')
      }
      for (const img of ref.images) {
        assertUrl(img.url, 'wger.de')
        assert.ok(new URL(img.url).pathname.startsWith('/media/exercise-images/'))
        if (img.originalSource) assertUrl(img.originalSource, 'workoutguru.fit')
      }
    }
    for (const entry of Object.values(commonsIllustrations)) {
      assertUrl(entry.source, 'commons.wikimedia.org')
      assert.ok(entry.author && entry.license.name)
    }
    for (const slug of Object.values(repdbIllustrations)) assert.match(slug, /^[a-z0-9-]+$/)
    assertUrl(repdbTerms.license, 'github.com')
    assertUrl(repdbTerms.website, 'repdb.co')
    assert.equal(repdbTerms.credit, 'Exercise data by RepDB (repdb.co)')
  })
})

describe('requête Wger', () => {
  it('importe le service et lit une fiche sans accès au stockage ni fetch implicite', async t => {
    const network = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected fetch'))
    const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => assert.fail('Unexpected storage') })
    try {
      const moduleUrl = new URL('../src/lib/wger.ts?startup-test', import.meta.url)
      const service: typeof import('../src/lib/wger.ts') = await import(moduleUrl.href)
      await service.fetchWgerDetail('bench-press', undefined, async () => Response.json(bench))
      assert.equal(network.mock.callCount(), 0)
    } finally {
      if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage)
      else Reflect.deleteProperty(globalThis, 'localStorage')
    }
  })

  it('ne consulte pas Wger pour une référence absente ou purement visuelle RepDB', async () => {
    for (const id of ['low-hang-clean', 'pause-squat'] as const) {
      assert.equal(await fetchWgerDetail(id, undefined, () => assert.fail('Unexpected fetch')), null)
    }
  })

  it('transmet uniquement le GET individuel et son signal', async () => {
    const { signal } = new AbortController()
    await fetchWgerDetail('bench-press', signal, async (url, init) => {
      assert.equal(url, 'https://wger.de/api/v2/exerciseinfo/73/')
      assert.deepEqual(init, { signal, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' })
      return Response.json(bench)
    })
  })

  for (const [status, kind] of [[404, 'not-found'], [429, 'rate-limit'], [500, 'server'], [403, 'http']] as const) {
    it(`préserve HTTP ${status} même avec un corps illisible`, async () => {
      await assert.rejects(fetchWgerDetail('snatch', undefined, async () => new Response('!', { status })), { kind, status })
    })
  }

  it('distingue transport, interruption du corps et erreur de syntaxe JSON', async () => {
    await assert.rejects(fetchWgerDetail('snatch', undefined, async () => { throw new TypeError() }), { kind: 'network' })
    const body = new ReadableStream({ start(c) { c.error(new TypeError()) } })
    await assert.rejects(fetchWgerDetail('snatch', undefined, async () => new Response(body)), { kind: 'network', status: 200 })
    await assert.rejects(fetchWgerDetail('snatch', undefined, async () => new Response('!')), { kind: 'invalid-json', status: 200 })
  })

  it('reconnaît une annulation avant et pendant le chargement', async () => {
    await assert.rejects(fetchWgerDetail('snatch', AbortSignal.abort(), () => assert.fail()), { kind: 'aborted' })
    const controller = new AbortController()
    const loading = fetchWgerDetail('snatch', controller.signal, async () =>
      new Promise<Response>((_, reject) => controller.signal.addEventListener('abort', () => reject(controller.signal.reason))))
    controller.abort('navigation')
    await assert.rejects(loading, error => error instanceof WgerError && error.kind === 'aborted')
  })

  it('rejette un mauvais identifiant, UUID ou contrat', async () => {
    for (const payload of [null, [], {}, { ...bench, id: 74 }, { ...bench, uuid: 'other' }, { ...bench, images: {} }]) {
      await assert.rejects(read(payload), { kind: 'incompatible', status: 200 })
    }
  })
})

describe('normalisation des fiches', () => {
  it('préserve paragraphes et listes sans perdre de texte', async () => {
    const description = '<p>Avant</p><ul><li>Un</li><li><em>Deux</em></li></ul><p>Après</p>'
    const result = await read({ ...bench, translations: [{ ...fr, description }] })
    assert.deepEqual(result?.description?.blocks, [
      { tag: 'p', lines: ['Avant'] }, { tag: 'ul', lines: ['Un', 'Deux'] }, { tag: 'p', lines: ['Après'] },
    ])
    assert.equal(result?.description?.text, 'Avant\nUn\nDeux\nAprès')
  })
  it('préfère le français et conserve les crédits indépendants', async () => {
    const detail = await read({ ...bench, translations: [en, fr], images: [image],
      muscles: [{ name_en: 'Chest' }], muscles_secondary: [{ name: 'Triceps' }], equipment: [{ name: 'Barbell' }] })
    assert.deepEqual(detail?.description, { language: 'fr', text: 'Un texte.', author: 'wger.de', contributors: [],
      license: wgerLicenses[2], source: 'https://wger.de/api/v2/exerciseinfo/73/' })
    assert.equal(detail?.images[0].author, 'Everkinetic')
    assert.deepEqual(detail?.images[0].license, wgerLicenses[1])
    assert.deepEqual([detail?.muscles, detail?.secondaryMuscles, detail?.equipment], [['Chest'], ['Triceps'], ['Barbell']])
  })

  it('se replie sur une traduction anglaise approuvée', async () => {
    for (const change of [{ id: 9 }, { language: 9 }, { exercise: 9 }, { description: '<p>&nbsp;</p>' },
      { license_author: '' }, { license: 3 }, { author_history: ['Inconnu'] }]) {
      const result = await read({ ...bench, translations: [{ ...fr, ...change }, en] })
      assert.equal(result?.description?.language, 'en')
      assert.equal(result?.description?.text, 'Example.')
    }
  })

  it('accepte les listes et traductions absentes', async () => {
    const result = await read(bench)
    assert.equal(result?.description, null)
    assert.deepEqual(result?.equipment, [])
    assert.deepEqual(result?.images, [])
  })

  it('formate les paragraphes sans interpréter de HTML actif', async () => {
    for (const description of ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '<svg/onload=alert(1)>']) {
      assert.equal((await read({ ...bench, translations: [{ ...fr, description }] }))?.description, null)
    }
    const result = await read({ ...bench, translations: [{ ...fr, description: '<p>A &amp; B</p><p>C<br/>D</p>' }] })
    assert.equal(result?.description?.text, 'A & B\nC\nD')
  })

  it('omet les médias absents, remplacés, détournés ou privés de leurs crédits', async () => {
    for (const change of [{ id: 123 }, { uuid: 'changed' }, { exercise: 999 }, { license: 2 }, { license_author: '' },
      { image: 'javascript:alert(1)' }, { image: 'https://wger.de@example.com/a' }, { image: 'https://example.com/a' },
      { image: image.image + '?new' }, { license_object_url: 'https://other.invalid/' }]) {
      const result = await read({ ...bench, translations: [en], images: [{ ...image, ...change }] })
      assert.deepEqual(result?.images, [])
      assert.equal(result?.description?.language, 'en')
    }
  })

  it('limite Good Morning à ses illustrations', async () => {
    const ref = wgerReferences['good-morning']!
    const result = await fetchWgerDetail('good-morning', undefined, async () => Response.json({
      id: ref.id, uuid: ref.uuid, translations: [en], muscles: [{ name: 'Example' }], equipment: [{ name: 'None' }],
      images: ref.images.map(i => ({ ...i, exercise: ref.id, exercise_uuid: ref.uuid, image: i.url, license_author: i.author })),
    }))
    assert.deepEqual(result?.images.map(i => i.id), [66, 67])
    assert.equal(result?.description, null)
    assert.deepEqual(result?.equipment, [])
    assert.deepEqual(result?.muscles, [])
  })
})
