import { useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  Check,
  CircleCheck,
  CircleX,
  Copy,
  Crown,
  Eye,
  LoaderCircle,
  Moon,
  QrCode,
  Radio,
  RefreshCw,
  Share2,
  Sun,
  Trophy,
  Users,
  WifiOff,
} from 'lucide-react'
import { Avatar, Brand } from './art'
import { Example, phases } from './Rules'
import { Modal } from './ui'
import { modeOf, type Match } from './store'
import { liveScore, type LiveScore } from './liveScore'
import {
  maxViewers,
  parseInvitation,
  startSharing,
  watch,
  type HostState,
  type WatchState,
} from './liveConnection'

const connecting: HostState = { status: 'connecting', count: 0, link: '' }

function Invite({ link }: { link: string }) {
  const [copy, setCopy] = useState<'ready' | 'copied' | 'select'>('ready')
  const field = useRef<HTMLInputElement>(null)
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link)
      setCopy('copied')
    } catch {
      field.current?.focus()
      field.current?.select()
      setCopy('select')
    }
  }
  async function shareLink() {
    try {
      await navigator.share({ title: 'Phase 10 · Spielstand', url: link })
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) void copyLink()
    }
  }
  return (
    <>
      <p className="muted">Scanne den Code mit deiner Handykamera, um live mitzulesen.</p>
      <QRCodeSVG
        className="invite-qr"
        role="img"
        title="QR-Code zum Live-Spielstand"
        value={link}
        marginSize={4}
        size={252}
        level="M"
      />
      <div className="invite-url">
        <input
          ref={field}
          readOnly
          aria-label="Zuschauerlink"
          value={link}
          onFocus={(e) => e.target.select()}
        />
        <button className="icon-btn" aria-label="Link kopieren" title="Link kopieren" onClick={copyLink}>
          {copy === 'copied' ? <Check /> : <Copy size={20} />}
        </button>
        {typeof navigator.share === 'function' && (
          <button className="icon-btn" aria-label="Link teilen" title="Link teilen" onClick={shareLink}>
            <Share2 size={20} />
          </button>
        )}
      </div>
      {copy !== 'ready' && (
        <small className="mt-2" role="status">
          {copy === 'copied' ? 'Link kopiert.' : 'Der Link ist markiert. Wähle „Kopieren“.'}
        </small>
      )}
    </>
  )
}

type ScreenMode = 'on' | 'off' | 'blocked'

// Beim Tabwechsel gibt der Browser den Wake Lock automatisch frei.
function useScreenAwake(enabled: boolean, setMode: (value: ScreenMode) => void) {
  useEffect(() => {
    if (!enabled) return
    let active = true
    let lock: WakeLockSentinel | undefined
    async function request() {
      if (document.hidden || (lock && !lock.released)) return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (!active) {
          void next.release()
          return
        }
        lock = next
        next.addEventListener(
          'release',
          () => {
            if (active && !document.hidden && lock === next) setMode('blocked')
          },
          { once: true },
        )
      } catch {
        if (active && !document.hidden) setMode('blocked')
      }
    }
    void request()
    document.addEventListener('visibilitychange', request)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [enabled, setMode])
}

// Der Tisch bleibt beim Nachlesen der Regeln montiert. Beim Partiewechsel
// beendet React über den neuen Key die bisherige Freigabe.
export function useSharing(game: Match) {
  const [state, setState] = useState<HostState | null>(null)
  const [open, setOpen] = useState(false)
  const [awake, setAwake] = useState<ScreenMode>('off')
  useScreenAwake(awake === 'on' && state !== null && state.status !== 'failed', setAwake)
  const session = useRef<ReturnType<typeof startSharing> | null>(null)
  useEffect(() => {
    session.current?.update(liveScore(game))
  }, [game])
  useEffect(
    () => () => {
      session.current?.stop()
      session.current = null
    },
    [],
  )
  function start() {
    session.current?.stop()
    setState(connecting)
    session.current = startSharing(liveScore(game), setState)
  }
  function stop() {
    session.current?.stop()
    session.current = null
    setState(null)
    setAwake('off')
    setOpen(false)
  }
  const online = state?.status === 'online'
  const failed = state?.status === 'failed'
  return (
    <>
      <button
        className={'secondary share-button' + (online ? ' online' : failed ? ' failed' : '')}
        aria-label="Live teilen"
        onClick={() => {
          setOpen(true)
          if (!state) start()
        }}
      >
        {failed ? <WifiOff size={20} /> : <QrCode size={20} />}
        {online ? (
          <>
            <i className="live-dot" />
            Live · {state.count}
          </>
        ) : state && !failed ? (
          'Verbinden…'
        ) : (
          'Live teilen'
        )}
      </button>
      {open && state && (
        <Modal title="Spielstand teilen" close={() => setOpen(false)}>
          {online ? (
            <>
              <Invite link={state.link} />
              <div className="spectator-total" role="status">
                <Users size={19} />
                {state.count} von {maxViewers} Zuschauern verbunden
              </div>
            </>
          ) : failed ? (
            <>
              <p className="error" role="alert">
                Die Live-Verbindung ist nicht verfügbar. Prüfe deine Internetverbindung und öffne die App in
                einem aktuellen Browser über HTTPS. Du kannst weiterhin Punkte eintragen.
              </p>
              <button className="secondary w-full" onClick={start}>
                <RefreshCw size={18} />
                Erneut versuchen
              </button>
            </>
          ) : (
            <div className="invite-wait" role="status">
              <LoaderCircle className="animate-spin" size={28} />
              {state.status === 'interrupted'
                ? 'Verbindung wird wiederhergestellt …'
                : 'QR-Code wird vorbereitet …'}
            </div>
          )}
          {online && (
            <>
              <p className="muted share-note">
                Alle mit dem Link sehen Namen, Phasen und Punkte dieser Partie. Nur du kannst sie ändern. Lass
                den Spieltisch online und im Vordergrund.
              </p>
              {navigator.wakeLock && (
                <label className="stay-awake">
                  <input
                    type="checkbox"
                    checked={awake === 'on'}
                    onChange={(e) => setAwake(e.target.checked ? 'on' : 'off')}
                  />
                  Bildschirm beim Teilen anlassen
                </label>
              )}
              {awake === 'blocked' && (
                <small role="alert">
                  Das Gerät erlaubt das Anlassen des Bildschirms gerade nicht. Die Freigabe läuft weiter.
                </small>
              )}
            </>
          )}
          <div className="invite-actions">
            <button className="text-btn end-sharing" onClick={stop}>
              <CircleX size={18} />
              {failed ? 'Abbrechen' : 'Freigabe beenden'}
            </button>
            {online && (
              <button className="primary" onClick={() => setOpen(false)}>
                Weiterspielen
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}

const messages: Record<Exclude<WatchState, 'live'>, [string, string]> = {
  connecting: ['Verbindung zum Spieltisch', 'Der aktuelle Spielstand wird geladen.'],
  interrupted: ['Verbindung unterbrochen', 'Wir verbinden dich erneut. Der letzte Stand kann veraltet sein.'],
  ended: ['Freigabe beendet', 'Für die nächste Partie brauchst du einen neuen QR-Code.'],
  denied: ['Ungültiger Link', 'Scanne den aktuellen QR-Code am Spieltisch.'],
  full: ['Alle Zuschauerplätze belegt', 'Versuche es erneut, sobald jemand die Live-Ansicht verlassen hat.'],
  unavailable: [
    'Spieltisch nicht erreichbar',
    'Prüfe deine Internetverbindung und ob die Freigabe noch aktiv ist. Scanne bei Bedarf den neuen QR-Code.',
  ],
}

function ReadOnlyBoard({ score }: { score: LiveScore }) {
  const [example, setExample] = useState<number | null>(null)
  const { round, rules, tiebreak, rows, winner } = score
  const winnerName = rows.find((row) => row.index === winner)?.name
  const hasLeader = rows.some((row) => row.rank > 1)
  return (
    <>
      <div className="page-title">
        <div>
          <h1>{winnerName ? winnerName + ' gewinnt!' : tiebreak ? 'Stechen' : 'Runde ' + round}</h1>
          <p>
            {modeOf(rules)}
            {rules.target !== 10 ? ' bis Phase ' + rules.target : ''} · {rows.length} Spieler · Joker{' '}
            {rules.joker} Pkt.
          </p>
        </div>
      </div>
      <section className="panel watch-panel">
        <div className="section-title">
          <h2>
            <Trophy />
            {winnerName ? 'Endstand' : 'Spielstand'}
          </h2>
          <span className="watch-hint">
            <Eye size={16} />
            Nur Ansicht
          </span>
        </div>
        {rows.map((row) => {
          const lead = hasLeader && row.rank === 1
          return (
            <div key={row.index} className={'watch-row' + (lead ? ' leader' : '')}>
              <div className="player-name">
                <span className="player-face">
                  <Avatar face={row.face} />
                  {lead && <Crown size={18} fill="currentColor" aria-hidden="true" />}
                </span>
                <div>
                  <strong>{row.name}</strong>
                  <small>
                    <span>{row.rank}. Platz</span>
                    {row.dealer && !winnerName && ' · Gibt Karten'}
                  </small>
                </div>
              </div>
              {winnerName || !row.active ? (
                <div className="phase-summary">
                  {row.completed} von {rules.target} Phasen
                </div>
              ) : (
                <button
                  className="phase-label"
                  title={'Phase ' + row.phase + ' anzeigen'}
                  onClick={() => setExample(row.phase)}
                >
                  <span>{row.phase}</span>
                  <div>
                    {phases[row.phase - 1].title}
                    <small>
                      {row.completed} von {rules.target} geschafft
                    </small>
                  </div>
                </button>
              )}
              <div className="watch-draft">
                {row.done && (
                  <span>
                    <CircleCheck size={16} />
                    Ausgelegt
                  </span>
                )}
                {row.score !== null && <b aria-label={'Restpunkte ' + row.score}>+{row.score}</b>}
                {tiebreak && !row.active && <small>Ausgeschieden</small>}
              </div>
              <div className="total">
                {row.points}
                <small> Punkte</small>
              </div>
            </div>
          )
        })}
      </section>
      {!winnerName && (
        <p className="hint">
          Die Rangfolge zählt abgeschlossene Runden. Werte mit + kommen beim Rundenabschluss dazu.
        </p>
      )}
      {example !== null && (
        <Modal title={'Phase ' + example} close={() => setExample(null)}>
          <p className="muted mb-4">{phases[example - 1].title}</p>
          <Example phase={example} />
        </Modal>
      )}
    </>
  )
}

export function Spectator({ hash }: { hash: string }) {
  const [light, setLight] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState<WatchState>('connecting')
  const [score, setScore] = useState<LiveScore | null>(null)
  useEffect(() => {
    const invite = parseInvitation(hash)
    if (!invite) {
      setStatus('denied')
      return
    }
    setStatus('connecting')
    return watch(invite, (state, update) => {
      setStatus(state)
      if (update) setScore(update)
      if (state === 'denied' || state === 'ended' || state === 'full') setScore(null)
    })
  }, [hash, attempt])
  const active = status === 'live'
  const waiting = status === 'connecting' || status === 'interrupted'
  return (
    <div className={'app spectator' + (light ? ' light' : '')}>
      <header>
        <div className="wrap watch-header">
          <Brand />
          <div className="tools">
            {active && (
              <span className="watch-live" role="status">
                <i className="live-dot" />
                Live
              </span>
            )}
            <button
              className="icon-btn"
              aria-label={light ? 'Dunkelmodus' : 'Hellmodus'}
              onClick={() => setLight(!light)}
            >
              {light ? <Moon /> : <Sun />}
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {!active && (
          <section className="panel watch-status" role="status">
            {waiting ? (
              <LoaderCircle className="animate-spin" />
            ) : status === 'ended' ? (
              <Radio />
            ) : (
              <WifiOff />
            )}
            <h2>{messages[status][0]}</h2>
            <p className="muted">{messages[status][1]}</p>
            {['unavailable', 'full'].includes(status) && (
              <button className="secondary mt-4" onClick={() => setAttempt((a) => a + 1)}>
                <RefreshCw size={18} />
                Erneut verbinden
              </button>
            )}
          </section>
        )}
        {score && <ReadOnlyBoard score={score} />}
        <a className="leave-watch" href={location.pathname}>
          Zum eigenen Spieltisch
        </a>
      </main>
    </div>
  )
}
