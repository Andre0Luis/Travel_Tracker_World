import { useEffect, useRef, useState } from 'react'

/**
 * Dicas para o app inteiro. Qualquer elemento com `data-tip` (ou `title`, ou um
 * botão só com ícone e `aria-label`) mostra um balão explicando o que é:
 * ao passar o mouse, ou ao segurar o dedo um instante no celular.
 */
const SELECTOR = '[data-tip], [title], button[aria-label], a[aria-label]'
const HOVER_DELAY = 350
const PRESS_DELAY = 450

interface Tip {
  text: string
  x: number
  y: number
  below: boolean
}

function tipOf(el: HTMLElement): string | undefined {
  // O balão substitui o "title" nativo, para não aparecerem dois.
  const title = el.getAttribute('title')
  if (title) {
    el.setAttribute('data-tip', title)
    el.removeAttribute('title')
  }
  const text = (el.getAttribute('data-tip') ?? el.getAttribute('aria-label') ?? '').trim()
  if (!text) return
  // Não repete o que já está escrito no próprio botão.
  if (!el.hasAttribute('data-tip') && el.textContent?.trim() === text) return
  return text
}

function place(el: HTMLElement, text: string): Tip {
  const r = el.getBoundingClientRect()
  const below = r.top < 70
  return { text, x: Math.min(Math.max(r.left + r.width / 2, 12), innerWidth - 12), y: below ? r.bottom + 8 : r.top - 8, below }
}

export function Tooltips() {
  const [tip, setTip] = useState<Tip | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const current = useRef<HTMLElement | null>(null)
  const swallowClick = useRef(false)

  useEffect(() => {
    const clear = () => {
      clearTimeout(timer.current)
      current.current = null
      setTip(null)
    }
    const find = (e: Event) => {
      const t = e.target
      return t instanceof Element ? (t.closest(SELECTOR) as HTMLElement | null) : null
    }
    const over = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const el = find(e)
      if (el === current.current) return
      clear()
      if (!el) return
      const text = tipOf(el)
      if (!text) return
      current.current = el
      timer.current = setTimeout(() => el.isConnected && setTip(place(el, text)), HOVER_DELAY)
    }
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') return clear()
      const el = find(e)
      clear()
      if (!el) return
      const text = tipOf(el)
      if (!text) return
      current.current = el
      timer.current = setTimeout(() => {
        if (!el.isConnected) return
        setTip(place(el, text))
        swallowClick.current = true
      }, PRESS_DELAY)
    }
    const up = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') return
      clearTimeout(timer.current)
      if (swallowClick.current) timer.current = setTimeout(clear, 1600)
      else current.current = null
    }
    // Segurar para ver a dica não aciona o botão.
    const click = (e: MouseEvent) => {
      if (!swallowClick.current) return
      swallowClick.current = false
      e.preventDefault()
      e.stopPropagation()
    }
    const menu = (e: Event) => {
      if (swallowClick.current) e.preventDefault()
    }
    const leave = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && !e.relatedTarget) clear()
    }
    document.addEventListener('pointerover', over, true)
    document.addEventListener('pointerout', leave, true)
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('pointerup', up, true)
    document.addEventListener('pointercancel', clear, true)
    document.addEventListener('click', click, true)
    document.addEventListener('contextmenu', menu, true)
    window.addEventListener('scroll', clear, true)
    window.addEventListener('keydown', clear, true)
    return () => {
      clearTimeout(timer.current)
      document.removeEventListener('pointerover', over, true)
      document.removeEventListener('pointerout', leave, true)
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('pointerup', up, true)
      document.removeEventListener('pointercancel', clear, true)
      document.removeEventListener('click', click, true)
      document.removeEventListener('contextmenu', menu, true)
      window.removeEventListener('scroll', clear, true)
      window.removeEventListener('keydown', clear, true)
    }
  }, [])

  if (!tip) return null
  return (
    <div className={'tooltip' + (tip.below ? ' below' : '')} role="tooltip" style={{ left: tip.x, top: tip.y }}>
      {tip.text}
    </div>
  )
}
