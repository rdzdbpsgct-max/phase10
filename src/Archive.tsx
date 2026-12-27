import { useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ChartNoAxesColumn,
  ChevronRight,
  CirclePlay,
  History,
  Plus,
  Search,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react'
import { evaluate } from './game'
import { Avatar } from './art'
import { modeOf, type Data, type Match } from './store'
import { Modal } from './ui'

function searchable(name: string) {
  return name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('ß', 'ss')
}

function byName(query: string) {
  const words = searchable(query)
    .split(/[\s,]+/)
    .filter(Boolean)
  return (game: Match) => {
    if (!words.length) return true
    const players = searchable(game.players.join(' '))
    return words.every((word) => players.includes(word))
  }
}

function PlayerSearch({ query, change }: { query: string; change: (value: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div className="archive-search">
      <Search size={19} aria-hidden="true" />
      <input
        ref={ref}
        type="search"
        autoComplete="off"
        maxLength={128}
        aria-label="Nach Spielern suchen"
        placeholder="Nach Spielern suchen"
        value={query}
        onChange={(e) => change(e.target.value)}
      />
      {query && (
        <button
          className="icon-btn"
          type="button"
          aria-label="Suche löschen"
          onClick={() => {
            change('')
            ref.current?.focus()
          }}
        >
          <X size={18} />
        </button>
      )}
    </div>
  )
}

const batchSize = 20

// Suche und Statistik betreffen alle Partien. Nur die angezeigten Zeilen benötigen DOM und Avatare.
function Results<T>({
  items,
  children,
  label,
}: {
  items: T[]
  children: (item: T) => ReactNode
  label: string
}) {
  const [limit, setLimit] = useState(batchSize)
  return (
    <>
      {items.slice(0, limit).map(children)}
      {limit < items.length && (
        <button
          className="secondary mt-3 w-full"
          type="button"
          onClick={(event) => {
            const last = event.currentTarget.previousElementSibling
            setLimit((n) => n + batchSize)
            requestAnimationFrame(() => {
              const row = last?.nextElementSibling
              if (row instanceof HTMLElement) {
                const focus = row.matches('button,[tabindex]') ? row : row.querySelector('button')
                focus?.focus({ preventScroll: true })
                row.scrollIntoView({ block: 'nearest' })
              }
            })
          }}
        >
          Weitere {label} anzeigen ({limit} von {items.length})
        </button>
      )}
    </>
  )
}

const latestFirst = (a: Match, b: Match) => b.updated - a.updated

export function Groups({
  games,
  pick,
  close,
}: {
  games: Match[]
  pick: (game: Match) => void
  close: () => void
}) {
  const [query, setQuery] = useState('')
  const groups = useMemo(() => {
    const seen = new Set<string>()
    return [...games].sort(latestFirst).filter((game) => {
      const group = JSON.stringify(game.players.map((name) => name.normalize().toLowerCase()).sort())
      if (seen.has(group)) return false
      seen.add(group)
      return true
    })
  }, [games])
  const matches = groups.filter(byName(query))
  return (
    <Modal title="Spielgruppe wählen" close={close}>
      <p className="muted mb-4">
        Die letzte Sitzfolge mit Namen, Avataren und Regeln ersetzt deine Vorbereitung. Alle starten mit 0
        Punkten.
      </p>
      {groups.length > 1 && <PlayerSearch query={query} change={setQuery} />}
      {matches.length === 0 && (
        <p role="status" className="hint">
          Keine passende Spielgruppe gefunden.
        </p>
      )}
      <Results key={query} items={matches} label="Gruppen">
        {(game) => (
          <button key={game.id} type="button" className="group-pick" onClick={() => pick(game)}>
            <span className="group-faces" aria-hidden="true">
              {game.faces.slice(0, 3).map((face, index) => (
                <Avatar key={index} face={face} size={32} />
              ))}
            </span>
            <span>
              <strong>{game.players.join(', ')}</strong>
              <small>
                {new Date(game.updated).toLocaleDateString('de-DE')} ·{' '}
                {game.rules.target < 10 ? 'Bis Phase ' + game.rules.target : modeOf(game.rules)}
              </small>
            </span>
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        )}
      </Results>
    </Modal>
  )
}

export function Archive({
  data,
  open,
  remove,
  create,
}: {
  data: Data
  open: (id: string) => void
  remove: (id: string) => void
  create: () => void
}) {
  const [del, setDel] = useState<Match | null>(null)
  const [filter, setFilter] = useState('Alle')
  const [query, setQuery] = useState('')
  const all = useMemo(
    () => [...data.games].sort(latestFirst).map((game) => ({ game, winner: evaluate(game).winner })),
    [data.games],
  )
  const matches = byName(query)
  const results = all.filter(({ game }) => matches(game))
  const wins = new Map<string, { name: string; played: number; won: number }>()
  for (const { game, winner } of results) {
    if (winner !== null)
      game.players.forEach((name, i) => {
        const key = name.normalize().toLowerCase()
        const row = wins.get(key) ?? { name, played: 0, won: 0 }
        row.played++
        if (i === winner) row.won++
        wins.set(key, row)
      })
  }
  const filtered = results.filter(
    ({ winner }) => filter === 'Alle' || (winner === null ? filter === 'Laufend' : filter === 'Beendet'),
  )
  return (
    <>
      <div className="page-title">
        <h1>Partien</h1>
        <button className="primary" onClick={create}>
          <Plus />
          Neues Spiel
        </button>
      </div>
      <div className="archive-grid">
        <section className="panel library">
          {all.length > 0 && <PlayerSearch query={query} change={setQuery} />}
          <div className="segmented">
            {['Alle', 'Laufend', 'Beendet'].map((label) => (
              <button key={label} aria-pressed={filter === label} onClick={() => setFilter(label)}>
                {label}
              </button>
            ))}
          </div>
          <span className="sr-only" role="status">
            {filtered.length} von {all.length} Partien
          </span>
          {filtered.length === 0 && (
            <div className="empty">
              <History />
              <h3>{all.length ? 'Keine passenden Partien' : 'Noch keine Partien'}</h3>
              {all.length ? (
                <button
                  className="text-btn"
                  onClick={() => {
                    setFilter('Alle')
                    setQuery('')
                  }}
                >
                  Alle Partien anzeigen
                </button>
              ) : (
                <p>Hier findest du deine laufenden Spiele und Endstände.</p>
              )}
            </div>
          )}
          <Results key={filter + query} items={filtered} label="Partien">
            {({ game, winner }) => (
              <div key={game.id} className="saved">
                <button onClick={() => open(game.id)} className="resume">
                  <small>
                    {new Date(game.updated).toLocaleString('de-DE', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}{' '}
                    · {modeOf(game.rules)}
                  </small>
                  <strong>
                    {winner === null ? (
                      <>
                        <CirclePlay size={19} />
                        Runde {game.rounds.length + 1} fortsetzen
                      </>
                    ) : (
                      <>
                        <Trophy size={18} />
                        {game.players[winner]} gewinnt
                      </>
                    )}
                  </strong>
                  <span>{game.players.join(', ')}</span>
                  <ChevronRight size={20} />
                </button>
                <button
                  className="icon-btn"
                  onClick={() => setDel(game)}
                  aria-label={'Partie mit ' + game.players.join(', ') + ' löschen'}
                >
                  <Trash2 size={19} />
                </button>
              </div>
            )}
          </Results>
        </section>
        <section className="panel stats">
          <h2>
            <ChartNoAxesColumn />
            Statistik
          </h2>
          {query.trim() && (
            <p className="hint search-info">
              <Users size={16} />
              Nur Partien mit den gesuchten Spielern
            </p>
          )}
          {wins.size === 0 ? (
            <p className="muted mt-4">
              {query.trim()
                ? 'Keine abgeschlossenen Partien für diese Suche.'
                : 'Nach der ersten beendeten Partie siehst du hier, wer wie oft gewonnen hat.'}
            </p>
          ) : (
            <>
              <div className="stat-row">
                <span>Spieler</span>
                <span>Partien</span>
                <span>Siege</span>
              </div>
              <Results
                key={query}
                items={[...wins.values()].sort((a, b) => b.won - a.won || a.played - b.played)}
                label="Spieler"
              >
                {({ name, won, played }) => (
                  <div className="stat-row" tabIndex={-1} key={name}>
                    <strong>{name}</strong>
                    <span>{played}</span>
                    <b>{won}</b>
                  </div>
                )}
              </Results>
              <p className="hint">Gleiche Namen zählen als dieselbe Person.</p>
            </>
          )}
        </section>
      </div>
      {del && (
        <Modal title="Partie löschen?" close={() => setDel(null)}>
          <p className="muted break-words">
            Die Partie mit {del.players.join(', ')} und alle Runden werden von diesem Gerät entfernt.
          </p>
          <div className="split mt-5">
            <button className="secondary" onClick={() => setDel(null)}>
              Abbrechen
            </button>
            <button
              className="danger"
              onClick={() => {
                remove(del.id)
                setDel(null)
              }}
            >
              Löschen
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
