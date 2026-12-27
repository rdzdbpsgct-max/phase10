import { useEffect, useRef, useState, type RefObject } from 'react'
import {
  ArrowDown,
  BellRing,
  Calculator,
  Check,
  ChevronRight,
  CircleCheck,
  Send,
  Smartphone,
  Trophy,
  UserRoundPlus,
  X,
} from 'lucide-react'
import { Avatar } from './art'
import { IPhonePushHelp } from './JoinLink'
import { Counter, Example, PhaseGuide, phases } from './Rules'
import { Modal } from './ui'
import { entryError } from './liveEntry'
import type { LiveRow, LiveScore } from './liveScore'
import type { PlayerAccess, PlayerRequest } from './liveSeats'

type Props = {
  score: LiveScore
  access: PlayerAccess
  submit: (request: PlayerRequest) => boolean
}

export function PlayerPanel(props: Props) {
  const { score, access, submit } = props
  const { assignment, taken, reminder } = access
  const [choosing, setChoosing] = useState(false)
  const [dismissed, setDismissed] = useState<number>()
  const pointsRef = useRef<HTMLInputElement>(null)
  const lastPulse = useRef<number>(undefined)
  useEffect(() => {
    if (reminder === undefined || reminder === lastPulse.current) return
    lastPulse.current = reminder
    if (!document.hidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      navigator.vibrate?.(150)
  }, [reminder])
  const me = score.rows.find((r) => r.index === assignment?.seat)
  if (!assignment || !me)
    return (
      <>
        <section className="join-offer">
          <div>
            <strong>Selbst eintragen</strong>
            <small>Wähle deinen Namen und lass dir deinen Platz freigeben.</small>
          </div>
          <button className="primary" onClick={() => setChoosing(true)}>
            <UserRoundPlus size={19} />
            Mitspielen
          </button>
        </section>
        {!assignment && <IPhonePushHelp />}
        {access.error && (
          <p role="alert" className="error">
            {access.error}
          </p>
        )}
        {choosing && (
          <Modal title="Wer bist du?" close={() => setChoosing(false)}>
            <p className="muted mb-3">
              Wähle deinen Platz. Der Spielleiter bestätigt deine Anfrage am Spieltisch.
            </p>
            {[...score.rows]
              .sort((a, b) => a.index - b.index)
              .map((row) => {
                const occupied = taken.includes(row.index)
                return (
                  <button
                    key={row.index}
                    className="pick-seat"
                    disabled={occupied || !row.active}
                    aria-label={'Als ' + row.name + ' mitspielen'}
                    onClick={() => {
                      submit({ action: 'request', seat: row.index })
                      setChoosing(false)
                    }}
                  >
                    <Avatar face={row.face} />
                    <strong>{row.name}</strong>
                    {occupied ? (
                      <small>Belegt</small>
                    ) : !row.active ? (
                      <small>Ausgeschieden</small>
                    ) : (
                      <ChevronRight size={20} />
                    )}
                  </button>
                )
              })}
          </Modal>
        )}
      </>
    )
  if (!assignment.approved)
    return (
      <section className="join-wait">
        <div>
          <strong>{me.name} · Anfrage gesendet</strong>
          <small>Zeige dem Spielleiter diese Nummer und warte auf die Bestätigung.</small>
        </div>
        <b className="pair-code">{assignment.code}</b>
        <button className="text-btn" onClick={() => submit({ action: 'release' })}>
          Anfrage zurückziehen
        </button>
      </section>
    )
  if (!me.active)
    return (
      <section className="join-offer">
        <div>
          <strong>{me.name}</strong>
          <small>Du schaust beim Stechen zu.</small>
        </div>
        <button className="text-btn" onClick={() => submit({ action: 'release' })}>
          Platz freigeben
        </button>
      </section>
    )
  // Nur die eigene Version erneuert das Formular. Fremde Eingaben lassen den Entwurf unangetastet.
  return (
    <>
      {reminder !== undefined && reminder !== dismissed && (
        <div className="points-reminder" key={reminder} role="alert">
          <BellRing size={24} aria-hidden="true" />
          <div>
            <strong>Bitte trage deine Punkte ein.</strong>
            <small>Erinnerung vom Spielleiter · Runde {score.round}</small>
            <button
              className="text-btn"
              onClick={() => {
                setDismissed(reminder)
                pointsRef.current?.focus({ preventScroll: true })
                pointsRef.current?.scrollIntoView({ block: 'center' })
              }}
            >
              Zum Punktefeld <ArrowDown size={16} aria-hidden="true" />
            </button>
          </div>
          <button
            className="icon-btn"
            aria-label="Erinnerung ausblenden"
            onClick={() => setDismissed(reminder)}
          >
            <X size={20} />
          </button>
        </div>
      )}
      <EntryForm key={access.version} {...props} row={me} pointsRef={pointsRef} />
    </>
  )
}

function EntryForm({
  score,
  access,
  submit,
  row,
  pointsRef,
}: Props & { row: LiveRow; pointsRef: RefObject<HTMLInputElement | null> }) {
  const [points, setPoints] = useState(String(row.score ?? ''))
  const [done, setDone] = useState(row.done && row.score !== 0)
  const [counter, setCounter] = useState(false)
  const [guide, setGuide] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const [sent, setSent] = useState(false)
  const [offline, setOffline] = useState(false)
  const entry = { score: points === '' ? null : Number(points), done: done || points === '0' }
  const dirty = entry.score !== row.score || entry.done !== row.done
  const issue = entryError(score, row.index, entry)
  const error = offline
    ? 'Verbindung unterbrochen. Versuche es erneut.'
    : (attempted || points === '0') && issue
      ? issue
      : sent || !dirty
        ? access.error
        : null
  const pending = sent && !error
  function edit(value: string) {
    if (!/^\d{0,3}$/.test(value)) return
    setPoints(value.replace(/^0+(?=\d)/, ''))
    setAttempted(false)
    setSent(false)
  }
  function send() {
    setAttempted(true)
    if (issue || !dirty || pending) return
    const accepted = submit({ action: 'entry', version: access.version, entry })
    setSent(accepted)
    setOffline(!accepted)
  }
  const { name, phase } = row
  return (
    <section className="panel my-entry" aria-label="Dein Eintrag">
      <div className="my-heading">
        <div className="seat-name">
          <Avatar face={row.face} />
          <div>
            <strong>{name}</strong>
            <small>
              Phase {phase} · {phases[phase - 1].title}
            </small>
          </div>
        </div>
        <button className="text-btn" onClick={() => submit({ action: 'release' })}>
          Nur zuschauen
        </button>
      </div>
      <div className="my-goal">
        <button
          className="goal-example"
          aria-label={'Phase ' + phase + ' erklären'}
          onClick={() => setGuide(true)}
        >
          <Example phase={phase} />
          <ChevronRight size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="text-btn"
          aria-label="Hand leer, 0 Punkte"
          disabled={pending}
          aria-pressed={points === '0'}
          onClick={() => edit(points === '0' ? '' : '0')}
        >
          <Trophy size={17} /> Hand leer
        </button>
      </div>
      {guide && <PhaseGuide phase={phase} target={score.rules.target} close={() => setGuide(false)} />}
      <div className="my-inputs">
        <div>
          <small>Restpunkte</small>
          <div className="points">
            <input
              ref={pointsRef}
              type="text"
              inputMode="numeric"
              placeholder="–"
              value={points}
              maxLength={3}
              aria-label={'Restpunkte für ' + name}
              aria-invalid={!!error}
              disabled={pending}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') send()
              }}
              onChange={(e) => edit(e.target.value)}
            />
            <button
              className="icon-btn"
              disabled={pending}
              aria-label={'Punkterechner für ' + name}
              onClick={() => setCounter(true)}
            >
              <Calculator size={19} />
            </button>
          </div>
        </div>
        <button
          className="done"
          aria-label={'Phase ausgelegt von ' + name}
          aria-pressed={entry.done}
          disabled={pending}
          onClick={() => {
            if (points === '0') edit('')
            setDone(!entry.done)
            setSent(false)
          }}
        >
          <span>
            <Check size={18} strokeWidth={3} />
          </span>
          <b>Ausgelegt</b>
        </button>
        <button className="primary" disabled={!dirty || pending} onClick={send}>
          <Send size={18} />
          {pending ? 'Wird gesendet …' : 'Eintrag senden'}
        </button>
      </div>
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : (
        <small className={'entry-message' + (!dirty && access.saved ? ' confirmed' : '')} aria-live="polite">
          {!dirty && access.saved ? (
            <>
              <CircleCheck size={16} />
              {access.reminder && row.done
                ? 'Phase am Spieltisch erfasst.'
                : 'Eintrag am Spieltisch angekommen.'}
            </>
          ) : (
            <>
              <Smartphone size={16} />
              Bei 0 Punkten setzt die App den Haken. Der Spielleiter schließt die Runde ab.
            </>
          )}
        </small>
      )}
      {counter && (
        <Counter
          joker={score.rules.joker}
          name={name}
          close={() => setCounter(false)}
          apply={(n) => {
            edit(String(n))
            setCounter(false)
          }}
        />
      )}
    </section>
  )
}
