import { useId, useRef, useState, type KeyboardEvent } from 'react'
import {
  Award,
  ChartSpline,
  ArrowDown,
  Calculator,
  Check,
  ChevronDown,
  ChevronRight,
  History,
  CircleAlert,
  CircleCheck,
  Clock3,
  Crown,
  Pencil,
  Plus,
  RotateCcw,
  Smartphone,
  Trophy,
  Undo2,
} from 'lucide-react'
import { evaluate, roundIssues, type Board, type Round, type RoundIssue } from './game'
import { emptyDraft, modeOf, type Draft, type Match } from './store'
import { Avatar } from './art'
import { Counter, PhaseGuide, phases } from './Rules'
import { Modal } from './ui'
import { useSharing } from './Live'
import { liveScore } from './liveScore'
import { RoundBar } from './TableMode'
import { HostVoice, type HostAnnouncements, VoiceNotice } from './Announce'
import { GameRecap } from './GameRecap'
import { SeatPush, type HostPhones } from './SeatPush'

type Actions = { game: Match; save: (match: Match) => void }
type Progress = {
  unresolved: Set<number>
  ready: boolean
  showAction: () => void
  showIssues: () => void
}
type Inputs = {
  game: Match
  board: Board
  draft: Draft
  change: (draft: Draft) => void
  progress?: Progress
  issues: RoundIssue[]
  inspect?: (index: number) => void
  phones?: HostPhones
}
function asDraft(round: Round): Draft {
  return round.map(({ points, done }) => ({ score: String(points), done }))
}

function useRoundEntry(board: Board, draft: Draft) {
  const [attempted, setAttempted] = useState(false)
  const active = new Set(board.active)
  const round = draft.map(({ done, score }, i) =>
    active.has(i)
      ? { done: done || score === '0', points: score === '' ? NaN : Number(score) }
      : { done: false, points: 0 },
  )
  const issues = roundIssues(board, round)
  const unresolved = new Set(issues.flatMap((issue) => issue.seats))
  function validate() {
    setAttempted(issues.length > 0)
    return issues.length ? null : round
  }
  return {
    validate,
    issues: attempted ? issues : [],
    ready: issues.length === 0,
    unresolved,
    entered: board.active.length - unresolved.size,
    reset: () => setAttempted(false),
  }
}

const pointStates = {
  missing: { icon: Clock3, label: 'Fehlt', description: 'Punkte fehlen' },
  entered: { icon: CircleCheck, label: 'Erfasst', description: 'Punkte erfasst' },
  invalid: { icon: CircleAlert, label: 'Prüfen', description: 'Punkte prüfen' },
}

function EntryOverview({
  game,
  rows,
  progress,
  phones,
  focusPoints,
}: {
  game: Match
  rows: Board['standings']
  progress: Progress
  phones?: HostPhones
  focusPoints: (seat: number) => void
}) {
  return (
    <>
      <div className="entry-overview" role="group" aria-label="Punkteeingaben">
        {rows.map(({ index }) => {
          const name = game.players[index]
          const state =
            game.draft[index].score === ''
              ? 'missing'
              : progress.unresolved.has(index)
                ? 'invalid'
                : 'entered'
          const { icon: Icon, label, description } = pointStates[state]
          const entry = (
            <button
              key={index}
              className={'entry-person ' + state}
              aria-description={description}
              title={'Zum Punktefeld von ' + name}
              onClick={() => focusPoints(index)}
            >
              <strong>{name}</strong>
              <span>
                <Icon size={16} aria-hidden="true" />
                {label}
              </span>
            </button>
          )
          return phones ? (
            <div className="entry-with-phone" key={index}>
              {entry}
              <SeatPush compact phones={phones} name={name} seat={index} />
            </div>
          ) : (
            entry
          )
        })}
      </div>
      <div role="status" aria-atomic="true" className="round-notice">
        {progress.ready ? (
          <button className="round-ready" onClick={progress.showAction} title="Zum Rundenabschluss">
            <CircleCheck size={23} aria-hidden="true" />
            <span>
              <strong>Alle Punkte sind da.</strong> Du kannst die Runde abschließen.
            </span>
            <ArrowDown size={20} aria-hidden="true" />
          </button>
        ) : (
          progress.unresolved.size === 0 && (
            <p className="round-zero">
              <CircleAlert size={20} aria-hidden="true" />
              Für den Rundensieg fehlt noch die 0.
            </p>
          )
        )}
      </div>
    </>
  )
}

function Fields({ game, board, draft, change, issues, inspect, phones, progress }: Inputs) {
  const detailed = !!progress
  const [counter, setCounter] = useState<number | null>(null)
  const [example, setExample] = useState<number | null>(null)
  const alertId = useId()
  const container = useRef<HTMLDivElement>(null)
  const invalid = new Set(issues.flatMap((issue) => issue.seats))
  // Nur die Anzeige sortieren. Eingaben und Geber bleiben an den Sitz gebunden.
  const rows = board.active.map((seat) => board.standings[seat]).sort((a, b) => a.rank - b.rank)
  const hasLeader = rows.some((row) => row.rank > 1)

  function focusPoints(seat?: number) {
    const target = seat === undefined ? 'input[aria-invalid="true"]' : 'input[data-seat="' + seat + '"]'
    const field = container.current?.querySelector<HTMLInputElement>(target)
    field?.focus({ preventScroll: true })
    field?.scrollIntoView({ block: 'center' })
  }
  function advance(event: KeyboardEvent<HTMLInputElement>, position: number) {
    if (!progress || event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    if (event.repeat) return
    if (progress.ready) {
      progress.showAction()
      return
    }

    // In der angezeigten Reihenfolge weitersuchen, auch über das Listenende hinweg.
    for (let step = 1; step < rows.length; step++) {
      const { index } = rows[(position + step) % rows.length]
      if (!progress.unresolved.has(index)) continue
      if (draft[index].score !== '') progress.showIssues()
      focusPoints(index)
      return
    }

    // Nur dieses Feld ist offen oder es fehlt noch der Rundensieg.
    progress.showIssues()
    event.currentTarget.select()
  }
  function edit(index: number, score: string) {
    if (!/^\d{0,3}$/.test(score)) return
    change(draft.map((d, i) => (i === index ? { ...d, score: score.replace(/^0+(?=\d)/, '') } : d)))
  }
  function toggle(index: number) {
    change(
      draft.map((d, i) =>
        i === index ? { score: d.score === '0' ? '' : d.score, done: d.score === '0' ? false : !d.done } : d,
      ),
    )
  }
  return (
    <div ref={container} className={detailed ? 'results' : 'compact-fields'}>
      {progress && (
        <EntryOverview
          game={game}
          rows={rows}
          progress={progress}
          phones={phones}
          focusPoints={focusPoints}
        />
      )}
      {detailed && (
        <div className="score-row row-title">
          <span>Spieler</span>
          <span>Aktuelle Phase</span>
          <span>Ausgelegt</span>
          <span>Restpunkte</span>
          <span>Gesamt</span>
        </div>
      )}
      {rows.map(({ index: i, phase, points, rank, completed }, position) => {
        const name = game.players[i]
        const { score, done } = draft[i]
        const leader = detailed && rank === 1 && hasLeader
        return (
          <div key={i} className={leader ? 'score-row leader' : 'score-row'}>
            {inspect ? (
              <button className="player-name" onClick={() => inspect(i)} title={'Verlauf für ' + name}>
                <span className="player-face">
                  <Avatar face={game.faces[i]} />
                  {leader && <Crown size={18} fill="currentColor" aria-hidden="true" />}
                </span>
                <div>
                  <strong>
                    <span className="sr-only">Verlauf für </span>
                    {name}
                  </strong>
                  {phones?.bySeat.has(i) && (
                    <Smartphone className="seat-phone" size={15} aria-label="Eigene Eingabe freigegeben" />
                  )}
                  <small>
                    <span>{rank}. Platz</span>
                    {board.dealer === i && ' · Gibt Karten'}
                  </small>
                </div>
                <ChevronRight className="muted" size={16} />
              </button>
            ) : (
              <div className="player-name">
                <Avatar face={game.faces[i]} />
                <strong>{name}</strong>
              </div>
            )}
            <button
              className="phase-label"
              onClick={() => setExample(phase)}
              title={'Phase ' + phase + ' anzeigen'}
            >
              <span>{phase}</span>
              <div>
                {phases[phase - 1].title}
                {detailed && (
                  <small>
                    {completed} von {game.rules.target} geschafft
                  </small>
                )}
              </div>
            </button>
            <button
              className="done"
              aria-label={'Phase ausgelegt von ' + name}
              aria-pressed={done || score === '0'}
              onClick={() => toggle(i)}
            >
              <span>
                <Check size={18} strokeWidth={3} />
              </span>
              <b>Ausgelegt</b>
            </button>
            <div className="points">
              <input
                data-seat={i}
                type="text"
                inputMode="numeric"
                enterKeyHint={progress ? (progress.ready ? 'done' : 'next') : undefined}
                onKeyDown={(event) => advance(event, position)}
                placeholder="–"
                value={score}
                maxLength={3}
                aria-label={'Restpunkte für ' + name}
                aria-required="true"
                aria-invalid={invalid.has(i)}
                aria-describedby={invalid.has(i) ? alertId : undefined}
                onFocus={(e) => e.target.select()}
                onChange={(e) => edit(i, e.target.value)}
              />
              <button
                className="icon-btn"
                onClick={() => setCounter(i)}
                aria-label={'Punkterechner für ' + name}
              >
                <Calculator size={19} />
              </button>
            </div>
            {detailed && (
              <div className="total">
                {points}
                <small> Punkte</small>
              </div>
            )}
          </div>
        )
      })}
      {issues.length > 0 && (
        <div className="error score-error" role="alert" id={alertId}>
          <CircleAlert size={22} />
          <div>
            {issues.map(({ message, seats }) => (
              <div key={message}>
                <p>{message}</p>
                {seats.length > 0 && <strong>{seats.map((seat) => game.players[seat]).join(', ')}</strong>}
              </div>
            ))}
            {invalid.size > 0 && <button onClick={() => focusPoints()}>Zur Eingabe</button>}
          </div>
        </div>
      )}
      {example !== null && (
        <PhaseGuide phase={example} target={game.rules.target} close={() => setExample(null)} />
      )}
      {counter !== null && (
        <Counter
          joker={game.rules.joker}
          name={game.players[counter]}
          close={() => setCounter(null)}
          apply={(points) => {
            edit(counter, String(points))
            setCounter(null)
          }}
        />
      )}
    </div>
  )
}

function Edit({ game, save, index, close }: Actions & { index: number; close: () => void }) {
  const [draft, setDraft] = useState(() => asDraft(game.rounds[index]))
  const [error, setError] = useState('')
  const board = evaluate({ ...game, rounds: game.rounds.slice(0, index) })
  const entry = useRoundEntry(board, draft)
  function commit() {
    const round = entry.validate()
    if (!round) return
    const changed = { ...game, rounds: game.rounds.map((r, i) => (i === index ? round : r)) }
    try {
      const current = evaluate(changed)
      if (current.winner !== null || current.active.join() !== evaluate(game).active.join()) {
        changed.draft = emptyDraft(game.players)
      }
    } catch {
      setError('Diese Änderung widerspricht späteren Runden. Korrigiere zuerst die letzte betroffene Runde.')
      return
    }
    save(changed)
    close()
  }
  return (
    <Modal title={'Runde ' + (index + 1) + ' bearbeiten'} close={close}>
      <p className="muted">Die folgenden Runden werden neu berechnet.</p>
      <Fields
        game={game}
        board={board}
        draft={draft}
        issues={entry.issues}
        change={(d) => {
          setDraft(d)
          setError('')
        }}
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="primary w-full mt-4" onClick={commit}>
        Änderungen speichern
      </button>
    </Modal>
  )
}

function Timeline({ game, save, recap }: Actions & { recap?: () => void }) {
  const [index, setIndex] = useState<number | null>(null)
  const [warn, setWarn] = useState(false)
  const rounds = game.rounds
  function undo() {
    const last = rounds.at(-1)!
    save({ ...game, rounds: rounds.slice(0, -1), draft: asDraft(last) })
    setWarn(false)
    window.scrollTo(0, 0)
  }
  return (
    <section className="panel timeline">
      <div className="section-title">
        <h2>
          <History />
          Rundenverlauf
        </h2>
        <button className="text-btn" onClick={() => setWarn(true)}>
          <Undo2 size={18} />
          Rückgängig
        </button>
      </div>
      {recap && (
        <button className="recap-link" onClick={recap}>
          <ChartSpline size={22} /> Partierückblick <ChevronRight size={19} />
        </button>
      )}
      {rounds
        .map((round, i) => {
          const winner = round.findIndex((r) => r.done && !r.points)
          return (
            <details key={i}>
              <summary>
                <b>Runde {i + 1}</b>
                <span>
                  <Trophy size={17} />
                  {game.players[winner]}
                </span>
                <ChevronDown size={18} />
              </summary>
              <div className="details-body">
                {round.map(
                  ({ points, done }, j) =>
                    (done || points > 0) && (
                      <div className="ledger" key={j}>
                        <span>{game.players[j]}</span>
                        <span>
                          {done ? (
                            <>
                              <Check size={17} /> Ausgelegt
                            </>
                          ) : (
                            'Nicht ausgelegt'
                          )}
                        </span>
                        <b>+{points}</b>
                      </div>
                    ),
                )}
                <button className="text-btn" onClick={() => setIndex(i)}>
                  <Pencil size={17} />
                  Runde {i + 1} bearbeiten
                </button>
              </div>
            </details>
          )
        })
        .reverse()}
      {index !== null && <Edit game={game} index={index} save={save} close={() => setIndex(null)} />}
      {warn && (
        <Modal title="Letzte Runde zurücknehmen?" close={() => setWarn(false)}>
          <p className="muted">
            Runde {rounds.length} wird zur Korrektur geöffnet.{' '}
            {game.draft.some((d) => d.done || d.score !== '') &&
              'Deine Eingaben der laufenden Runde werden dabei ersetzt.'}
          </p>
          <div className="split mt-5">
            <button className="secondary" onClick={() => setWarn(false)}>
              Abbrechen
            </button>
            <button className="primary" onClick={undo}>
              Zurücknehmen
            </button>
          </div>
        </Modal>
      )}
    </section>
  )
}

export default function Table({
  visible,
  speech,
  game,
  save,
  another,
  replay,
}: Actions & { visible: boolean; speech: HostAnnouncements; another: () => void; replay: () => void }) {
  const share = useSharing(game, save)
  const board = evaluate(game)
  const { winner, tiebreak } = board
  const entry = useRoundEntry(board, game.draft)
  const [detail, setDetail] = useState<number | null>(null)
  const [recap, setRecap] = useState(false)
  const [celebrate, setCelebrate] = useState(false)
  const finish = useRef<HTMLButtonElement>(null)
  if (!visible) return null
  const { rounds, rules } = game
  function roundWinner(round?: Round) {
    return round && game.players[round.findIndex((r) => r.done && r.points === 0)]
  }
  const lastWinner = roundWinner(rounds.at(-1))
  const score = liveScore(game, board)
  function showAction() {
    finish.current?.focus({ preventScroll: true })
    finish.current?.scrollIntoView({ block: 'center' })
  }
  function commit() {
    const round = entry.validate()
    if (!round) return
    setCelebrate(true)
    const next = { ...game, rounds: [...rounds, round], draft: emptyDraft(game.players) }
    save(next)
    // Direkt im bestätigten Klick, damit auch der Wechsel zum Endstand nur einmal spricht.
    if (speech.automatic) speech.play(speech.announcement(liveScore(next), roundWinner(round)))
    else speech.stop()
    window.scrollTo(0, 0)
  }
  const action = (
    <button className="secondary new-game" aria-label="Neues Spiel" onClick={another}>
      <Plus size={19} />
      <span>Neues Spiel</span>
    </button>
  )
  return (
    <>
      {winner === null ? (
        <>
          <div className="page-title game-heading">
            <div>
              <h1>{tiebreak ? 'Stechen' : 'Runde ' + (rounds.length + 1)}</h1>
              <p>
                {modeOf(rules)}
                {rules.target !== 10 ? ' bis Phase ' + rules.target : ''} · {board.active.length} Spieler ·
                Joker {rules.joker} Pkt.
              </p>
            </div>
            <div className="game-actions">
              {share.controls}
              {action}
            </div>
          </div>
          <RoundBar
            score={score}
            host={{
              speech,
              ready: entry.ready,
              draft: game.draft,
              unresolved: entry.unresolved,
              lastWinner,
              requests: share.requests,
              commit,
              change: (seat, field) =>
                save({
                  ...game,
                  draft: game.draft.map((d, i) =>
                    i === seat
                      ? {
                          score: String(field.score ?? ''),
                          done: field.score === 0 ? d.done : field.done,
                        }
                      : d,
                  ),
                }),
            }}
          />
          {share.requests}
          {tiebreak && (
            <p className="panel mb-4">
              Gleichstand! Nur die punktgleichen Besten spielen Phase {rules.target} erneut. Wer zuerst die
              letzte Karte ablegt, gewinnt.
            </p>
          )}
          <section className="panel live">
            <div className="section-title">
              <h2>
                <Trophy />
                Spielstand
              </h2>
              <span className={entry.ready ? 'entry-status ready' : 'entry-status'} aria-live="polite">
                {entry.entered} von {board.active.length} erfasst
              </span>
            </div>
            {share.reminders}
            <Fields
              game={game}
              board={board}
              progress={{
                unresolved: entry.unresolved,
                ready: entry.ready,
                showAction,
                showIssues: entry.validate,
              }}
              phones={share.phones}
              issues={entry.issues}
              inspect={setDetail}
              draft={game.draft}
              change={(draft) => save({ ...game, draft })}
            />
            <div className="action-row">
              <p className="muted">
                Markiere ausgelegte Phasen. Wer die letzte Karte abgelegt hat, erhält <b>0 Punkte</b> und
                automatisch einen Haken.
              </p>
              <button
                ref={finish}
                className="primary"
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && event.repeat) event.preventDefault()
                }}
                onClick={commit}
              >
                <Check strokeWidth={3} size={20} />
                Runde abschließen
              </button>
            </div>
          </section>
        </>
      ) : (
        <>
          <div className={celebrate ? 'winner celebrate' : 'winner'}>
            {celebrate && (
              <div className="victory-sparks" aria-hidden="true">
                {Array.from({ length: 28 }, (_, i) => (
                  <i
                    className={'c' + (i % 4)}
                    key={i}
                    style={{
                      left: ((i * 37) % 98) + '%',
                      animationDelay: (i % 7) * 90 + 'ms',
                      animationDuration: 1.25 + (i % 5) * 0.13 + 's',
                    }}
                  />
                ))}
              </div>
            )}
            <Trophy size={56} strokeWidth={2} />
            <h1>{game.players[winner]} gewinnt!</h1>
            <p>
              {rules.mode === 'fixed' ? '' : modeOf(rules) + ' · '}
              {rounds.length} {rounds.length === 1 ? 'Runde' : 'Runden'} · {board.standings[winner].points}{' '}
              Punkte
            </p>
            <div className="flex flex-wrap gap-3 justify-center mt-6">
              <HostVoice speech={speech} score={score} lastWinner={lastWinner} />
              {share.controls}
              {action}
              <button className="secondary" onClick={() => setRecap(true)}>
                <ChartSpline size={19} /> Partierückblick
              </button>
              <button className="primary" onClick={replay}>
                <RotateCcw size={19} />
                Revanche
              </button>
            </div>
            <VoiceNotice speech={speech} />
          </div>
          <section className="panel ranking">
            <h2>
              <Award />
              Endstand
            </h2>
            {[...board.standings]
              .sort((a, b) => a.rank - b.rank)
              .map(({ index, points, rank, completed, wins }) => (
                <button
                  className="podium"
                  key={index}
                  title={'Verlauf für ' + game.players[index]}
                  onClick={() => setDetail(index)}
                >
                  <span className="sr-only">Verlauf für Platz </span>
                  <b>{rank}.</b>
                  <Avatar face={game.faces[index]} />
                  <div className="grow">
                    <strong>{game.players[index]}</strong>
                    <small>
                      {completed} von {rules.target} Phasen · {wins}{' '}
                      {wins === 1 ? 'Rundensieg' : 'Rundensiege'}
                    </small>
                  </div>
                  <b>{points} Pkt.</b>
                  <ChevronRight size={17} className="muted" />
                </button>
              ))}
          </section>
        </>
      )}
      {rounds.length > 0 && (
        <Timeline
          game={game}
          recap={winner === null ? () => setRecap(true) : undefined}
          save={(next) => {
            speech.stop()
            entry.reset()
            setCelebrate(false)
            save(next)
          }}
        />
      )}
      {recap && rounds.length > 0 && (
        <Modal title="Partierückblick" close={() => setRecap(false)}>
          <GameRecap game={game} />
        </Modal>
      )}
      {detail !== null && (
        <PlayerDetails
          shared={share.phones?.bySeat.has(detail) ?? false}
          seat={detail}
          board={board}
          game={game}
          save={save}
          close={() => setDetail(null)}
        />
      )}
    </>
  )
}

function PlayerDetails({
  shared,
  game,
  save,
  seat,
  board,
  close,
}: Actions & { shared: boolean; seat: number; board: Board; close: () => void }) {
  const player = game.players[seat]
  const [name, setName] = useState(player)
  const [editing, setEditing] = useState(false)
  const { completed, points, wins, phase } = board.standings[seat]
  const duplicate = game.players.some(
    (n, i) => i !== seat && n.normalize().toLowerCase() === name.trim().normalize().toLowerCase(),
  )
  const { target, mode } = game.rules
  const results = phases.slice(0, target).map(() => ({ attempts: 0, finish: 0 }))
  let step = 0
  game.rounds.forEach((round, i) => {
    if (step >= target) return
    results[step].attempts++
    if (round[seat].done) results[step].finish = i + 1
    if (mode === 'fixed' || round[seat].done) step++
  })
  return (
    <Modal title="Phasenverlauf" close={close}>
      {editing ? (
        <form
          className="rename"
          onSubmit={(e) => {
            e.preventDefault()
            if (!name.trim() || duplicate) return
            save({ ...game, players: game.players.map((n, i) => (i === seat ? name.trim() : n)) })
            setEditing(false)
          }}
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="Neuer Name"
            aria-invalid={duplicate}
            aria-describedby={duplicate ? 'rename-error' : undefined}
            maxLength={32}
          />
          <button type="submit" className="secondary" disabled={!name.trim() || duplicate}>
            Speichern
          </button>
        </form>
      ) : (
        <button
          className="player-name"
          aria-label={player + ' – Name korrigieren'}
          onClick={() => setEditing(true)}
        >
          <Avatar face={game.faces[seat]} />
          <strong>{player}</strong>
          <Pencil size={16} className="muted" />
        </button>
      )}
      {editing && duplicate && (
        <p role="alert" id="rename-error" className="error">
          Dieser Name ist bereits vergeben.
        </p>
      )}
      {editing && shared && (
        <p className="hint">
          Bei einer Namensänderung endet die Handy-Freigabe für diesen Platz. Lass das Handy danach erneut zu.
        </p>
      )}
      <p className="muted my-4">
        {completed} von {target} Phasen · {points} Punkte · {wins} {wins === 1 ? 'Rundensieg' : 'Rundensiege'}
      </p>
      {results.map(({ finish, attempts }, i) => {
        const current = board.winner === null && board.active.includes(seat) && i + 1 === phase
        return (
          <div key={i} className="personal-row">
            <div className="phase-label">
              <span>{i + 1}</span>
              <div>
                {phases[i].title}
                {attempts > 1 && <small>{attempts} Versuche</small>}
              </div>
            </div>
            {finish ? (
              <b>
                <Check size={16} />
                Runde {finish}
              </b>
            ) : (
              <small>{current ? 'Aktuell' : attempts ? 'Verpasst' : 'Offen'}</small>
            )}
          </div>
        )
      })}
      {board.tiebreak && board.active.includes(seat) && (
        <p className="hint">Stechen um den Sieg in Phase {target}</p>
      )}
    </Modal>
  )
}
