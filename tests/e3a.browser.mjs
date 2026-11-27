// Chrome/CDP : gestes tactiles et DOM réels, géométrie du clavier simulée.
import assert from 'node:assert/strict'
import { mkdtemp, realpath, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startBrowser } from './helpers/browser.mjs'

const repository = await realpath(fileURLToPath(new URL('..', import.meta.url)))
const temp = await realpath(tmpdir())
const location = relative(repository, temp)
assert.ok(isAbsolute(location) || location === '..' || location.startsWith('..' + sep), 'TEMP doit être hors dépôt')
const artifacts = await mkdtemp(join(temp, 'liftboard-e3a-picker-'))
process.chdir(artifacts)
for (const name of ['TEMP', 'TMP', 'TMPDIR']) process.env[name] = artifacts
const browser = await startBrowser(process.argv[2] ?? 'http://127.0.0.1:5173', artifacts)
const { call, click, command, enter, evaluate, key, settle, viewport } = browser
const search = '.exercise-picker input'
const add = '.workout-add-exercise'
const record = '.records-add-movement'
const favorite = '.exercise-picker-toolbar button[aria-pressed]'
const checks = []
const layouts = []
async function check(name, action) {
  await action()
  checks.push(name)
  console.log('OK', name)
}

async function hitPoint(selector) {
  return call(selector => {
    const element = document.querySelector(selector)
    if (!element) throw Error('Contrôle introuvable : ' + selector)
    element.scrollIntoView({ block: 'nearest' })
    const rect = element.getBoundingClientRect()
    const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2
    if (!element.contains(document.elementFromPoint(x, y))) throw Error('Cible recouverte : ' + selector)
    const visible = window.visualViewport
    if (visible && (y < visible.offsetTop || y >= visible.offsetTop + visible.height)) throw Error('Cible hors zone visible : ' + selector)
    return { x, y }
  }, selector)
}
async function tap(selector) {
  const point = await hitPoint(selector)
  await command('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
  await command('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await settle()
}
const touch = enabled => command('Emulation.setTouchEmulationEnabled', { enabled })
const compact = () => evaluate('Boolean(document.querySelector("dialog[data-compact]"))')
const focused = selector => call(selector => document.activeElement.matches(selector), selector)
const ids = () => call(() => [...document.querySelectorAll('[data-exercise-id]')].map(el => el.dataset.exerciseId))
async function accessibleName(selector) {
  const { root } = await command('DOM.getDocument')
  const { nodeId } = await command('DOM.querySelector', { nodeId: root.nodeId, selector })
  const { nodes } = await command('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false })
  return nodes[0].name?.value
}
async function visibleHeight(height, top = 0, event = 'resize') {
  await call((height, top, event) => {
    for (const [key, value] of Object.entries({ height, offsetTop: top })) {
      Object.defineProperty(visualViewport, key, { configurable: true, value })
    }
    visualViewport.dispatchEvent(new Event(event))
  }, height, top, event)
  await settle()
}
async function restoreViewport() {
  await call(() => {
    delete visualViewport.height
    delete visualViewport.offsetTop
    visualViewport.dispatchEvent(new Event('resize'))
  })
  await settle()
}

async function inspect(width) {
  const geometry = await call(() => {
    const dialog = document.querySelector('.exercise-picker')
    const box = dialog.getBoundingClientRect()
    const list = dialog.querySelector('.exercise-picker-scroll').getBoundingClientRect()
    const top = window.visualViewport?.offsetTop ?? 0
    const height = window.visualViewport?.height ?? innerHeight
    const bottom = Math.min(top + height, list.bottom)
    const rows = [...dialog.querySelectorAll('.exercise-picker-row')].map(el => el.getBoundingClientRect())
    const controls = [...dialog.querySelectorAll('button,input,select')].filter(el => el.getClientRects().length)
    const close = dialog.querySelector('.exercise-picker-close').getBoundingClientRect()
    const input = dialog.querySelector('input')
    return { width: innerWidth, height, compact: dialog.hasAttribute('data-compact'), top: box.top, bottom: box.bottom,
      available: Math.max(0, bottom - rows[0].top), complete: rows.filter(r => r.top >= Math.max(top, list.top) && r.bottom <= bottom).length,
      overflow: box.left < 0 || box.right > innerWidth + 1 || dialog.scrollWidth > dialog.clientWidth ||
        document.documentElement.scrollWidth > innerWidth || controls.some(el => el.getBoundingClientRect().right > box.right + 1),
      small: controls.filter(el => el.offsetHeight < 44 || el.offsetWidth < 44).map(el => el.outerHTML.slice(0,100)),
      closeVisible: close.top >= top && close.bottom <= top + height,
      searchVisible: input.getBoundingClientRect().bottom <= top + height,
      searchFont: parseFloat(getComputedStyle(input).fontSize) }
  })
  assert.equal(geometry.width, width)
  assert.equal(geometry.overflow, false, JSON.stringify(geometry))
  assert.deepEqual(geometry.small, [])
  assert.ok(geometry.closeVisible && geometry.searchVisible && geometry.searchFont >= 16)
  layouts.push(geometry)
  return geometry
}

try {
  // Compter les abonnements réellement actifs, y compris au second montage de StrictMode.
  await call(() => {
    const subscriptions = []
    for (const [target, type] of [[window,'resize'], [visualViewport,'resize'], [visualViewport,'scroll']]) {
      const active = new Set()
      const add = target.addEventListener, remove = target.removeEventListener
      target.addEventListener = function(name, fn, ...rest) {
        if (name === type) active.add(fn)
        return add.call(this, name, fn, ...rest)
      }
      target.removeEventListener = function(name, fn, ...rest) {
        if (name === type) active.delete(fn)
        return remove.call(this, name, fn, ...rest)
      }
      subscriptions.push(active)
    }
    window.e3aListeners = () => subscriptions.map(set => set.size)
    window.e3aWarnings = []
    for (const method of ['warn','error']) {
      const original = console[method]
      console[method] = (...args) => { window.e3aWarnings.push(args.join(' ')); original.apply(console, args) }
    }
  })
  await click('+ Nouvelle séance')
  await enter('#workout-title', 'Brouillon E3-A')
  await enter('#workout-date', '2026-11-26')
  for (const width of [320, 375, 390, 412, 430, 768, 960, 1440]) {
    await check('Ouverture, géométrie, focus et fermeture à ' + width + ' px', async () => {
      const tactile = width <= 768
      await viewport(width, 844)
      await touch(tactile)
      if (tactile) await tap(add)
      else await click('+ Ajouter un exercice')
      assert.equal(await focused(tactile ? '.exercise-picker-close' : search), true)
      assert.equal((await inspect(width)).compact, false)
      assert.equal((await ids()).length, 130)
      assert.deepEqual(await evaluate('window.e3aListeners()'), [1,1,1])
      await key('Escape', 27)
      assert.equal(await focused(add), true)
      assert.deepEqual(await evaluate('window.e3aListeners()'), [0,0,0])
    })
  }

  for (const [width, height, records] of [[320,280,true], [390,440,false], [430,400,true]]) {
    await viewport(width, 844)
    await touch(true)
    await click(records ? 'Records' : 'Séances', '.primary-nav')
    if (!records) await click('Reprendre le brouillon')
    const opener = records ? record : add
    await tap(opener)
    await tap(search)
    await enter(search, 'snatch')
    await call(() => { window.e3aInput = document.activeElement; window.e3aInput.setSelectionRange(1,3) })
    await check('Viewport visuel seul, curseur et restauration à ' + width + ' px', async () => {
      for (const next of [height, height + 16, 844, height]) {
        await visibleHeight(next)
        assert.equal(await compact(), next !== 844)
        assert.ok(await evaluate('document.activeElement === window.e3aInput && window.e3aInput.value === "snatch" && window.e3aInput.selectionStart === 1 && window.e3aInput.selectionEnd === 3'))
      }
      const result = await inspect(width)
      assert.equal(result.bottom, height)
      if (width === 390) assert.ok(result.complete >= 3)
      await visibleHeight(height, 32, 'scroll')
      const moved = await inspect(width)
      assert.equal(moved.top,32)
      assert.equal(moved.bottom, height + 32)
      await visibleHeight(height)
    })
    await check('Famille, favoris indépendants, filtres stables et recherches à ' + width + ' px', async () => {
      if (width === 390) {
        assert.match(await accessibleName('.exercise-picker'), /^Exercices$/i)
        assert.equal(await accessibleName(search), 'Rechercher un exercice')
        assert.match(await accessibleName(favorite), /Favoris.*0/)
        assert.equal(await accessibleName('.exercise-picker-family-select'), 'Filtrer par famille')
        assert.ok(await call(() => {
          const select = document.querySelector('.exercise-picker-family-select').getBoundingClientRect()
          const star = document.querySelector('.exercise-picker-toolbar button').getBoundingClientRect()
          return select.right <= star.left && select.top < star.bottom && star.top < select.bottom
        }))
      }
      await call(() => {
        const control = document.querySelector('.exercise-picker-family-select')
        control.value = 'snatch'
        control.dispatchEvent(new Event('change', { bubbles: true }))
      })
      await settle()
      const star = '[data-favorite-id="snatch"]'
      await tap(star)
      assert.equal(await focused(search), true)
      await tap(favorite)
      assert.deepEqual(await ids(), ['snatch'])
      await restoreViewport()
      assert.equal(await compact(), false)
      await visibleHeight(height)
      assert.equal(await evaluate('document.querySelector(".exercise-picker-family-select").value'), 'snatch')
      assert.deepEqual(await ids(), ['snatch'])
      await tap(star)
      assert.deepEqual(await ids(), [])
      assert.ok(await evaluate('Boolean(document.querySelector(".exercise-picker-empty"))'))
      await tap(favorite)
      await enter(search, 'inexistant-e3a')
      assert.deepEqual(await ids(), [])
      await enter(search, 'tall snatch')
      assert.deepEqual(await ids(), ['tall-snatch'])
      await enter(search, 'snatch')
      assert.ok((await ids()).length > 3)
    })
    await check('Dernière ligne atteignable et sélection tactile à ' + width + ' px', async () => {
      const last = (await ids()).at(-1)
      assert.equal(await compact(), true)
      assert.equal(await focused(search), true)
      await tap('[data-exercise-id="' + last + '"]')
      assert.equal(await evaluate('Boolean(document.querySelector(".exercise-picker[open]"))'), false)
      await restoreViewport()
      if (records) {
        assert.ok(await call(id => Boolean(document.querySelector('#record-' + id + '-form')),last))
        await click('Annuler', '.record-editor-dialog[open]')
      } else {
        assert.ok(await evaluate('Boolean(document.querySelector(".workout-exercise"))'))
        assert.equal(await evaluate('document.querySelector("#workout-title").value'), 'Brouillon E3-A')
        assert.equal(await evaluate('document.querySelector("#workout-date").value'), '2026-11-26')
      }
      assert.deepEqual(await evaluate('window.e3aListeners()'), [0,0,0])
    })
  }

  await click('Séances', '.primary-nav')
  await click('Reprendre le brouillon')
  await check('Fenêtre réduite, orientation, zoom natif et saisie de série', async () => {
    await viewport(390,844)
    await enter('.workout-exercise input[id$="-reps"]', '7')
    await tap('.workout-movement-button')
    await tap(search)
    await command('Emulation.setPageScaleFactor', { pageScaleFactor: 2 })
    await settle()
    assert.ok(await evaluate('visualViewport.scale > 1.9'))
    assert.equal(await compact(), false)
    await command('Emulation.setPageScaleFactor', { pageScaleFactor: 1 })
    await visibleHeight(780)
    assert.equal(await compact(), false)
    await visibleHeight(590)
    assert.equal(await compact(), true)
    await visibleHeight(610)
    assert.equal(await compact(), true)
    await visibleHeight(650)
    assert.equal(await compact(), false)
    await restoreViewport()
    await viewport(390,440)
    assert.equal(await compact(), true)
    await viewport(844,390)
    assert.equal(await compact(), false)
    await viewport(844,220)
    assert.equal(await compact(), true)
    await inspect(844)
    await viewport(390,844)
    assert.equal(await compact(), false)
    assert.equal(await focused(search), true)
    await key('Escape',27)
    assert.equal(await focused('.workout-movement-button'), true)
    assert.equal(await evaluate('document.querySelector(\'.workout-exercise input[id$="-reps"]\').value'), '7')
  })

  await check('Sans VisualViewport, redimensionnement et restauration au clavier', async () => {
    await call(() => {
      window.e3aViewportDescriptor = Object.getOwnPropertyDescriptor(window, 'visualViewport')
      Object.defineProperty(window, 'visualViewport', { configurable: true, value: undefined })
    })
    await tap(add)
    await tap(search)
    await viewport(390,440)
    assert.equal(await compact(), true)
    assert.ok((await inspect(390)).complete >= 3)
    await viewport(390,844)
    assert.equal(await compact(), false)
    assert.equal(await focused(search), true)
    await key('Escape',27)
    await call(() => {
      delete window.visualViewport
      if (window.e3aViewportDescriptor) Object.defineProperty(window, 'visualViewport', window.e3aViewportDescriptor)
    })
    assert.deepEqual(await evaluate('window.e3aListeners()'), [0,0,0])
  })

  await check('Clavier physique sur écran tactile, souris en fenêtre étroite et boucle Tab', async () => {
    await call(selector => document.querySelector(selector).focus(), add)
    await key('Enter',13)
    assert.equal(await focused(search), true)
    await key('Escape',27)
    await touch(false)
    const point = await hitPoint(add)
    for (const type of ['mousePressed', 'mouseReleased']) {
      await command('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 })
    }
    await settle()
    assert.equal(await focused(search), true)
    await viewport(390,440)
    assert.equal(await compact(), false)
    await call(() => document.querySelector('.exercise-picker-close').focus())
    await key('Tab',9,8)
    assert.equal(await focused('.exercise-picker-footer button'), true)
    await key('Tab',9)
    assert.equal(await focused('.exercise-picker-close'), true)
    await key('Escape',27)
    assert.equal(await focused(add), true)
    assert.equal(await evaluate('document.body.style.overflow'), '')
  })
  assert.deepEqual(browser.errors, [])
  assert.deepEqual(await evaluate('window.e3aWarnings'), [])
  assert.deepEqual(await call(() => ['liftboard.personal-records.v1','liftboard.workouts.v1'].map(key => localStorage.getItem(key))), [null,null])
  await writeFile('resultats.json', JSON.stringify({ checks, layouts }, null, 2))
  console.log(checks.length + ' contrôles réussis. Rapport : ' + artifacts)
} finally { browser.close() }
