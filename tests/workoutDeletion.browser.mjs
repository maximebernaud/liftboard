// Recette E4-B : deux pages de la même origine dans un profil Chrome neuf.
import assert from 'node:assert/strict'
import { mkdtemp, realpath, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative, sep, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { startBrowser } from './helpers/browser.mjs'

const temp = await realpath(tmpdir())
assert.equal(await realpath(process.cwd()), temp, 'Exécuter depuis le dossier temporaire dédié.')
const repo = await realpath(fileURLToPath(new URL('../', import.meta.url)))
const pathFromRepo = relative(repo, temp)
assert.ok(isAbsolute(pathFromRepo) || pathFromRepo === '..' || pathFromRepo.startsWith('..' + sep))
const artifacts = await mkdtemp(join(temp, 'suppression-'))
const a = await startBrowser(process.argv[2] ?? 'http://127.0.0.1:5173', artifacts)
const key = 'liftboard.workouts.v1'
const fixture = {
  id: 'a', title: 'Technique A', date: '2026-11-27', status: 'planned',
  notes: { before: 'Préparation', during: '', after: 'Retour au calme' },
  exercises: [{ id: 'bloc', exerciseId: 'snatch', sets: [
    { id: 'charge', reps: 3, intensityPct: 75, rounding: { mode: 'exact' }, load: { exactKg: 75, selectedKg: 75 } },
    { id: 'chrono', schemaVersion: 2, kind: 'duration', durationSeconds: 45 },
  ] }],
}
const other = { ...fixture, id: 'b', title: 'Technique B' }
const raw = () => a.call(key => localStorage.getItem(key), key)
const confirm = () => a.click('Supprimer la séance', 'dialog[open]')
const openDelete = async () => { await a.click('Ouvrir : Technique A'); await a.click('Supprimer la séance') }

// Le second onglet contient l'application complète. Les actions utilisent ses contrôles React.
async function peerClick(label, scope = 'body') {
  assert.ok(await a.call((label, scope) => {
    const root = window.peer.document.querySelector(scope)
    const button = [...root.querySelectorAll('button')].find(el => el.getClientRects().length &&
      (el.textContent.trim() === label || el.getAttribute('aria-label') === label))
    if (!button) return false
    button.click()
    return true
  }, label, scope), label)
}
async function peerInput(selector, value) {
  await a.call((selector, value) => {
    const peer = window.peer
    const field = peer.document.querySelector(selector)
    const prototype = field.tagName === 'TEXTAREA' ? peer.HTMLTextAreaElement.prototype : peer.HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(field, value)
    field.dispatchEvent(new peer.Event('input', { bubbles: true }))
  }, selector, value)
}
async function waitPeer() {
  for (let i = 0; i < 100; i++) {
    if (await a.call(() => window.peer.document.querySelector('#workout-page-title') && window.peer.document !== window.previousPeerDocument)) return
    await delay(50)
  }
  assert.fail('Le second onglet ne s’est pas chargé.')
}
async function seed() {
  await a.call((key, items) => {
    sessionStorage.clear()
    localStorage.setItem(key, JSON.stringify(items))
  }, key, [fixture, other])
  await a.reload()
  await a.call(() => {
    window.peer = window.open('', 'liftboard-e4b-peer')
    window.previousPeerDocument = window.peer.document
    window.peer.sessionStorage.clear()
    window.peer.location.replace(location.href)
  })
  await waitPeer()
  await a.command('Page.bringToFront')
  await a.call(key => {
    window.workoutWrites = 0
    window.workoutEvents = 0
    window.addEventListener('storage', e => { if (e.key === key) window.workoutEvents++ })
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, value) {
      if (name === key) window.workoutWrites++
      return write.call(this, name, value)
    }
  }, key)
}
async function verifyRefusal(before, message) {
  await confirm()
  assert.equal(await raw(), before)
  assert.equal(await a.call(() => window.workoutWrites), 0)
  assert.equal(await a.call(() => document.querySelector('dialog[open]') !== null), false)
  assert.match(await a.call(() => document.querySelector('.workout-sessions-forge [role=alert]').textContent), message)
  assert.equal(await a.call(() => document.activeElement.id), 'workout-page-title')
}

try {
  await seed()
  await openDelete()
  await peerClick('Ouvrir : Technique A')
  await peerClick('Démarrer le suivi')
  await peerClick('Ajuster la série 1')
  await peerInput('#execution-charge-reps', '2')
  await peerInput('#execution-charge-loadKg', '72,5')
  await peerClick('Série réalisée', '#execution-charge-form')
  await peerClick('Confirmer tel que prévu : série 2')
  await peerClick('Notes de séance')
  await peerInput('.workout-quick-notes textarea', 'Saisie depuis B')
  await peerClick('← Retour au suivi')
  await peerClick('Terminer la séance')
  await peerClick('Terminer la séance', 'dialog[open]')
  const before = await raw()
  const [completed] = JSON.parse(before)
  assert.equal(completed.status, 'completed')
  assert.deepEqual(completed.notes, { ...fixture.notes, during: 'Saisie depuis B' })
  assert.deepEqual(completed.exercises[0].sets, [
    { ...fixture.exercises[0].sets[0], execution: { completed: true, reps: 2, loadKg: 72.5 } },
    { ...fixture.exercises[0].sets[1], execution: { completed: true, durationSeconds: 45 } },
  ])
  assert.ok(await a.call(() => window.workoutEvents > 0))
  await verifyRefusal(before, /aucune donnée.*Historique/i)
  await a.capture('conflit-cloture')
  await a.call(() => { window.previousPeerDocument = window.peer.document; window.peer.location.reload() })
  await waitPeer()
  assert.equal(await a.call(key => window.peer.localStorage.getItem(key), key), before)
  await a.reload()
  assert.equal(await raw(), before)
  await a.click('Historique', '.primary-nav')
  await a.click('Consulter la séance : Technique A')
  const history = await a.call(() => document.querySelector('.workout-history .workout-detail').innerText)
  for (const pattern of [/72,5 kg/i, /2 répétitions/i, /75 kg/i, /45 secondes/i, /Saisie depuis B/]) assert.match(history, pattern)
  await a.capture('historique-apres-rechargement')
  await writeFile(join(artifacts, 'stockage-apres-rechargement.json'), before)
  console.log('OK — clôture concurrente, deux rechargements, historique et contenu intégral conservés')

  await seed()
  await a.click('+ Nouvelle séance'); await a.enter('#workout-title', 'Brouillon conservé')
  await a.click('← Retour aux séances')
  await a.click('Ouvrir : Technique A')
  await peerClick('Notes : Technique A')
  await peerInput('.workout-quick-notes textarea', 'Note modifiée avant la confirmation')
  // La fiche de A est encore celle consultée initialement, malgré la notification storage.
  assert.doesNotMatch(await a.call(() => document.querySelector('.workout-detail').innerText), /Note modifiée/)
  await a.click('Supprimer la séance')
  await verifyRefusal(await raw(), /a changé.*Mes séances/i)
  assert.equal(await a.call(() => document.querySelector('#workout-resume-title').textContent), 'Brouillon conservé')
  await a.click('Ouvrir : Technique A')
  assert.match(await a.call(() => document.querySelector('.workout-detail').innerText), /Note modifiée/)
  await a.click('Supprimer la séance'); await confirm()
  assert.deepEqual(JSON.parse(await raw()), [other])
  assert.equal(await a.call(() => document.activeElement.id), 'workout-page-title')
  console.log('OK — version affichée déjà ancienne, brouillon préservé, nouvelle confirmation volontaire')

  await seed()
  await openDelete()
  await peerClick('Ouvrir : Technique A'); await peerClick('Modifier', '.workout-detail')
  await peerInput('#workout-title', 'Titre actualisé dans B')
  await peerClick('Enregistrer les modifications')
  const changed = await raw()
  assert.equal(JSON.parse(changed)[0].title, 'Titre actualisé dans B')
  assert.match(await a.call(() => document.querySelector('dialog[open]').innerText), /Technique A/)
  await verifyRefusal(changed, /a changé/)
  await a.click('Ouvrir : Titre actualisé dans B')
  console.log('OK — programmation planifiée modifiée pendant la confirmation')

  await seed()
  await openDelete()
  await peerClick('Ouvrir : Technique A'); await peerClick('Supprimer la séance'); await peerClick('Supprimer la séance', 'dialog[open]')
  assert.deepEqual(JSON.parse(await raw()), [other])
  await verifyRefusal(await raw(), /déjà été supprimée/)
  console.log('OK — cible absente, aucune écriture')

  await seed()
  await openDelete()
  const initial = await raw()
  await a.click('Annuler', 'dialog[open]')
  assert.equal(await raw(), initial)
  assert.equal(await a.call(() => window.workoutWrites), 0)
  assert.equal(await a.call(() => document.activeElement.textContent.trim()), 'Supprimer la séance')
  await a.click('Supprimer la séance')
  await peerClick('Notes : Technique B'); await peerInput('.workout-quick-notes textarea', 'Autre séance actualisée')
  await confirm()
  assert.deepEqual(JSON.parse(await raw()), [{ ...other, notes: { ...other.notes, during: 'Autre séance actualisée' } }])
  assert.equal(await a.call(() => document.activeElement.id), 'workout-page-title')
  console.log('OK — annulation avec focus, suppression normale et conservation de l’autre séance')

  for (const failure of ['getItem', 'setItem']) {
    await seed(); await openDelete()
    const initial = await raw()
    await a.call((method, key) => {
      const previous = Storage.prototype[method]
      Storage.prototype[method] = function (name, ...args) {
        if (name !== key) return previous.call(this, name, ...args)
        Storage.prototype[method] = previous
        throw new Error('Panne injectée pour la recette')
      }
    }, failure, key)
    await confirm()
    assert.equal(await raw(), initial)
    assert.equal(await a.call(() => window.workoutWrites), 0)
    assert.match(await a.call(() => document.querySelector('dialog[open] [role=alert]').textContent),
      failure === 'getItem' ? /suppression interrompue.*lire/i : /impossible d’écrire/i)
    assert.ok(await a.call(() => document.activeElement.closest('dialog[open]') !== null))
    await a.click('Annuler', 'dialog[open]')
    assert.ok(await a.call(() => document.activeElement.id === 'workout-page-title' || document.activeElement.textContent.trim() === 'Supprimer la séance'))
    console.log('OK — panne ' + failure + ', données et focus vérifiés')
  }
  await seed(); await openDelete()
  await a.call(key => {
    const read = Storage.prototype.getItem
    Storage.prototype.getItem = function (name) {
      if (name === key && window.workoutWrites > 0) {
        Storage.prototype.getItem = read
        throw new Error('Vérification après écriture indisponible')
      }
      return read.call(this, name)
    }
  }, key)
  await confirm()
  assert.deepEqual(JSON.parse(await raw()), [other])
  assert.equal(await a.call(() => window.workoutWrites), 1)
  assert.equal(await a.call(() => document.querySelector('dialog[open]') !== null), false)
  assert.match(await a.call(() => document.querySelector('.workout-sessions-forge [role=alert]').textContent), /vérification est impossible/)
  assert.equal(await a.call(() => document.activeElement.id), 'workout-page-title')
  console.log('OK — vérification en échec après écriture réelle, liste actualisée et aucun second essai')
  assert.deepEqual(a.errors, [])
  console.log('8 parcours réussis. Preuves : ' + artifacts)
} finally {
  await a.command('Browser.close').catch(() => {})
  a.close()
}
