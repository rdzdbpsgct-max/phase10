import { useEffect, useState } from 'react'
import { Download, History, Moon, Settings, Spade, Sun, BookOpen, X, CircleCheck } from 'lucide-react'
import { asSetup, download, fresh, start, type Match } from './store'
import { Brand } from './art'
import { JoinLink } from './JoinLink'
import NewGame from './Setup'
import Handbook from './Rules'
import Table from './Table'
import { useHostAnnouncements } from './Announce'
import { SpeechDialog } from './SpeechDialog'
import { Archive } from './Archive'
import { Preferences } from './Preferences'
import { storageMessages, useArchive } from './useArchive'
import './archive.css'

const navigation = [
  ['table', 'Spieltisch', Spade],
  ['games', 'Partien', History],
  ['rules', 'Spielregeln', BookOpen],
] as const
type Page = (typeof navigation)[number][0]

export default function App() {
  const { data, problem, change, stamp } = useArchive()
  const [notice, setNotice] = useState('')
  const [page, setPage] = useState<Page>('table')
  const [settings, setSettings] = useState(false)
  const game = data.games.find((g) => g.id === data.current)
  const speech = useHostAnnouncements(page === 'table' ? game?.id : undefined)

  useEffect(() => {
    document
      .querySelector('meta[name=theme-color]')
      ?.setAttribute('content', data.light ? '#ffffff' : '#0d1327')
  }, [data.light])

  function go(p: Page) {
    setNotice('')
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
          <button className="brand-link" title="Zum Spieltisch" onClick={() => go('table')}>
            <Brand />
            <span className="sr-only"> – zum Spieltisch</span>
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
      <main className="wrap" key={'table-' + stamp}>
        {problem && (
          <div className="error storage-error" role="alert">
            <p>{storageMessages[problem]}</p>
            <button onClick={() => download(data)}>
              <Download size={18} />
              Jetzt sichern
            </button>
            {problem === 'unsaved' && <button onClick={() => change(data)}>Erneut versuchen</button>}
          </div>
        )}
        {notice && (
          <div className="archive-notice">
            <CircleCheck size={20} />
            <span role="status">{notice}</span>
            <button className="icon-btn" aria-label="Hinweis ausblenden" onClick={() => setNotice('')}>
              <X size={18} />
            </button>
          </div>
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
              games={data.games}
              saved={!problem}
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
          key={'settings-' + stamp}
          data={data}
          configureSpeech={speech.configure}
          close={() => setSettings(false)}
          change={change}
          canAdd={problem !== 'unreadable' && problem !== 'conflict'}
          restore={(next, mode) => {
            const error = change(next, mode)
            if (error) return error
            if (mode === 'replace') {
              speech.stop()
              go('table')
              setNotice('Sicherung wiederhergestellt.')
            } else {
              const count = next.games.length - data.games.length
              setNotice(count === 1 ? '1 Partie hinzugefügt.' : count + ' Partien hinzugefügt.')
            }
            setSettings(false)
            return null
          }}
        />
      )}
      {speech.configuring && <SpeechDialog speech={speech} />}
    </div>
  )
}
