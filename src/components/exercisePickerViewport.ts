/** Un clic clavier a detail=0. En WebView sans pointerType, le pointeur principal sert de repli. */
export function isTouchActivation(event: MouseEvent): boolean {
  if ('pointerType' in event && event.pointerType) return event.pointerType === 'touch' || event.pointerType === 'pen'
  return event.detail > 0 && window.matchMedia('(pointer: coarse)').matches
}

export function observePickerViewport(dialog: HTMLDialogElement, search: HTMLInputElement, openedByTouch: boolean) {
  const viewport = window.visualViewport
  let touchSearch = openedByTouch || window.matchMedia('(pointer: coarse)').matches
  let width = window.innerWidth
  let orientation = window.screen.orientation?.type
  let referenceHeight = window.innerHeight
  let compact = false
  let frame = 0

  function measure() {
    frame = 0
    const layoutHeight = window.innerHeight
    const height = viewport?.height ?? layoutHeight
    const searching = document.activeElement === search
    const rotated = orientation !== window.screen.orientation?.type || width !== window.innerWidth
    if (rotated || (!searching && !compact)) referenceHeight = layoutHeight
    referenceHeight = Math.max(referenceHeight, layoutHeight)
    width = window.innerWidth
    orientation = window.screen.orientation?.type

    // Certains claviers réduisent aussi innerHeight. Mémoriser la hauteur avant saisie
    // permet le repli sans VisualViewport. Un zoom garde son panoramique natif.
    const unzoomed = Math.abs((viewport?.scale ?? 1) - 1) < 0.01
    const loss = referenceHeight - height
    // Deux marges distinctes évitent le clignotement pendant l'animation du clavier.
    // Une barre d'adresse seule ou une grande hauteur restante ne justifie pas le mode compact.
    compact = touchSearch && unzoomed && (searching || compact) && (compact
      ? height < 640 && loss > Math.max(80, referenceHeight * 0.10)
      : height < 600 && loss > Math.max(120, referenceHeight * 0.18))
    dialog.toggleAttribute('data-compact', compact)

    const top = viewport?.offsetTop ?? 0
    const fit = touchSearch && unzoomed && (compact || height < layoutHeight - 1 || top > 1)
    dialog.toggleAttribute('data-fit-viewport', fit)
    if (fit) {
      dialog.style.setProperty('--picker-height', `${height}px`)
      dialog.style.setProperty('--picker-top', `${top}px`)
    }
  }

  function schedule() {
    if (!frame) frame = window.requestAnimationFrame(measure)
  }
  function rememberPointer(event: PointerEvent) {
    touchSearch = event.pointerType === 'touch' || event.pointerType === 'pen'
    schedule()
  }

  measure()
  search.addEventListener('pointerdown', rememberPointer)
  dialog.addEventListener('focusin', schedule)
  window.addEventListener('resize', schedule)
  viewport?.addEventListener('resize', schedule)
  viewport?.addEventListener('scroll', schedule)
  return () => {
    window.cancelAnimationFrame(frame)
    search.removeEventListener('pointerdown', rememberPointer)
    dialog.removeEventListener('focusin', schedule)
    window.removeEventListener('resize', schedule)
    viewport?.removeEventListener('resize', schedule)
    viewport?.removeEventListener('scroll', schedule)
  }
}
