import { useState } from 'react'
import { ArrowRight, Calculator, Check, ChevronRight, Trophy } from 'lucide-react'
import { Avatar } from './art'
import { Counter, phases } from './Rules'
import { Modal } from './ui'
import { entryError, type PlayerEntry } from './liveEntry'
import type { LiveRow, LiveScore } from './liveScore'
import type { Draft } from './store'
import { clockwise, nextMissing } from './tableOrder'

export type Scoring = {
  unresolved: Set<number>
  draft: Draft
  change: (seat: number, entry: PlayerEntry) => void
}

type Props = Scoring & { score: LiveScore; close: () => void; edit?: number }

export function QuickScore({ score, close, edit, unresolved, change, draft }: Props) {
  const { rows } = score
  const winner = rows.find((row) => row.active && row.score === 0)
  // Bei doppelten Nullen genügt es, alle bis auf eine zu korrigieren.
  const pending = new Set(unresolved)
  if (winner) pending.delete(winner.index)
  const [seat, setSeat] = useState(() => edit ?? (winner && nextMissing(rows, winner.index, pending)?.index))
  const row = rows.find((r) => r.index === seat && r.active)
  const next = edit === undefined && row ? nextMissing(rows, row.index, pending) : undefined

  function advance(from: number) {
    const next = edit === undefined && nextMissing(rows, from, pending)
    if (next) setSeat(next.index)
    else close()
  }

  if (row)
    return (
      <ScoreSheet
        key={row.index}
        row={row}
        marked={draft[row.index].done}
        score={score}
        next={next}
        close={close}
        save={(entry) => {
          change(row.index, entry)
          advance(row.index)
        }}
      />
    )

  if (winner)
    return (
      <Modal title="Rundensieg eingetragen" close={close}>
        <p className="muted">{winner.name} hat bereits 0 Punkte gemeldet.</p>
        <button className="primary w-full mt-4" onClick={() => advance(winner.index)}>
          Weiter <ArrowRight size={18} />
        </button>
      </Modal>
    )

  return (
    <Modal title="Wer hat die Hand leer?" close={close}>
      <p className="muted mb-3">
        Die Person bekommt 0 Punkte und den Haken für ihre Phase. Danach geht es reihum.
      </p>
      {clockwise(rows, -1).map((player) => (
        <button
          className="pick-seat quick-winner"
          key={player.index}
          aria-label={player.name + (player.score === null ? ' hat die Hand leer' : ' korrigieren')}
          onClick={() => {
            if (player.score !== null) {
              setSeat(player.index)
              return
            }
            change(player.index, { score: 0, done: true })
            advance(player.index)
          }}
        >
          <Avatar face={player.face} />
          <strong>{player.name}</strong>
          {player.score !== null && <small>{player.score} Pkt. · Ändern</small>}
          <ChevronRight size={18} />
        </button>
      ))}
    </Modal>
  )
}

function ScoreSheet({
  row,
  marked,
  score,
  next,
  save,
  close,
}: {
  row: LiveRow
  marked: boolean
  score: LiveScore
  next?: LiveRow
  save: (entry: PlayerEntry) => void
  close: () => void
}) {
  const [original] = useState(row)
  const [points, setPoints] = useState(String(row.score ?? ''))
  const [laid, setLaid] = useState(marked)
  const [counter, setCounter] = useState(false)
  const changed = row.score !== original.score || row.done !== original.done
  const entry = { score: points === '' ? null : Number(points), done: laid || points === '0' }
  const error = entryError(score, row.index, entry)
  const canSave = !changed && !error && (entry.score !== null || (row.score !== null && !next))
  return (
    <Modal title="Restpunkte" close={close}>
      <div className="quick-player">
        <Avatar face={row.face} size={48} />
        <div>
          <strong>{row.name}</strong>
          <small>
            Phase {row.phase} · {phases[row.phase - 1].title}
          </small>
        </div>
      </div>
      {changed ? (
        <>
          <p role="alert" className="error">
            Der Eintrag hat sich inzwischen geändert. Der neue Stand bleibt erhalten.
          </p>
          <button className="primary w-full" onClick={close}>
            Zum Spielstand
          </button>
        </>
      ) : (
        <form
          className="quick-score"
          onSubmit={(event) => {
            event.preventDefault()
            if (canSave) save(entry)
          }}
        >
          <div className="quick-tools">
            <input
              aria-label={'Restpunkte für ' + row.name}
              inputMode="numeric"
              placeholder="–"
              maxLength={3}
              value={points}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                if (/^\d{0,3}$/.test(e.target.value)) setPoints(e.target.value.replace(/^0+(?=\d)/, ''))
              }}
            />
            <button type="button" className="secondary" onClick={() => setCounter(true)}>
              <Calculator size={19} />
              Karten zählen
            </button>
          </div>
          <div className="quick-values" role="group" aria-label="Punkte auswählen">
            {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60].map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={points === String(value)}
                aria-label={value === 0 ? 'Hand leer, 0 Punkte' : value + ' Punkte'}
                onClick={() => setPoints(String(value))}
              >
                {value === 0 && <Trophy aria-hidden="true" size={16} />}
                {value}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="done"
            aria-pressed={entry.done}
            onClick={() => {
              if (points === '0') setPoints('')
              setLaid(!entry.done)
            }}
          >
            <span>
              <Check size={18} strokeWidth={3} />
            </span>
            Phase ausgelegt
          </button>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button type="submit" className="primary w-full" disabled={!canSave}>
            {next ? (
              <>
                Weiter zu {next.name} <ArrowRight size={19} />
              </>
            ) : entry.score === null && row.score !== null ? (
              'Punkte löschen'
            ) : (
              'Übernehmen'
            )}
          </button>
        </form>
      )}
      {!changed && counter && (
        <Counter
          joker={score.rules.joker}
          name={row.name}
          close={() => setCounter(false)}
          apply={(value) => {
            setPoints(String(value))
            setCounter(false)
          }}
        />
      )}
    </Modal>
  )
}
