import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { X, Check } from 'lucide-react'
import type { Rules } from './game'

export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="dialog-content">
        <div className="section-title">
          <h2>{title}</h2>
          <button className="icon-btn" type="button" onClick={close} aria-label="Schließen">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Radio({ active }: { active: boolean }) {
  return (
    <span className={'radio' + (active ? ' selected' : '')}>
      {active && <Check size={15} strokeWidth={3.5} />}
    </span>
  )
}

export function Joker({ value, change }: { value: Rules['joker']; change: (v: Rules['joker']) => void }) {
  return (
    <div className="option">
      <span>Joker</span>
      <div className="segmented">
        {([25, 20] as const).map((n) => (
          <button key={n} type="button" aria-pressed={value === n} onClick={() => change(n)}>
            {n} Pkt.
          </button>
        ))}
      </div>
    </div>
  )
}

export function Footer() {
  return <p className="disclaimer">Phase 10 Super Punkte Rechner · Keine offizielle Mattel-App</p>
}
