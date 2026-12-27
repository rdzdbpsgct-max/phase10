import { useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  ChartNoAxesColumn,
  ChevronRight,
  CirclePlay,
  Download,
  History,
  Moon,
  Plus,
  Settings,
  Spade,
  Sun,
  Trash2,
  Trophy,
  Upload,
  Volume2,
} from 'lucide-react'
import { evaluate } from './game'
import { asSetup, decode, download, fresh, key, load, modeOf, start, type Data, type Match } from './store'
import { Brand } from './art'
import { JoinLink } from './JoinLink'
import NewGame from './Setup'
import Handbook from './Rules'
import Table from './Table'
import { useHostAnnouncements } from './Announce'
import { SpeechDialog } from './SpeechDialog'
import { Footer, Modal } from './ui'

const navigation = [
  ['table', 'Spieltisch', Spade],
  ['games', 'Partien', History],
  ['rules', 'Spielregeln', BookOpen],
] as const
type Page = (typeof navigation)[number][0]

function Archive({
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
  const wins = new Map<string, { name: string; played: number; won: number }>()
  const all = [...data.games]
    .sort((a, b) => b.updated - a.updated)
    .map((game) => {
      const { winner } = evaluate(game)
      if (winner !== null)
        game.players.forEach((name, i) => {
          const key = name.normalize().toLowerCase()
          const row = wins.get(key) ?? { name, played: 0, won: 0 }
          row.played++
          if (i === winner) row.won++
          wins.set(key, row)
        })
      return { game, winner }
    })
  const filtered = all.filter(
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
          <div className="segmented">
            {['Alle', 'Laufend', 'Beendet'].map((label) => (
              <button key={label} aria-pressed={filter === label} onClick={() => setFilter(label)}>
                {label}
              </button>
            ))}
          </div>
          {filtered.length === 0 && (
            <div className="empty">
              <History />
              <h3>{all.length ? 'Keine passenden Partien' : 'Noch keine Partien'}</h3>
              <p>Hier findest du deine laufenden Spiele und Endstände.</p>
            </div>
          )}
          {filtered.map(({ game, winner }) => (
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
          ))}
        </section>
        <section className="panel stats">
          <h2>
            <ChartNoAxesColumn />
            Statistik
          </h2>
          {wins.size === 0 ? (
            <p className="muted mt-4">
              Nach der ersten beendeten Partie siehst du hier, wer wie oft gewonnen hat.
            </p>
          ) : (
            <>
              <div className="stat-row">
                <span>Spieler</span>
                <span>Partien</span>
                <span>Siege</span>
              </div>
              {[...wins.values()]
                .sort((a, b) => b.won - a.won || a.played - b.played)
                .map(({ name, won, played }) => (
                  <div className="stat-row" key={name}>
                    <strong>{name}</strong>
                    <span>{played}</span>
                    <b>{won}</b>
                  </div>
                ))}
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

function Preferences({
  data,
  configureSpeech,
  close,
  replace,
}: {
  data: Data
  configureSpeech: () => void
  close: () => void
  replace: (data: Data) => void
}) {
  const [backup, setBackup] = useState<Data | null>(null)
  const [error, setError] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  async function read(file: File) {
    setError(false)
    try {
      setBackup(decode(await file.text()))
    } catch {
      setError(true)
    }
  }
  return (
    <Modal title="Einstellungen" close={close}>
      {backup ? (
        <>
          <h3>Sicherung wiederherstellen?</h3>
          <p className="muted mt-2">
            Die Sicherung enthält {backup.games.length} {backup.games.length === 1 ? 'Partie' : 'Partien'}.
            Beim Wiederherstellen werden alle {data.games.length} lokalen Partien und Einstellungen ersetzt.
          </p>
          <button className="text-btn mt-2" onClick={() => download(data)}>
            <Download size={18} />
            Bisherige Daten sichern
          </button>
          <div className="split mt-5">
            <button className="secondary" onClick={() => setBackup(null)}>
              Abbrechen
            </button>
            <button className="danger" onClick={() => replace(backup)}>
              Ersetzen
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="option">
            <span>Darstellung</span>
            <div className="segmented">
              <button aria-pressed={!data.light} onClick={() => replace({ ...data, light: false })}>
                Dunkel
              </button>
              <button aria-pressed={data.light} onClick={() => replace({ ...data, light: true })}>
                Hell
              </button>
            </div>
          </div>
          <button
            className="speech-link"
            onClick={configureSpeech}
            aria-haspopup="dialog"
            aria-label="Sprachansagen"
          >
            <Volume2 size={21} />
            <span>
              Sprachansagen<small>Stimme, Inhalte, Reihenfolge und Pausen</small>
            </span>
            <ChevronRight size={20} />
          </button>
          {data.current !== null && <JoinLink current />}
          <h3 className="mt-5">Spielstände sichern</h3>
          <p className="muted mt-2 mb-4">
            Deine Partien liegen nur in diesem Browser. Sichere sie vor einem Gerätewechsel oder dem Löschen
            der Browserdaten.
          </p>
          <div className="split">
            <button className="secondary" onClick={() => download(data)}>
              <Download size={18} />
              Exportieren
            </button>
            <button className="secondary" onClick={() => input.current?.click()}>
              <Upload size={18} />
              Importieren
            </button>
          </div>
          <input
            hidden
            ref={input}
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void read(file)
              e.target.value = ''
            }}
          />
          {error && (
            <p className="error" role="alert">
              Keine gültige Sicherung. Deine Partien sind unverändert.
            </p>
          )}
          <h3 className="mt-6">Offline spielen</h3>
          <p className="muted mt-2">
            Öffne die App einmal online. Auf iPhone und iPad kannst du sie in Safari über „Teilen“ und „Zum
            Home-Bildschirm“ installieren.
          </p>
          <h3 className="mt-6">Live teilen</h3>
          <p className="muted mt-2">
            Alle mit dem QR-Link sehen den Spielstand. Für eigene Eingaben wählen sie „Mitspielen“ und ihren
            Namen. Vergleiche die Nummer auf beiden Geräten und bestätige mit „Zulassen“. Nur du kannst die
            Runde abschließen. Unter „Live“ kannst du einzelne Freigaben entziehen.
          </p>
          <p className="muted mt-2">
            Die Live-Verbindung benötigt Internet. PeerJS vermittelt die Geräte, WebRTC überträgt den
            Spielstand und die Eingaben. Das Archiv bleibt auf deinem Gerät. Beim Wechsel der Partie endet die
            Freigabe.
          </p>
          <a className="mt-4" href="/lizenzen.txt" target="_blank" rel="noreferrer">
            Lizenzen der verwendeten Software
          </a>
          <Footer />
        </>
      )}
    </Modal>
  )
}

export default function App() {
  const [initial] = useState(load)
  const [data, setData] = useState(initial.data)
  const [problem, setProblem] = useState(initial.problem)
  const [page, setPage] = useState<Page>('table')
  const [settings, setSettings] = useState(false)
  const game = data.games.find((g) => g.id === data.current)
  const speech = useHostAnnouncements(page === 'table' ? game?.id : undefined)
  const [stamp, setStamp] = useState(0)

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key !== key && event.key !== null) return
      const next = load()
      if (!next.problem) {
        setData(next.data)
        setStamp((v) => v + 1)
      }
      setProblem(next.problem)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  useEffect(() => {
    document
      .querySelector('meta[name=theme-color]')
      ?.setAttribute('content', data.light ? '#ffffff' : '#0d1327')
  }, [data.light])

  function change(next: Data, restore = false) {
    setData(next)
    if (initial.problem && !restore && problem) return
    try {
      localStorage.setItem(key, JSON.stringify(next))
      setProblem(false)
    } catch {
      setProblem(true)
    }
  }

  function go(p: Page) {
    setPage(p)
    window.scrollTo(0, 0)
  }
  function newGame() {
    const setup = fresh().setup
    change({ ...data, current: null, setup: { ...setup, rules: data.setup.rules } })
    go('table')
  }
  function begin(next: Match) {
    change({
      ...data,
      games: [next, ...data.games],
      current: next.id,
      setup: { ...fresh().setup, rules: next.rules },
    })
    go('table')
  }
  function save(next: Match) {
    change({
      ...data,
      games: data.games.map((m) =>
        m.id === next.id ? { ...next, updated: Math.max(next.created, Date.now()) } : m,
      ),
    })
  }
  const theme = data.light ? 'Dunkelmodus' : 'Hellmodus'

  return (
    <div className={'app' + (data.light ? ' light' : '')}>
      <header>
        <div className="header-inner wrap">
          <button
            className="brand-link"
            aria-label="Phase 10 Super Punkte Rechner – zum Spieltisch"
            onClick={() => go('table')}
          >
            <Brand />
          </button>
          <nav aria-label="Hauptnavigation">
            {navigation.map(([p, label, Icon]) => (
              <button key={p} aria-current={page === p ? 'page' : undefined} onClick={() => go(p)}>
                <Icon size={20} />
                {label}
              </button>
            ))}
          </nav>
          <div className="tools">
            <button
              className="icon-btn"
              aria-label={theme}
              title={theme}
              onClick={() => change({ ...data, light: !data.light })}
            >
              {data.light ? <Moon /> : <Sun />}
            </button>
            <button
              className="icon-btn"
              aria-label="Einstellungen"
              title="Einstellungen"
              onClick={() => setSettings(true)}
            >
              <Settings />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap" key={stamp}>
        {problem && (
          <p className="error" role="alert">
            Der lokale Speicher ist nicht verfügbar oder beschädigt. Neue Eingaben werden nur vorübergehend
            gehalten. <button onClick={() => download(data)}>Jetzt sichern</button>
          </p>
        )}
        {!game && page === 'table' && <JoinLink />}
        {game ? (
          <Table
            speech={speech}
            visible={page === 'table'}
            game={game}
            key={game.id}
            save={save}
            another={newGame}
            replay={() => begin(start(asSetup(game)))}
          />
        ) : (
          page === 'table' && (
            <NewGame
              setup={data.setup}
              change={(setup) => change({ ...data, setup })}
              begin={() => begin(start(data.setup))}
            />
          )
        )}
        {page === 'games' && (
          <Archive
            data={data}
            open={(current) => {
              change({ ...data, current })
              go('table')
            }}
            create={newGame}
            remove={(id) =>
              change({
                ...data,
                current: game?.id === id ? null : data.current,
                games: data.games.filter((g) => g.id !== id),
              })
            }
          />
        )}
        {page === 'rules' && <Handbook joker={(game?.rules ?? data.setup.rules).joker} />}
      </main>
      {settings && (
        <Preferences
          data={data}
          configureSpeech={speech.configure}
          close={() => setSettings(false)}
          replace={(next) => {
            const restore = next.games !== data.games
            change(next, restore)
            if (restore) {
              setStamp((v) => v + 1)
              go('table')
              setSettings(false)
            }
          }}
        />
      )}
      {speech.configuring && <SpeechDialog speech={speech} />}
    </div>
  )
}
