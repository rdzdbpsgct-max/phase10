import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { QRCodeSVG } from 'qrcode.react'
import {
  BellRing,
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
  Smartphone,
  X,
  WifiOff,
} from 'lucide-react'
import { Avatar, Brand } from './art'
import { Example, phases } from './Rules'
import { Modal } from './ui'
import { PlayerPanel } from './LivePlayer'
import { PhonePush } from './PhonePush'
import { SeatPush, type HostPhones } from './SeatPush'
import type { PlayerRequest, PlayerAccess, Assignment } from './liveSeats'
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

const connecting: HostState = { status: 'connecting', count: 0, link: '', seats: [], reminders: [] }

function RemindPlayers({
  players,
  targets,
  send,
}: {
  players: string[]
  targets: HostState['reminders']
  send: () => void
}) {
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (!paused) return
    const timer = window.setTimeout(() => setPaused(false), 5000)
    return () => window.clearTimeout(timer)
  }, [paused])
  const sent = targets.some((t) => t.id !== null)
  const received = targets.filter((t) => t.received).length
  const reached = received === targets.length
  const pushed = targets.filter((t) => t.push === 'sent' && !t.received).length
  const pending = targets.some((t) => t.push === 'pending' && !t.received)
  const failed = targets.filter((t) => t.push === 'failed' && !t.received).length
  const ready = targets.filter((t) => t.push === 'ready').length
  const names = targets.map((t) => players[t.seat]).join(', ')
  return (
    <div className="remind-players">
      <div>
        <strong>Erinnerung an {names}</strong>
        <small aria-live="polite" className={reached ? 'confirmed' : ''}>
          {sent ? (
            <>
              {received === 0 && pushed > 0
                ? 'Live-Bestätigung steht aus'
                : `${received} von ${targets.length} ${targets.length === 1 ? 'Handy' : 'Handys'} erreicht`}
            </>
          ) : (
            'Punkte per Handy anfordern'
          )}
        </small>
        <div aria-live="polite">
          {!sent && ready > 0 && (
            <small>
              Push aktiv bei {ready} von {targets.length}
            </small>
          )}
          {pending && <small>Push wird versendet …</small>}
          {pushed > 0 && (
            <small>
              {pushed} {pushed === 1 ? 'Push' : 'Push-Nachrichten'} versendet
            </small>
          )}
          {failed > 0 && (
            <small className="push-failed">
              Push fehlgeschlagen bei {failed} von {targets.length}
            </small>
          )}
        </div>
      </div>
      <button
        className="secondary"
        disabled={paused}
        onClick={() => {
          send()
          setPaused(true)
        }}
      >
        <BellRing size={18} aria-hidden="true" />
        Alle erinnern
      </button>
    </div>
  )
}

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
      <p className="muted">Scanne den Code, um mitzuspielen oder zuzuschauen.</p>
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

type Decide = (id: number, allow: boolean) => void
function Assignments({
  items,
  game,
  decide,
  phones,
}: {
  items: Assignment[]
  game: Match
  decide: Decide
  phones?: HostPhones
}) {
  if (!items.length) return null
  const pending = !items[0].approved
  return (
    <section
      className={pending ? 'join-queue' : 'joined-list'}
      aria-label={pending ? 'Anfragen zum Mitspielen' : 'Freigegebene Spieler'}
    >
      <h3>{pending ? 'Anfrage zum Mitspielen' : 'Eigene Eingabe erlaubt'}</h3>
      <small>
        {pending
          ? 'Vergleiche die Nummer mit dem Handy des Spielers.'
          : '„Test versendet“ bestätigt die Annahme durch den Push-Dienst. Prüft den Empfang auf dem Handy.'}
      </small>
      {items.map(({ id, seat, code }) => {
        const name = game.players[seat]
        return (
          <div key={id} className="seat-decision">
            <div className="seat-name">
              <Avatar face={game.faces[seat]} />
              <strong>{name}</strong>
              {pending && <b className="pair-code">{code}</b>}
              {!pending && (
                <button
                  className="text-btn"
                  aria-label={'Zugriff für ' + name + ' entziehen'}
                  onClick={() => decide(id, false)}
                >
                  <X size={16} /> Entziehen
                </button>
              )}
            </div>
            {pending ? (
              <div className="seat-actions">
                <button
                  className="text-btn"
                  aria-label={name + ' ablehnen'}
                  onClick={() => decide(id, false)}
                >
                  <X size={16} /> Ablehnen
                </button>
                <button className="primary" aria-label={name + ' zulassen'} onClick={() => decide(id, true)}>
                  <Check size={18} />
                  Zulassen
                </button>
              </div>
            ) : (
              phones && <SeatPush phones={phones} name={name} seat={seat} />
            )}
          </div>
        )
      })}
    </section>
  )
}

// Der Tisch bleibt beim Nachlesen der Regeln montiert. Beim Partiewechsel
// beendet React über den neuen Key die bisherige Freigabe.
export function useSharing(game: Match, save: (game: Match) => void) {
  const [state, setState] = useState<HostState | null>(null)
  const [open, setOpen] = useState(false)
  const [awake, setAwake] = useState<ScreenMode>('off')
  useScreenAwake(awake === 'on' && state !== null && state.status !== 'failed', setAwake)
  const session = useRef<ReturnType<typeof startSharing> | null>(null)
  const latest = useRef({ game, save })
  useLayoutEffect(() => {
    const previous = latest.current.game
    latest.current = { game, save }
    if (previous !== game) session.current?.update(liveScore(game), previous.rounds !== game.rounds)
  }, [game, save])
  useLayoutEffect(
    () => () => {
      session.current?.stop()
      session.current = null
    },
    [],
  )
  function start() {
    session.current?.stop()
    setState(connecting)
    session.current = startSharing(liveScore(game), setState, (seat, entry) => {
      // Zwei gleichzeitig sendende Handys müssen jeweils den aktuellen Entwurf sehen.
      const current = latest.current
      const draft = current.game.draft.map((field, index) =>
        index === seat ? { done: entry.done, score: entry.score === null ? '' : String(entry.score) } : field,
      )
      flushSync(() => current.save({ ...current.game, draft }))
    })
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
  const decide: Decide = (id, allow) => session.current?.decide(id, allow)
  const pending = state?.seats.filter((a) => !a.approved) ?? []
  const approved = state?.seats.filter((a) => a.approved) ?? []
  const phones: HostPhones | undefined = approved.length
    ? {
        bySeat: new Map(approved.map((a) => [a.seat, a])),
        test: (id) => void session.current?.testPush(id),
      }
    : undefined
  const requests = pending.length ? <Assignments game={game} items={pending} decide={decide} /> : null
  const controls = (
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
          {requests}
          {online ? (
            <>
              <Invite link={state.link} />
              <div className="spectator-total" role="status">
                <Users size={19} />
                {state.count} von {maxViewers} Geräten verbunden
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
          <Assignments items={approved} game={game} decide={decide} phones={phones} />
          {online && (
            <>
              <p className="muted share-note">
                Alle mit dem Link sehen den Spielstand. Wer „Mitspielen“ wählt, braucht deine Zustimmung für
                den eigenen Platz. Nur du schließt die Runde ab. Lass den Spieltisch geöffnet.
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
  const reminders = state?.reminders.length ? (
    <RemindPlayers
      key={game.rounds.length}
      players={game.players}
      targets={state.reminders}
      send={() => session.current?.remind()}
    />
  ) : null
  return { controls, requests: open ? null : requests, phones, reminders }
}

const messages: Record<Exclude<WatchState, 'live'>, [string, string]> = {
  connecting: ['Verbindung zum Spieltisch', 'Der aktuelle Spielstand wird geladen.'],
  interrupted: ['Verbindung unterbrochen', 'Wir verbinden dich erneut. Der letzte Stand kann veraltet sein.'],
  ended: ['Freigabe beendet', 'Für die nächste Partie brauchst du einen neuen QR-Code.'],
  moved: ['Platz in anderem Fenster geöffnet', 'Du kannst dort weiterspielen.'],
  denied: ['Ungültiger Link', 'Scanne den aktuellen QR-Code am Spieltisch.'],
  full: ['Alle Zuschauerplätze belegt', 'Versuche es erneut, sobald jemand die Live-Ansicht verlassen hat.'],
  unavailable: [
    'Spieltisch nicht erreichbar',
    'Prüfe deine Internetverbindung und ob die Freigabe noch aktiv ist. Scanne bei Bedarf den neuen QR-Code.',
  ],
}

function SharedBoard({
  score,
  access,
  submit,
  viewer,
}: {
  score: LiveScore
  access?: PlayerAccess
  submit: (request: PlayerRequest) => boolean
  viewer?: ReturnType<typeof watch>
}) {
  const me = access?.assignment?.approved ? access.assignment.seat : null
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
      {access && !winnerName && <PlayerPanel score={score} access={access} submit={submit} />}
      {viewer && access?.assignment?.approved && access.pushId !== undefined && !winnerName && (
        <PhonePush
          key={access.assignment.id}
          viewer={viewer}
          assignment={access.assignment.id}
          pushId={access.pushId}
        />
      )}
      <section className="panel watch-panel">
        <div className="section-title">
          <h2>
            <Trophy />
            {winnerName ? 'Endstand' : 'Spielstand'}
          </h2>
          <span className="watch-hint">
            {me === null ? (
              <>
                <Eye size={16} />
                Nur Ansicht
              </>
            ) : (
              <>
                <Smartphone size={16} />
                Mitspieler
              </>
            )}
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
                  {me === row.index && <b className="my-seat">Du</b>}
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
  const [access, setAccess] = useState<PlayerAccess>()
  const [viewer, setViewer] = useState<ReturnType<typeof watch>>()
  useEffect(() => {
    const invite = parseInvitation(hash)
    if (!invite) {
      setStatus('denied')
      return
    }
    setStatus('connecting')
    const viewer = watch(invite, (state, update, permissions) => {
      setAccess(permissions)
      setStatus(state)
      if (update) setScore(update)
      if (state === 'denied' || state === 'ended' || state === 'full' || state === 'moved') setScore(null)
    })
    setViewer(viewer)
    return () => viewer.stop()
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
        {score && (
          <SharedBoard
            score={score}
            viewer={viewer}
            access={active ? access : undefined}
            submit={(request) => viewer?.submit(request) ?? false}
          />
        )}
        <a className="leave-watch" href={location.pathname}>
          Zum eigenen Spieltisch
        </a>
      </main>
    </div>
  )
}
