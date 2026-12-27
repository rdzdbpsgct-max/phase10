import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ChevronDown, GripVertical } from 'lucide-react'
import { sectionNames } from './SpeechContents'
import { pauseFor, pauseOptions, type AnnouncementKey, type SpeechSettings } from './speechSettings'

type Props = {
  settings: SpeechSettings
  change: (patch: Partial<SpeechSettings>) => void
  stop: () => void
}

export function seconds(value: number) {
  return String(value).replace('.', ',') + ' s'
}

type Drag = { from: number; to: number; offset: number }

function shift(index: number, drag: Drag | null) {
  if (!drag) return
  const { from, to, offset } = drag
  if (index === from) return 'translateY(' + offset + 'px)'
  if (index > from && index <= to) return 'translateY(-100%)'
  if (index < from && index >= to) return 'translateY(100%)'
}

export function SpeechOrder({ settings, change, stop }: Props) {
  const { order, content, pauses, pause } = settings
  const active = order.filter((key) => content[key] && content[key] !== 'off')
  const [picked, setPicked] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [drag, setDrag] = useState<Drag | null>(null)
  const pointer = useRef<{ id: number; y: number; height: number; from: number; to: number | null } | null>(
    null,
  )

  function move(from: number, to: number) {
    setPicked(null)
    if (from === to || to < 0 || to >= order.length) return
    const next = [...order]
    next.splice(from, 1)
    next.splice(to, 0, order[from])
    change({ order: next })
    setMessage(sectionNames[order[from]] + ' steht jetzt an Position ' + (to + 1) + '.')
  }

  function pick(index: number) {
    if (picked === null) {
      setPicked(index)
      stop()
    } else move(picked, index)
  }

  function cancel() {
    pointer.current = null
    setDrag(null)
    setPicked(null)
  }

  function keyboard(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === 'Escape' && (picked !== null || pointer.current)) {
      event.preventDefault()
      cancel()
      return
    }
    const positions: Record<string, number> = {
      ArrowUp: index - 1,
      ArrowDown: index + 1,
      Home: 0,
      End: order.length - 1,
    }
    const to = positions[event.key]
    if (typeof to !== 'number') return
    event.preventDefault()
    const button = event.currentTarget
    move(index, to)
    requestAnimationFrame(() => button.focus())
  }

  function start(event: PointerEvent<HTMLButtonElement>, from: number) {
    if (event.button !== 0 || !event.isPrimary) return
    const button = event.currentTarget
    button.setPointerCapture(event.pointerId)
    const row = button.closest('li')!.getBoundingClientRect()
    pointer.current = { id: event.pointerId, y: event.clientY - row.top, height: row.height, from, to: null }
  }

  function slide(event: PointerEvent<HTMLButtonElement>) {
    const source = pointer.current
    if (!source || source.id !== event.pointerId) return
    const { from, height } = source
    const list = event.currentTarget.closest('ol')!
    const dialog = list.closest('dialog')!
    const box = dialog.getBoundingClientRect()
    if (event.clientY < box.top + 32) dialog.scrollTop -= 12
    if (event.clientY > box.bottom - 32) dialog.scrollTop += 12
    // Nur die Darstellung verschiebt sich. Das Griff-Element behält den Pointer bis zum Loslassen.
    const delta = event.clientY - source.y - list.getBoundingClientRect().top - from * height
    if (source.to === null) {
      if (Math.abs(delta) < 5) return
      stop()
      setPicked(null)
    }
    const offset = Math.max(-from * height, Math.min(delta, (order.length - from - 1) * height))
    source.to = from + Math.round(offset / height)
    setDrag({ from, to: source.to, offset })
  }

  function drop(event: PointerEvent<HTMLButtonElement>) {
    const source = pointer.current
    if (!source || source.id !== event.pointerId) return
    pointer.current = null
    setDrag(null)
    if (source.to === null) pick(source.from)
    else move(source.from, source.to)
  }

  function setPause(key: AnnouncementKey, value: string) {
    setPicked(null)
    const next = { ...pauses }
    if (value === 'auto') delete next[key]
    else next[key] = Number(value)
    change({ pauses: next })
  }

  return (
    <>
      <div className="sequence-caption" aria-hidden="true">
        <span>Reihenfolge</span>
        <span>Pause danach</span>
      </div>
      <ol className="sequence-list" aria-label="Ansagen in Abspielreihenfolge">
        {order.map((key, index) => {
          const name = sectionNames[key]
          const enabled = active.includes(key)
          const moving = drag?.from === index
          const custom = pauses[key] !== undefined
          return (
            <li
              key={key}
              className={moving ? 'dragging' : picked === index ? 'picked' : ''}
              style={{ transform: shift(index, drag) }}
            >
              <button
                type="button"
                className="sequence-grip"
                aria-label={name + ' verschieben'}
                aria-pressed={picked === index}
                title="Ziehen oder mit den Pfeiltasten verschieben"
                onPointerDown={(event) => start(event, index)}
                onPointerMove={slide}
                onPointerUp={drop}
                onPointerCancel={cancel}
                onLostPointerCapture={() => {
                  if (pointer.current) cancel()
                }}
                onKeyDown={(event) => keyboard(event, index)}
                onClick={(event) => {
                  if (event.detail === 0) pick(index)
                }}
                onContextMenu={(event) => event.preventDefault()}
              >
                <GripVertical size={19} />
                <span>{name}</span>
              </button>
              {!enabled || key === active.at(-1) ? (
                <span className="sequence-inactive">{enabled ? 'Ende' : 'Aus'}</span>
              ) : (
                <div className={'sequence-delay' + (custom ? ' custom' : '')}>
                  <span aria-hidden="true">
                    {seconds(pauseFor(settings, key))}
                    <ChevronDown size={16} />
                  </span>
                  <select
                    aria-label={'Pause nach ' + name}
                    value={pauses[key] ?? 'auto'}
                    onChange={(event) => setPause(key, event.currentTarget.value)}
                  >
                    <option value="auto">Standard · {seconds(pause)}</option>
                    {pauseOptions.map((value) => (
                      <option key={value} value={value}>
                        {seconds(value)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </li>
          )
        })}
      </ol>
      <small className="sequence-help" role="status">
        {picked !== null
          ? sectionNames[order[picked]] + ' ausgewählt. Tippe auf die Zielposition.'
          : 'Zum Sortieren ziehen oder zwei Zeilen antippen. Rechts stellst du die Pausen ein.'}
      </small>
      <span className="sr-only" aria-live="polite">
        {message}
      </span>
    </>
  )
}
