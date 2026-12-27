import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowRight, Check, ChevronRight, Crown, Expand, Pencil, Monitor, Trophy, X } from 'lucide-react'
import { Avatar } from './art'
import { Example, PhaseGuide, phases } from './Rules'
import { QuickScore, type Scoring } from './QuickScore'
import { deal } from './tableOrder'
import type { LiveRow, LiveScore } from './liveScore'
import { useScreenAwake, type ScreenMode } from './useScreenAwake'
import { GuestVoice, HostVoice, VoiceNotice, type HostAnnouncements } from './Announce'
import './tableMode.css'

type Host = Scoring & {
  ready: boolean
  commit: () => void
  requests: ReactNode
  lastWinner?: string
  speech: HostAnnouncements
}
type Props = { score: LiveScore; host?: Host; me?: number | null; reminder?: number }

function Turn({ rows }: { rows: LiveRow[] }) {
  const { dealer, first } = deal(rows)
  return (
    <div className="deal-line">
      <div>
        <Avatar face={dealer.face} size={34} />
        <span>
          {dealer.name}
          <small>gibt</small>
        </span>
      </div>
      <ArrowRight size={19} aria-hidden="true" />
      <div>
        <Avatar face={first.face} size={34} />
        <span>
          {first.name}
          <small>beginnt</small>
        </span>
      </div>
    </div>
  )
}

export function RoundBar(props: Props) {
  const [open, setOpen] = useState(false)
  const { score, host } = props
  return (
    <>
      <div className="turn-strip" aria-hidden={open || undefined}>
        <Turn rows={score.rows} />
        {host?.lastWinner && (
          <span className="last-hand">
            <Trophy size={17} />
            {host.lastWinner} gewinnt Runde {score.round - 1}
          </span>
        )}
        {host && <HostVoice speech={host.speech} score={score} lastWinner={host.lastWinner} />}
        <button className="secondary" onClick={() => setOpen(true)}>
          <Expand size={18} />
          Tischmodus
        </button>
        {host && <VoiceNotice speech={host.speech} />}
      </div>
      {open && (
        <TableScreen
          {...props}
          close={() => {
            if (host && !host.speech.automatic) host.speech.stop()
            setOpen(false)
          }}
        />
      )}
    </>
  )
}

function TableScreen({ score, host, me, reminder, close }: Props & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [awake, setAwake] = useState<ScreenMode>('off')
  const rows = score.rows.filter((row) => row.active)
  useScreenAwake(awake === 'on', setAwake)
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    element.querySelector('h2')?.focus({ preventScroll: true })
    return () => element.close()
  }, [])
  const title = score.tiebreak ? 'Stechen' : 'Runde ' + score.round
  const playing = me != null && rows.some((row) => row.index === me)
  return (
    <dialog
      ref={dialog}
      className="table-mode"
      aria-label="Tischmodus"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="table-screen">
        <div className="table-top">
          <h2 aria-live="polite" tabIndex={-1}>
            <span className="deal-fan" aria-hidden="true">
              <i />
              <i />
              <i>10</i>
            </span>
            {title}
          </h2>
          <div className="tools">
            {host ? (
              <HostVoice speech={host.speech} score={score} lastWinner={host.lastWinner} />
            ) : (
              <GuestVoice key={score.round} score={score} />
            )}
            {navigator.wakeLock && (
              <button
                className="icon-btn"
                aria-label="Bildschirm anlassen"
                title="Bildschirm anlassen"
                aria-pressed={awake === 'on'}
                onClick={() => setAwake(awake === 'on' ? 'off' : 'on')}
              >
                <Monitor size={21} />
                <span>Wach halten</span>
              </button>
            )}
            <button className="icon-btn" onClick={close} aria-label="Tischmodus schließen">
              <X size={24} />
            </button>
          </div>
          <div className="table-deal">
            <Turn rows={score.rows} />
            <span>Je 10 Karten</span>
          </div>
        </div>
        <div className="table-scroll" key={'cards-' + score.round}>
          {host && <VoiceNotice speech={host.speech} />}
          {awake === 'blocked' && (
            <p role="alert" className="error">
              Dein Gerät kann den Bildschirm gerade nicht wach halten.
            </p>
          )}
          {host?.requests}
          <div className="race-grid" data-count={Math.min(rows.length, 5)}>
            {rows.map((row, position) => (
              <ScoreCard
                key={row.index}
                row={row}
                score={score}
                host={host}
                me={row.index === me}
                position={position}
                leading={row.rank === 1 && rows.some((r) => r.rank !== 1)}
              />
            ))}
          </div>
        </div>
        {host ? (
          <ScoreActions key={'actions-' + score.round} host={host} score={score} count={rows.length} />
        ) : (
          <div className="table-bottom">
            <small aria-live="polite">
              {playing && reminder !== undefined
                ? 'Bitte trage deine Punkte ein.'
                : 'Live · ' + (playing ? 'Du spielst mit' : 'Nur Ansicht')}
            </small>
            <button className={playing ? 'primary' : 'secondary'} onClick={close}>
              {playing ? 'Mein Eintrag' : 'Zurück'}
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </div>
    </dialog>
  )
}

function ScoreActions({ host, score, count }: { host: Host; score: LiveScore; count: number }) {
  const [open, setOpen] = useState(false)
  const { ready, unresolved } = host
  const entered = count - unresolved.size
  return (
    <div className="table-bottom">
      <div aria-live="polite">
        {host.lastWinner && (
          <span className="last-hand">
            <Trophy size={16} />
            Runde {score.round - 1} an {host.lastWinner}
          </span>
        )}
        <strong className={ready ? 'complete' : ''}>
          {ready
            ? 'Alle Punkte sind da'
            : entered === count
              ? 'Die 0 fehlt'
              : entered + ' von ' + count + ' erfasst'}
        </strong>
      </div>
      {ready ? (
        <button className="primary" onClick={host.commit}>
          <Check size={19} strokeWidth={3} />
          Runde abschließen
        </button>
      ) : (
        <button className="primary" onClick={() => setOpen(true)}>
          {entered ? 'Weiter werten' : 'Runde werten'}
          <ArrowRight size={19} />
        </button>
      )}
      {open && <QuickScore score={score} {...host} close={() => setOpen(false)} />}
    </div>
  )
}

function ScoreCard({
  row,
  score,
  host,
  me,
  position,
  leading,
}: {
  row: LiveRow
  score: LiveScore
  host?: Host
  me: boolean
  position: number
  leading: boolean
}) {
  const [edit, setEdit] = useState(false)
  const [guide, setGuide] = useState(false)
  const { name, phase, index, done, score: points } = row
  const invalid = points !== null && host?.unresolved.has(index)
  const pointsText = invalid
    ? 'Prüfen'
    : points === 0
      ? 'Hand leer'
      : points === null
        ? 'Eintragen'
        : '+' + points + ' Pkt.'
  const track = score.rules.mode === 'classic' ? row.completed : Math.min(score.round - 1, score.rules.target)
  const progress = score.rules.mode === 'classic' ? 'Phasen geschafft' : 'Runden gespielt'
  return (
    <section
      className={'race-card' + (leading ? ' race-lead' : '')}
      aria-label={'Spielstand für ' + name}
      style={{ '--deal-delay': Math.min(5, position) * 55 + 'ms' } as CSSProperties}
    >
      <div className="race-name">
        <Avatar face={row.face} size={48} />
        <div>
          <strong>
            {name}
            {me && <b className="my-seat">Du</b>}
          </strong>
          <small>
            {leading && <Crown size={16} fill="currentColor" />}
            {row.rank}. Platz
          </small>
        </div>
        <b>
          {row.points} <span>Pkt.</span>
        </b>
      </div>
      <div
        className="race-progress"
        role="img"
        aria-label={track + ' von ' + score.rules.target + ' ' + progress}
      >
        {Array.from({ length: score.rules.target }, (_, i) => (
          <i key={i} className={i < track ? 'past' : i + 1 === phase ? 'current' : ''} />
        ))}
      </div>
      <div className="race-goal">
        <h3>
          <span>Phase {phase}</span> {phases[phase - 1].title}
        </h3>
        <button
          className="goal-example"
          aria-label={'Phase ' + phase + ' für ' + name + ' erklären'}
          onClick={() => setGuide(true)}
        >
          <Example phase={phase} />
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
      {guide && <PhaseGuide phase={phase} target={score.rules.target} close={() => setGuide(false)} />}
      {host ? (
        <div className="race-controls">
          <button
            aria-pressed={done}
            aria-label={'Phase ausgelegt von ' + name}
            onClick={() => host.change(index, { score: points === 0 ? null : points, done: !done })}
          >
            <span>
              <Check size={16} strokeWidth={3} />
            </span>
            Ausgelegt
          </button>
          <button
            aria-label={'Wertung für ' + name}
            onClick={() => setEdit(true)}
            className={invalid ? 'invalid' : points === 0 ? 'empty-hand' : ''}
          >
            {points === 0 && !invalid ? <Trophy size={17} /> : <Pencil size={16} />}
            {pointsText}
          </button>
          {edit && <QuickScore score={score} {...host} edit={index} close={() => setEdit(false)} />}
        </div>
      ) : (
        <div className="race-view">
          <span>
            {done ? (
              <>
                <Check size={18} />
                Ausgelegt
              </>
            ) : (
              'Noch offen'
            )}
          </span>
          {points !== null && <strong>{pointsText}</strong>}
        </div>
      )}
    </section>
  )
}
