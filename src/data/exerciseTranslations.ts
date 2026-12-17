import type { ExerciseId } from './exercises.ts'
import type { WgerDetail } from '../lib/wger.ts'

// Adaptations LiftBoard. Les auteurs, sources et licences restent ceux de la description Wger.
export const exerciseTranslations: Partial<Record<ExerciseId, { source: string, french: string }>> = {
  'clean-and-jerk': {
    source: 'Olympic lift clean and jerk.\nCombination of clean and jerk in one motion.',
    french: 'L’épaulé-jeté est un mouvement olympique. Il enchaîne un épaulé et un jeté dans un même mouvement.',
  },
  'front-squat': {
    source: 'This variation of the squat trains the hamstrings and gluteus maximus. It also works the back extensors and abductors.',
    french: 'Cette variante du squat sollicite les ischio-jambiers et le grand fessier. Elle fait également travailler les extenseurs du dos et les abducteurs.',
  },
  clean: {
    source: 'Regular olympic lift clean.\nPull bar from ground, catch on shoulders performing a front squat.',
    french: 'Il s’agit de l’épaulé olympique classique.\nTirez la barre depuis le sol et réceptionnez-la sur les épaules en effectuant un squat avant.',
  },
  'stiff-leg-deadlift': {
    source: 'Keep legs straight\nKeep back straight',
    french: 'Gardez les jambes tendues.\nGardez le dos droit.',
  },
  'hanging-leg-raise': {
    source: 'with a firm grip with both hands on the bar, raise your outstretched legs, until you reach a 90° angle with your torso.',
    french: 'Saisissez fermement la barre à deux mains et levez les jambes tendues jusqu’à former un angle de 90° avec le buste.',
  },
}

export function translatedText(id: ExerciseId, description: WgerDetail['description']) {
  const entry = exerciseTranslations[id]
  if (description?.language === 'en' && entry && description.text === entry.source) return entry.french
  return null
}
