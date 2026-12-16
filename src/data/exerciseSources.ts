import type { ExerciseId } from './exercises.ts'

export const wgerLicenses = {
  1: { name: 'CC BY-SA 3.0', url: 'https://creativecommons.org/licenses/by-sa/3.0/' },
  2: { name: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' },
} as const

export type WgerLicense = keyof typeof wgerLicenses
export type TranslationRef = {
  id: number
  language: 12 | 2
  license: WgerLicense
  author: string
  contributors: readonly string[]
}
export type ImageRef = {
  id: number
  uuid: string
  url: string
  license: WgerLicense
  author: string
  title?: string
  originalSource?: string
}
export type WgerReference = {
  id: number
  uuid: string
  translations: readonly TranslationRef[]
  images: readonly ImageRef[]
}

// Seules les références de ces listes peuvent fournir du contenu à la fiche.
export const wgerReferences: Readonly<Partial<Record<ExerciseId, WgerReference>>> = {
  'snatch': {
    id: 1447, uuid: '127033e0-46c5-44a6-825b-fbecfe60ed9a',
    translations: [
      { id: 4634, language: 12, license: 2, author: "wger.de", contributors: [] },
      { id: 2411, language: 2, license: 2, author: "M9", contributors: [] },
    ],
    images: [],
  },
  'clean-and-jerk': {
    id: 1446, uuid: '8c509754-c86f-4c1b-bfa9-29c906ffc409',
    translations: [
      { id: 2410, language: 2, license: 2, author: "M9", contributors: [] },
    ],
    images: [],
  },
  'front-squat': {
    id: 257, uuid: 'd677de4c-5bd9-412a-91f1-857116a666a2',
    translations: [
      { id: 191, language: 2, license: 1, author: "sistab2", contributors: [] },
    ],
    images: [
      {
        id: 149, uuid: 'deeecd20-53f7-4494-a531-e6ff8cd79045', license: 1, author: "Everkinetic",
        url: 'https://wger.de/media/exercise-images/191/Front-squat-1-857x1024.png',
      },
    ],
  },
  'back-squat': {
    id: 1801, uuid: '5d0e0a8b-1940-4034-b4ae-b965859f1ff0',
    translations: [
      { id: 2925, language: 2, license: 2, author: "fabrice", contributors: [] },
      { id: 4923, language: 12, license: 2, author: "wger.de", contributors: [] },
    ],
    images: [
      {
        id: 615, uuid: '60043328-1cfb-4289-9865-aaf64d5aaa28', license: 2, author: "Workout Guru",
        url: 'https://wger.de/media/exercise-images/1801/60043328-1cfb-4289-9865-aaf64d5aaa28.jpg',
        title: "Barbell Squat",
        originalSource: 'https://workoutguru.fit/exercises/barbell-full-squat-video-exercise-guide-tips-004312/',
      },
    ],
  },
  'clean': {
    id: 1438, uuid: 'a8f76beb-b6d8-430b-8e45-cc03d4959043',
    translations: [
      { id: 2402, language: 2, license: 2, author: "M9", contributors: [] },
    ],
    images: [],
  },
  'power-clean': {
    id: 683, uuid: '52dec48d-25a4-4a78-b66b-ad6a773e143a',
    translations: [],
    images: [],
  },
  'split-jerk': {
    id: 1445, uuid: '85c28424-ab47-40d4-9a27-e1b9bfb01e7c',
    translations: [
      { id: 2409, language: 2, license: 2, author: "M9", contributors: [] },
      { id: 4633, language: 12, license: 2, author: "wger.de", contributors: [] },
    ],
    images: [],
  },
  'romanian-deadlift': {
    id: 507, uuid: '2e7ffff9-e603-4b28-98c8-31d1a6ce8cd9',
    translations: [],
    images: [],
  },
  'overhead-squat': {
    id: 441, uuid: 'bc45125b-58da-4ee9-8895-16a7b930b789',
    translations: [
      { id: 355, language: 2, license: 2, author: "geraldbaeck", contributors: [] },
      { id: 4913, language: 12, license: 2, author: "wger.de", contributors: [] },
    ],
    images: [],
  },
  'split-squat': {
    id: 991, uuid: '80d83f98-efe5-4d87-a403-c0feadc8650f',
    translations: [],
    images: [],
  },
  'bulgarian-split-squat': {
    id: 988, uuid: '7ce489d2-1948-46de-aa80-277b2ca737aa',
    translations: [],
    images: [
      {
        id: 383, uuid: '6283b258-a4d7-4833-84f7-a38987022d3d', license: 2, author: "Franpol",
        url: 'https://wger.de/media/exercise-images/988/6283b258-a4d7-4833-84f7-a38987022d3d.png',
      },
    ],
  },
  'goblet-squat': {
    id: 203, uuid: 'b7c6a444-90ea-4f5b-9fea-748311606eaa',
    translations: [
      { id: 300, language: 2, license: 2, author: "ataraxie67", contributors: [] },
      { id: 4845, language: 12, license: 2, author: "wger.de", contributors: [] },
    ],
    images: [
      {
        id: 328, uuid: '1c052351-2af0-4227-aeb0-244008e4b0a8', license: 2, author: "philip",
        url: 'https://wger.de/media/exercise-images/203/1c052351-2af0-4227-aeb0-244008e4b0a8.jpeg',
      },
    ],
  },
  'box-squat': {
    id: 977, uuid: '151434a5-c046-459f-a3a9-c3125075856f',
    translations: [
      { id: 4411, language: 12, license: 2, author: "wger.de", contributors: [] },
      { id: 1288, language: 2, license: 2, author: "clafal", contributors: [] },
    ],
    images: [],
  },
  'push-press': {
    id: 1440, uuid: 'a535b8f1-2024-4c5c-b323-f711cbf9773c',
    translations: [
      { id: 4629, language: 12, license: 2, author: "wger.de", contributors: [] },
      { id: 2404, language: 2, license: 2, author: "M9", contributors: [] },
    ],
    images: [],
  },
  'strict-press': {
    id: 1893, uuid: '2500c212-6f14-4a8d-a997-04e9e7c04116',
    translations: [
      { id: 4789, language: 12, license: 2, author: "wger.de", contributors: [] },
      { id: 3040, language: 2, license: 2, author: "nishant0712", contributors: [] },
    ],
    images: [
      {
        id: 647, uuid: '7dbad19e-0616-41fd-9d7d-3e21649c0eea', license: 2, author: "nishant0712",
        url: 'https://wger.de/media/exercise-images/1893/7dbad19e-0616-41fd-9d7d-3e21649c0eea.png',
      },
    ],
  },
  'bench-press': {
    id: 73, uuid: '3717d144-7815-4a97-9a56-956fb889c996',
    translations: [
      { id: 192, language: 2, license: 1, author: "sistab2", contributors: [] },
      { id: 4825, language: 12, license: 2, author: "wger.de", contributors: [] },
    ],
    images: [
      {
        id: 68, uuid: '08517378-bc36-4f6b-9952-1f45a02d936e', license: 1, author: "Everkinetic",
        url: 'https://wger.de/media/exercise-images/192/Bench-press-1.png',
      },
    ],
  },
  'deadlift': {
    id: 184, uuid: 'ee8e8db4-2d82-49e1-ab7f-891e9a354934',
    translations: [
      { id: 105, language: 2, license: 1, author: "wger.de", contributors: [] },
      { id: 4843, language: 12, license: 2, author: "wger.de", contributors: [] },
    ],
    images: [
      {
        id: 332, uuid: '1709c405-620a-4d07-9658-fade2b66a2df', license: 2, author: "philip",
        url: 'https://wger.de/media/exercise-images/184/1709c405-620a-4d07-9658-fade2b66a2df.jpeg',
      },
    ],
  },
  'good-morning': {
    id: 1392, uuid: '77a56810-d050-4083-9501-d648f773376a',
    translations: [],
    images: [
      {
        id: 66, uuid: 'a02c9c7d-f42d-43e0-9946-1b99b014daee', license: 1, author: "Everkinetic",
        url: 'https://wger.de/media/exercise-images/1392/a02c9c7d-f42d-43e0-9946-1b99b014daee.png',
      },
      {
        id: 67, uuid: 'af848376-3db3-4b16-a056-4aa936d49da4', license: 1, author: "Everkinetic",
        url: 'https://wger.de/media/exercise-images/1392/af848376-3db3-4b16-a056-4aa936d49da4.png',
      },
    ],
  },
  'pendlay-row': {
    id: 448, uuid: '748e9635-7958-4a41-b1ed-93de74c7ef72',
    translations: [
      { id: 202, language: 2, license: 1, author: "Nallitnas", contributors: [] },
      { id: 4880, language: 12, license: 2, author: "wger.de", contributors: [] },
    ],
    images: [],
  },
  'seated-press': {
    id: 566, uuid: '8b0a0371-c0a9-42a7-aab7-68d520542fb2',
    translations: [
      { id: 4897, language: 12, license: 2, author: "wger.de", contributors: [] },
      { id: 119, language: 2, license: 1, author: "wger.de", contributors: [] },
    ],
    images: [
      {
        id: 171, uuid: '66ff858e-3719-4fdc-9710-c41e43a3c057', license: 1, author: "Everkinetic",
        url: 'https://wger.de/media/exercise-images/119/seated-barbell-shoulder-press-large-1.png',
      },
    ],
  },
  'incline-bench-press': {
    id: 538, uuid: '275fb49f-975c-4d6e-9d63-2c86ed740f40',
    translations: [],
    images: [
      {
        id: 129, uuid: '3cc89c05-19fe-4598-bb0c-24d36ef9c1d6', license: 1, author: "Everkinetic",
        url: 'https://wger.de/media/exercise-images/41/Incline-bench-press-1.png',
      },
    ],
  },
  'close-grip-bench-press': {
    id: 76, uuid: '3db63138-a047-4a4d-b616-1a0b7dfca105',
    translations: [
      { id: 88, language: 2, license: 1, author: "wger.de", contributors: [] },
      { id: 4826, language: 12, license: 2, author: "wger.de", contributors: [] },
    ],
    images: [
      {
        id: 15, uuid: '1c37e4e1-5144-4a50-8294-16180a9bc767', license: 1, author: "Everkinetic",
        url: 'https://wger.de/media/exercise-images/88/Narrow-grip-bench-press-1.png',
      },
    ],
  },
  'sumo-deadlift': {
    id: 630, uuid: '0c2d9b74-3d1e-481f-a7bf-3b3532f7d6b0',
    translations: [
      { id: 4906, language: 12, license: 2, author: "wger.de", contributors: [] },
      { id: 557, language: 2, license: 2, author: "magdy", contributors: [] },
    ],
    images: [],
  },
  'stiff-leg-deadlift': {
    id: 627, uuid: '22c59ede-970b-43e1-bb51-ac1c2be0b0e0',
    translations: [
      { id: 209, language: 2, license: 1, author: "tuckerm", contributors: [] },
    ],
    images: [],
  },
  'bent-over-row': {
    id: 83, uuid: '4af6dbd9-8991-484b-9810-68f117c21edf',
    translations: [
      { id: 109, language: 2, license: 1, author: "wger.de", contributors: ["warchildmd"] },
      { id: 4817, language: 12, license: 2, author: "wger.de", contributors: [] },
    ],
    images: [
      {
        id: 84, uuid: '63da5c54-7f1d-4a09-9867-2bdda2a6ddeb', license: 1, author: "Everkinetic",
        url: 'https://wger.de/media/exercise-images/109/Barbell-rear-delt-row-1.png',
      },
    ],
  },
  'pull-up': {
    id: 475, uuid: '8e420408-0682-4ab6-89f5-2681e54c7ce0',
    translations: [
      { id: 107, language: 2, license: 1, author: "wger.de", contributors: [] },
      { id: 1392, language: 12, license: 1, author: "wger.de", contributors: ["Jonathan D. (imported from Feeel)","Miroslav Mazel (imported from Feeel)","Clément Mondon (imported from Feeel)","mondstern (imported from Feeel)","Maxime Leroy (imported from Feeel)","J. Lavoie (imported from Feeel)"] },
    ],
    images: [
      {
        id: 323, uuid: 'b0554016-16fd-4dbe-be47-a2a17d16ae0e', license: 2, author: "Imobard",
        url: 'https://wger.de/media/exercise-images/475/b0554016-16fd-4dbe-be47-a2a17d16ae0e.jpg',
      },
    ],
  },
  'chin-up': {
    id: 152, uuid: '87e6abc5-a701-442a-b4fb-bb2a7598a754',
    translations: [
      { id: 4432, language: 12, license: 2, author: "wger.de", contributors: [] },
    ],
    images: [
      {
        id: 73, uuid: '6c1a7459-266d-491a-bd50-7cbaea2bc771', license: 1, author: "Everkinetic",
        url: 'https://wger.de/media/exercise-images/152/6c1a7459-266d-491a-bd50-7cbaea2bc771.png',
      },
    ],
  },
  'dumbbell-row': {
    id: 81, uuid: '94a5c406-7bcd-47f3-9687-bdf92a763932',
    translations: [],
    images: [
      {
        id: 410, uuid: 'a751a438-ae2d-4751-8d61-cef0e9292174', license: 2, author: "Franpol",
        url: 'https://wger.de/media/exercise-images/81/a751a438-ae2d-4751-8d61-cef0e9292174.png',
      },
    ],
  },
  'lunges': {
    id: 984, uuid: '3284fd27-5402-4821-9c32-29066d4e2667',
    translations: [],
    images: [
      {
        id: 364, uuid: '5c7ffe68-e7b2-47f3-a22a-f9cc28640432', license: 2, author: "Franpol",
        url: 'https://wger.de/media/exercise-images/984/5c7ffe68-e7b2-47f3-a22a-f9cc28640432.png',
      },
    ],
  },
  'walking-lunges': {
    id: 206, uuid: 'dcc6e237-a8bb-4eca-bbc5-7fb852636f6a',
    translations: [
      { id: 113, language: 2, license: 1, author: "wger.de", contributors: [] },
      { id: 4849, language: 12, license: 2, author: "wger.de", contributors: [] },
    ],
    images: [
      {
        id: 121, uuid: 'b0e8b77a-97c2-470f-9fc0-928ffb2aae89', license: 1, author: "Everkinetic",
        url: 'https://wger.de/media/exercise-images/113/Walking-lunges-1.png',
      },
    ],
  },
  'reverse-lunges': {
    id: 999, uuid: '616f9026-1a1d-4ed8-b068-cfbb81b6a000',
    translations: [
      { id: 4423, language: 12, license: 2, author: "wger.de", contributors: [] },
    ],
    images: [
      {
        id: 335, uuid: 'd0931eb3-8db0-4049-bb08-aa4036072056', license: 2, author: "philip",
        url: 'https://wger.de/media/exercise-images/999/d0931eb3-8db0-4049-bb08-aa4036072056.jfif',
      },
    ],
  },
  'step-up': {
    id: 981, uuid: '9e6dae29-5d03-440a-bdf1-2cb25a5179c2',
    translations: [],
    images: [],
  },
  'back-extension': {
    id: 301, uuid: '37f6bd56-815a-4975-99af-05e749fae4b2',
    translations: [
      { id: 4434, language: 12, license: 2, author: "wger.de", contributors: [] },
      { id: 128, language: 2, license: 1, author: "wger.de", contributors: [] },
    ],
    images: [
      {
        id: 748, uuid: 'b5007ea0-4544-4c26-b34a-96d987c7c0cd', license: 2, author: "gustavo5",
        url: 'https://wger.de/media/exercise-images/301/b5007ea0-4544-4c26-b34a-96d987c7c0cd.webp',
      },
    ],
  },
  'reverse-hyperextension': {
    id: 1809, uuid: '682ea312-af02-450a-9880-fea7bf8e854a',
    translations: [
      { id: 4759, language: 12, license: 2, author: "wger.de", contributors: [] },
      { id: 2938, language: 2, license: 2, author: "Croak6728", contributors: [] },
    ],
    images: [],
  },
  'glute-ham-raise': {
    id: 2478, uuid: '537b41a8-870b-4b45-b8a5-e9672c6a359b',
    translations: [],
    images: [],
  },
  'nordic-curl': {
    id: 910, uuid: '9b0f7101-b78a-4c47-b680-fbef15469a8a',
    translations: [
      { id: 4426, language: 12, license: 2, author: "wger.de", contributors: [] },
      { id: 1189, language: 2, license: 2, author: "karly", contributors: [] },
    ],
    images: [],
  },
  'hip-thrust': {
    id: 294, uuid: '19a289c0-33af-4055-bb34-3570c2975d3d',
    translations: [
      { id: 854, language: 2, license: 2, author: "Bret Contreras", contributors: [] },
      { id: 4438, language: 12, license: 2, author: "wger.de", contributors: [] },
    ],
    images: [
      {
        id: 747, uuid: 'dadbda04-7720-4f0f-8dd6-2d6c919bf875', license: 2, author: "gustavo5",
        url: 'https://wger.de/media/exercise-images/294/dadbda04-7720-4f0f-8dd6-2d6c919bf875.webp',
      },
    ],
  },
  'glute-bridge': {
    id: 265, uuid: 'ceb0c2d0-06ac-4a49-89e7-8d7b1c1e5672',
    translations: [
      { id: 408, language: 2, license: 2, author: "tdprice12", contributors: [] },
      { id: 4830, language: 12, license: 2, author: "wger.de", contributors: [] },
    ],
    images: [],
  },
  'single-leg-romanian-deadlift': {
    id: 1388, uuid: '957ca37c-b6d7-4c30-8ba9-9512b0fa2659',
    translations: [
      { id: 2355, language: 2, license: 2, author: "captive0592", contributors: [] },
      { id: 4579, language: 12, license: 2, author: "wger.de", contributors: [] },
    ],
    images: [],
  },
  'dumbbell-bench-press': {
    id: 75, uuid: '28321cf3-70e6-48a4-ade1-d11382180cb3',
    translations: [
      { id: 97, language: 2, license: 1, author: "wger.de", contributors: [] },
      { id: 2350, language: 12, license: 2, author: "Garion", contributors: [] },
    ],
    images: [
      {
        id: 113, uuid: '87a312b7-d01e-4f69-9bda-1ed2f1fcd9ab', license: 1, author: "Everkinetic",
        url: 'https://wger.de/media/exercise-images/97/Dumbbell-bench-press-1.png',
      },
    ],
  },
  'dumbbell-shoulder-press': {
    id: 567, uuid: '87affa4b-395b-437c-9581-2bd20ea5aa7c',
    translations: [
      { id: 4896, language: 12, license: 2, author: "wger.de", contributors: [] },
      { id: 123, language: 2, license: 1, author: "wger.de", contributors: [] },
    ],
    images: [
      {
        id: 173, uuid: '0aecd2f4-3016-4813-b3c0-6a708ae7069a', license: 1, author: "Everkinetic",
        url: 'https://wger.de/media/exercise-images/123/dumbbell-shoulder-press-large-1.png',
      },
    ],
  },
  'dips': {
    id: 194, uuid: '09dd3e3c-e53a-4e2c-a2e3-645d334f53e2',
    translations: [
      { id: 4854, language: 12, license: 2, author: "wger.de", contributors: [] },
    ],
    images: [
      {
        id: 211, uuid: '34600351-8b0b-4cb0-8daa-583537be15b0', license: 2, author: "cshep442",
        url: 'https://wger.de/media/exercise-images/194/34600351-8b0b-4cb0-8daa-583537be15b0.png',
      },
    ],
  },
  'face-pull': {
    id: 1732, uuid: '7bf4e131-d4a3-44c0-8fca-9e10002492e7',
    translations: [
      { id: 4732, language: 12, license: 2, author: "wger.de", contributors: [] },
      { id: 2858, language: 2, license: 2, author: "54str", contributors: [] },
    ],
    images: [
      {
        id: 600, uuid: 'd13b9adb-968e-4f73-95e6-b16690bcf616', license: 2, author: "54str",
        url: 'https://wger.de/media/exercise-images/1732/d13b9adb-968e-4f73-95e6-b16690bcf616.jpg',
        title: "Face pulls with yellow/green band",
      },
    ],
  },
  'band-pull-apart': {
    id: 1380, uuid: 'f18eb684-9a9b-4566-9771-e22a87d536b1',
    translations: [
      { id: 2346, language: 2, license: 2, author: "schwolfar", contributors: [] },
      { id: 2347, language: 12, license: 2, author: "schwolfar", contributors: [] },
    ],
    images: [],
  },
  'hanging-leg-raise': {
    id: 979, uuid: 'b2025776-2397-4de7-a49e-296321169481',
    translations: [
      { id: 1293, language: 2, license: 2, author: "clafal", contributors: [] },
    ],
    images: [],
  },
  'weighted-crunch': {
    id: 1648, uuid: '8d333b94-148c-48f8-9154-8b13279500d1',
    translations: [
      { id: 2760, language: 12, license: 2, author: "AlucardEvil40", contributors: [] },
      { id: 2759, language: 2, license: 2, author: "AlucardEvil40", contributors: [] },
    ],
    images: [
      {
        id: 586, uuid: '63ae02d6-6dd9-4e9e-84da-d4905e78a33c', license: 2, author: "AlucardEvil40",
        url: 'https://wger.de/media/exercise-images/1648/63ae02d6-6dd9-4e9e-84da-d4905e78a33c.jpg',
      },
    ],
  },
  'ab-wheel-rollout': {
    id: 1573, uuid: '203a6fee-7436-4313-858f-c1e364136793',
    translations: [
      { id: 2521, language: 2, license: 2, author: "lhegedus", contributors: [] },
      { id: 4701, language: 12, license: 2, author: "wger.de", contributors: [] },
    ],
    images: [],
  },
}

export const repdbTerms = {
  credit: 'Exercise data by RepDB (repdb.co)',
  website: 'https://repdb.co',
  license: 'https://github.com/RepDB/exercise-dataset/blob/main/LICENSE-DATA.md',
  version: '1.0',
  // WebP gratuits dans l’application avec crédit visible. Redistribution en dataset/API,
  // dérivation par IA générative et animations de démonstration premium exclues.
} as const

// Slugs des paires WebP start/peak examinées dans images/flat du dépôt RepDB.
export const repdbIllustrations = {
  'romanian-deadlift': 'romanian-deadlift',
  'pause-squat': 'pause-squat',
  'overhead-squat': 'overhead-squat',
  'split-squat': 'split-squat',
  'box-squat': 'barbell-box-squat',
  'push-press': 'push-press',
  'sumo-deadlift': 'sumo-deadlift',
  'trap-bar-deadlift': 'hex-bar-deadlift',
  'stiff-leg-deadlift': 'stiff-leg-deadlift',
  'lateral-lunges': 'side-lunge',
  'step-up': 'step-ups',
  'nordic-curl': 'nordic-hamstring-curl',
  'glute-bridge': 'glute-bridge',
  'single-leg-romanian-deadlift': 'single-leg-romanian-deadlift',
  'ab-wheel-rollout': 'ab-wheel-rollout',
} as const satisfies Partial<Record<ExerciseId, string>>

export const commonsIllustrations = {
  snatch: {
    source: 'https://commons.wikimedia.org/wiki/File:Olympic_lift_snatch_wikipedia.jpg',
    author: 'Jonas de Carvalho', license: wgerLicenses[2], modification: 'Photographie recadrée',
  },
  'clean-and-jerk': {
    source: 'https://commons.wikimedia.org/wiki/File:Pscleanjerk.gif',
    author: 'Edwin Duesiester', license: { name: 'Domaine public (déclaration de l’auteur)',
      url: 'https://commons.wikimedia.org/wiki/File:Pscleanjerk.gif#Licensing' },
  },
} as const satisfies Partial<Record<ExerciseId, {
  source: string, author: string, license: { name: string, url: string }, modification?: string
}>>

// Inventaire de revue uniquement. Aucune URL exploitable par un consommateur de médias.
export const pendingSources = {
  commonsSequenceToExtract: ['clean', 'split-jerk'],
  wgerImageCreditMissing: ["romanian-deadlift", "box-squat", "sumo-deadlift", "step-up", "glute-bridge", "hanging-leg-raise", "ab-wheel-rollout"],
  wgerMatchUncertain: ["clean-and-push-press", "high-pull", "pause-squat", "tempo-squat", "pin-back-squat", "trap-bar-deadlift", "lateral-lunges"],
  repdbImageUncertain: ["hang-snatch", "muscle-snatch", "hang-clean", "hang-power-clean", "power-jerk", "pendlay-row", "behind-the-neck-press", "band-pull-apart", "hanging-leg-raise"],
  exerciseDbRightsUnconfirmed: ['power-clean', 'snatch-pull', 'squat-jerk'],
} as const satisfies Record<string, readonly ExerciseId[]>
