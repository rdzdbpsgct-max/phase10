import { useRef, useState, type PointerEvent } from 'react'
import {
  Users,
  History,
  Layers,
  Dices,
  Shuffle,
  Plus,
  X,
  Play,
  GripVertical,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  ArrowUp,
  ArrowDown,
  Check,
} from 'lucide-react'
import { Avatar, CardFan, faceCount, ModeArt } from './art'
import { Joker, Modal, Radio } from './ui'
import { asSetup, id, namesOf, type Match, type Setup, type Seat } from './store'
import { Groups } from './Archive'
import './setup-night.css'

type Props = {
  setup: Setup
  games: Match[]
  saved: boolean
  change: (setup: Setup) => void
  begin: () => void
}
const modes = [
  ['classic', 'Klassisch', 'Alle 10 Phasen der Reihe nach'],
  ['short', 'Kurzspiel', 'Spielt bis zu eurer Wunschphase'],
  ['fixed', '10 Runden', 'Pro Runde eine neue Phase'],
] as const

export default function NewGame({ setup, games, saved, change, begin }: Props) {
  const [groups, setGroups] = useState(false)
  const { seats, dealer, rules } = setup
  const [avatar, setAvatar] = useState<number | null>(null)
  const [more, setMore] = useState(false)
  const [drag, setDrag] = useState<{ start: number; end: number } | null>(null)
  const [mix, setMix] = useState(0)
  const [draw, setDraw] = useState(0)
  const target = useRef(rules.target === 10 ? 5 : rules.target)
  const list = useRef<HTMLDivElement>(null)
  const choices = useRef<HTMLElement>(null)
  const names = namesOf(seats)
  const starter = (dealer + 1) % seats.length
  const keys = names.map((name) => name.normalize().toLowerCase())
  const duplicate = new Set(keys).size !== names.length
  const mode = rules.mode === 'fixed' ? 'fixed' : rules.target === 10 ? 'classic' : 'short'

  function update(i: number, pl: Partial<Seat>) {
    change({ ...setup, seats: seats.map((s, j) => (i === j ? { ...s, ...pl } : s)) })
  }

  function order(next: Seat[]) {
    const newDealer = next.indexOf(seats[dealer])
    change({ ...setup, seats: next, dealer: newDealer < 0 ? 0 : newDealer })
  }

  function drawDealer() {
    change({ ...setup, dealer: Math.floor(Math.random() * seats.length) })
    setDraw((n) => n + 1)
  }

  function shuffle() {
    const next = [...seats]
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const prev = next[i]
      next[i] = next[j]
      next[j] = prev
    }
    if (next.every((s, i) => s === seats[i])) next.push(next.shift()!)
    // Beim Mischen bleiben auch automatisch vergebene Namen an ihrem Avatar.
    change({
      ...setup,
      dealer: next.indexOf(seats[dealer]),
      seats: next.map((s) => ({ ...s, name: names[seats.indexOf(s)] })),
    })
    setMix(mix + 1)
  }

  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= seats.length) return
    const next = [...seats]
    next.splice(to, 0, ...next.splice(from, 1))
    change({
      ...setup,
      dealer: next.indexOf(seats[dealer]),
      seats: next.map((s) => ({ ...s, name: names[seats.indexOf(s)] })),
    })
  }

  function pointerMove(e: PointerEvent<HTMLButtonElement>) {
    if (!drag) return
    const row = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-seat]')
    if (row) setDrag({ ...drag, end: Number(row.dataset.seat) })
  }

  function add() {
    const face =
      Array.from({ length: faceCount }, (_, i) => i).find((i) => seats.every((s) => s.face !== i)) ??
      seats.length % faceCount
    let n = seats.length + 1
    while (keys.includes('spieler ' + n)) n++
    order([...seats, { id: id(), face, name: n === seats.length + 1 ? '' : 'Spieler ' + n }])
    requestAnimationFrame(() => list.current?.querySelectorAll('input')[seats.length]?.focus())
  }

  return (
    <>
      <div className="hero">
        <div className="hero-copy">
          <h1>Neues Spiel</h1>
          <p>Wer spielt heute mit?</p>
        </div>
        <CardFan />
      </div>
      <form
        className="setup-grid"
        onSubmit={(e) => {
          e.preventDefault()
          if (!duplicate) begin()
        }}
      >
        <section className="panel players">
          <div className="section-title">
            <h2>
              <Users />
              Spieler <span className="badge">{seats.length}</span>
            </h2>
            <div className="seating-actions">
              <button type="button" className="text-btn draw-dealer" onClick={drawDealer}>
                <Dices key={draw} size={19} className={draw ? 'rolled' : undefined} />
                Geber auslosen
              </button>
              <button
                type="button"
                className="text-btn shuffle"
                onClick={shuffle}
                aria-label="Mischen"
                title="Sitzreihenfolge mischen"
              >
                <Shuffle size={18} /> <span>Mischen</span>
              </button>
            </div>
          </div>
          {games.length > 0 && (
            <button
              type="button"
              className="reuse-group"
              aria-haspopup="dialog"
              onClick={() => setGroups(true)}
            >
              <History size={18} aria-hidden="true" /> Spielgruppe übernehmen
            </button>
          )}
          <div className="sr-only" aria-live="polite" aria-atomic="true">
            <span key={draw}>
              Platz {dealer + 1} gibt Karten. Platz {starter + 1} fängt an.
            </span>
          </div>
          <div className="player-list" ref={list}>
            {seats.map(({ id, name, face }, i) => (
              <div
                key={id}
                data-seat={i}
                className={'player' + (drag?.start === i ? ' moving' : drag?.end === i ? ' target' : '')}
              >
                <button
                  type="button"
                  className="grip"
                  aria-label={names[i] + ' verschieben'}
                  title="Ziehen oder mit Pfeiltasten verschieben"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId)
                    setDrag({ start: i, end: i })
                  }}
                  onPointerMove={pointerMove}
                  onPointerCancel={() => setDrag(null)}
                  onPointerUp={() => {
                    if (drag && drag.start !== drag.end) move(drag.start, drag.end)
                    setDrag(null)
                  }}
                  onKeyDown={(e) => {
                    if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
                      e.preventDefault()
                      move(i, i + (e.key === 'ArrowUp' ? -1 : 1))
                    }
                  }}
                  onClick={(e) => {
                    if (e.detail === 0) setAvatar(i)
                  }}
                >
                  <GripVertical size={18} />
                </button>
                <button
                  type="button"
                  key={mix}
                  className="face-btn"
                  aria-label={'Avatar für ' + names[i] + ' ändern'}
                  onClick={() => setAvatar(i)}
                >
                  <Avatar face={face} />
                </button>
                <div className="seat-entry">
                  <input
                    aria-label={'Name Spieler ' + (i + 1)}
                    aria-describedby={i === dealer || i === starter ? 'seat-role-' + i : undefined}
                    placeholder={'Spieler ' + (i + 1)}
                    value={name}
                    onChange={(e) => update(i, { name: e.target.value })}
                    maxLength={32}
                    autoComplete="off"
                    enterKeyHint={i + 1 < seats.length ? 'next' : 'done'}
                    autoCapitalize="words"
                    onFocus={(e) => e.target.select()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        const inputs = list.current!.querySelectorAll('input')
                        if (i + 1 < inputs.length) inputs[i + 1].focus()
                        else e.currentTarget.blur()
                      }
                    }}
                  />
                  {(i === dealer || i === starter) && (
                    <span id={'seat-role-' + i} className={i === dealer ? 'seat-dealer' : 'seat-starter'}>
                      {i === dealer ? 'Gibt Karten' : 'Fängt an'}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="icon-btn dealer-choice"
                  aria-label={names[i] + ' als ersten Geber wählen'}
                  aria-pressed={i === dealer}
                  title="Als ersten Geber wählen"
                  onClick={() => change({ ...setup, dealer: i })}
                >
                  <span key={i === dealer ? draw : 0}>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      width="22"
                      height="22"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                    >
                      <path d="M7.5 20.5a2 2 0 0 1-2.4-1.4L1.8 6.8a2 2 0 0 1 1.4-2.5L10 2.5" />
                      <g transform="rotate(10 15 13)">
                        <rect x="9" y="5" width="12" height="16" rx="2.2" />
                        <path d="m15 9 2.9 4-2.9 4-2.9-4Z" fill="currentColor" stroke="none" />
                      </g>
                    </svg>
                  </span>
                </button>
                <button
                  type="button"
                  className="icon-btn remove"
                  disabled={seats.length === 2}
                  aria-label={names[i] + ' entfernen'}
                  onClick={() => order(seats.filter((_, j) => i !== j))}
                >
                  <X size={20} />
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="add-btn" onClick={add}>
            <Plus size={21} />
            Spieler hinzufügen
          </button>
          {duplicate && (
            <p className="error" role="alert">
              Bitte verwendet unterschiedliche Namen.
            </p>
          )}
          {seats.length > 6 && (
            <p className="hint">
              Ein Kartenspiel ist für 2 bis 6 Personen gedacht. Legt für größere Runden zusätzliche Karten
              bereit.
            </p>
          )}
        </section>
        <section ref={choices} className="panel modes">
          <div className="section-title">
            <h2>
              <Layers />
              Spielmodus
            </h2>
          </div>
          <div className="mode-list">
            {modes.map(([value, title, description]) => (
              <button
                type="button"
                key={value}
                className="mode"
                aria-pressed={mode === value}
                onClick={() =>
                  change({
                    ...setup,
                    rules: {
                      ...rules,
                      mode: value === 'fixed' ? 'fixed' : 'classic',
                      target: value === 'short' ? target.current : 10,
                    },
                  })
                }
              >
                <ModeArt mode={value} />
                <span>
                  <strong>{title}</strong>
                  <small>{description}</small>
                </span>
                <Radio active={mode === value} />
              </button>
            ))}
          </div>
          {mode === 'short' && (
            <label className="option">
              Zielphase
              <select
                value={rules.target}
                onChange={(e) => {
                  target.current = Number(e.target.value)
                  change({ ...setup, rules: { ...rules, target: target.current } })
                }}
              >
                {Array.from({ length: 9 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    Phase {i + 1}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            className="text-btn settings-link"
            aria-expanded={more}
            onClick={() => setMore(!more)}
          >
            Weitere Optionen {more ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>
          {more && (
            <div className="more-options">
              <label className="option">
                Erster Geber
                <select value={dealer} onChange={(e) => change({ ...setup, dealer: Number(e.target.value) })}>
                  {names.map((n, i) => (
                    <option key={i} value={i}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <Joker
                value={rules.joker}
                change={(joker) => change({ ...setup, rules: { ...rules, joker } })}
              />
            </div>
          )}
          <button className="primary start" type="submit" disabled={duplicate}>
            <Play size={21} fill="currentColor" />
            Spiel starten
          </button>
        </section>
        <div className="start-dock">
          <button
            type="button"
            className="text-btn"
            title="Spielmodus ändern"
            onClick={() => choices.current?.scrollIntoView({ block: 'center' })}
          >
            <span>
              <small>Spielmodus</small>
              {mode === 'short' ? 'Bis Phase ' + rules.target : mode === 'fixed' ? '10 Runden' : 'Klassisch'}
            </span>
            <ChevronDown size={18} />
          </button>
          <button className="primary" type="submit" disabled={duplicate}>
            <Play size={18} fill="currentColor" />
            Spiel starten
          </button>
        </div>
      </form>
      {saved && (
        <div className="storage-note">
          <ShieldCheck size={17} />
          Spielstände werden auf diesem Gerät gespeichert
        </div>
      )}
      {groups && (
        <Groups
          games={games}
          close={() => setGroups(false)}
          pick={(game) => {
            const next = asSetup(game)
            target.current = next.rules.target === 10 ? 5 : next.rules.target
            change(next)
            setGroups(false)
            setMix(mix + 1)
            requestAnimationFrame(() => list.current?.scrollIntoView({ block: 'nearest' }))
          }}
        />
      )}
      {avatar !== null && (
        <Modal title="Spieler anpassen" close={() => setAvatar(null)}>
          <p className="muted break-words">{names[avatar]}</p>
          <div className="avatars">
            {Array.from({ length: faceCount }, (_, face) => (
              <button
                type="button"
                key={face}
                aria-label={'Avatar ' + (face + 1)}
                aria-pressed={face === seats[avatar].face}
                onClick={() => {
                  update(avatar, { face })
                  setAvatar(null)
                }}
              >
                <Avatar face={face} size={50} />
              </button>
            ))}
          </div>
          <div className="split">
            <button
              type="button"
              className="secondary"
              disabled={!avatar}
              onClick={() => {
                move(avatar, avatar - 1)
                setAvatar(avatar - 1)
              }}
            >
              <ArrowUp />
              Nach oben
            </button>
            <button
              type="button"
              className="secondary"
              disabled={avatar === seats.length - 1}
              onClick={() => {
                move(avatar, avatar + 1)
                setAvatar(avatar + 1)
              }}
            >
              <ArrowDown />
              Nach unten
            </button>
          </div>
          <button
            type="button"
            className="secondary w-full mt-2"
            onClick={() => {
              change({ ...setup, dealer: avatar })
              setAvatar(null)
            }}
          >
            {avatar === dealer && <Check />}Als ersten Geber wählen
          </button>
        </Modal>
      )}
    </>
  )
}
