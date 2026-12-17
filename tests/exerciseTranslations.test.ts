import assert from 'node:assert/strict'
import { it } from 'node:test'
import { translatedText, exerciseTranslations } from '../src/data/exerciseTranslations.ts'
import { wgerReferences } from '../src/data/exerciseSources.ts'
import { fetchWgerDetail } from '../src/lib/wger.ts'
import type { ExerciseId } from '../src/data/exercises.ts'

for (const id of ['clean-and-jerk', 'front-squat', 'clean', 'stiff-leg-deadlift', 'hanging-leg-raise'] satisfies ExerciseId[]) {
  it(`traduit uniquement la version anglaise approuvée de ${id}`, async () => {
    const ref = wgerReferences[id]!
    const entry = exerciseTranslations[id]!
    const en = ref.translations.find(t => t.language === 2)!
    const result = await fetchWgerDetail(id, undefined, async () => Response.json({
      id: ref.id, uuid: ref.uuid, translations: [{ id: en.id, exercise: ref.id, language: 2,
        license: en.license, license_author: en.author, description: entry.source }],
    }))
    const description = result?.description
    assert.ok(description)
    assert.equal(translatedText(id, description), entry.french)
    assert.equal(translatedText(id, { ...description, text: description.text + '.' }), null)
    assert.equal(translatedText(id, { ...description, language: 'fr' }), null)
    assert.equal(translatedText(id, null), null)
    assert.equal(description.author, en.author)
  })
}
