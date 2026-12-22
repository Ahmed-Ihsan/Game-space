import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'

/**
 * The menu surface: the edge of a huge planet rising from the side of the
 * screen, with an orb in orbit around it. The orb travels to whichever control
 * is hovered or focused, so it doubles as the selection cursor.
 */
export function Limb({ label, page, children }: { label: string; page: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const orbit = useRef<HTMLDivElement>(null)

  // Send the orb to a control's height by turning the orbit around its centre.
  const follow = (target: EventTarget | null) => {
    const item = target instanceof Element ? target.closest('button, input, a') : null
    const ring = orbit.current
    if (!item || !ring) return
    const box = item.getBoundingClientRect()
    const rise = box.top + box.height / 2 - (root.current?.clientHeight ?? 0) / 2
    const angle = Math.asin(Math.max(-1, Math.min(1, rise / (ring.offsetWidth / 2))))
    ring.style.setProperty('--orb-angle', `${angle}rad`)
  }

  // Each page opens with its first control ready for the keyboard.
  useEffect(() => {
    const find = (selector: string) => root.current?.querySelector<HTMLElement>(selector)
    const first = find('[data-first]') ?? find('.limb-content button')
    first?.focus({ preventScroll: true })
    follow(first ?? null)
  }, [page])

  const onKeyDown = (event: React.KeyboardEvent) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (step === 0) return
    const items = [...root.current!.querySelectorAll<HTMLElement>('button:not(:disabled), input')]
    const next = items[items.indexOf(document.activeElement as HTMLElement) + step]
    if (!next) return
    event.preventDefault()
    next.focus()
  }

  return (
    <div
      className="limb"
      ref={root}
      role="dialog"
      aria-label={label}
      onKeyDown={onKeyDown}
      onFocus={(event) => follow(event.target)}
      onPointerOver={(event) => follow(event.target)}
    >
      <div className="limb-disc" />
      <div className="limb-orbit" ref={orbit}><span className="limb-orb" /></div>
      <div className="limb-content" key={page}>{children}</div>
    </div>
  )
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>

/** The one thing most players want from this screen. */
export function PrimaryButton({ children, className = '', ...rest }: ButtonProps) {
  return <button type="button" data-first className={`btn-primary ${className}`} {...rest}>{children}</button>
}

export function MenuItem({ children, ...rest }: ButtonProps) {
  return <button type="button" className="menu-item" {...rest}>{children}</button>
}
