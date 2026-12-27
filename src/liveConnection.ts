import type { DataConnection, Peer } from 'peerjs'
import { isLiveScore, type LiveScore } from './liveScore'
import type { PlayerEntry } from './liveEntry'
import {
  LiveSeats,
  isPlayerAccess,
  type Assignment,
  type PlayerAccess,
  type PlayerRequest,
  type ReminderStatus,
} from './liveSeats'

export const maxViewers = 8
export type Invitation = { host: string; secret: string }
export type HostState = {
  status: 'connecting' | 'online' | 'interrupted' | 'failed'
  count: number
  link: string
  seats: Assignment[]
  reminders: ReminderStatus[]
}
export type WatchState = 'connecting' | 'live' | 'interrupted' | 'unavailable' | 'ended' | 'denied' | 'full'
const label = 'phase10-spectator-v1'
const randomId = () => 'P10-' + randomHex()
const randomHex = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')

export function parseInvitation(hash: string): Invitation | null {
  const match = /^#live=(P10-[\da-f]{32})\.([\da-f]{32})$/.exec(hash)
  return match ? { host: match[1], secret: match[2] } : null
}

// Das Fragment bleibt im Browser. Über den Datenkanal geht nur der Nachweis
// für die aktuelle Verbindung, nie das Geheimnis aus dem QR-Code.
const encoder = new TextEncoder()
function roomKey(secret: string) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ])
}
const challenge = (host: string, guest: string, nonce: string) =>
  encoder.encode(JSON.stringify([label, host, guest, nonce]))

function send(channel: DataConnection, message: string) {
  if (!channel.open) return
  try {
    void Promise.resolve(channel.send(message)).catch(() => channel.close())
  } catch {
    channel.close()
  }
}

function finish(channel: DataConnection, reason: 'denied' | 'ended' | 'full') {
  send(channel, reason)
  // Die letzte Nachricht vor dem Abbau des RTC-Kanals ausliefern.
  setTimeout(() => channel.close(), 200)
}

type Guest = {
  state: 'waiting' | 'checking' | 'ready'
  deadline: number
  device?: string
  savedVersion?: number
  error?: string
}

// Pro Tab und Freigabe. Die Kennung steht weder im Link noch im Spielarchiv.
function deviceId(host: string) {
  const key = 'phase10-device-' + host
  const fresh = randomHex()
  try {
    const previous = sessionStorage.getItem(key)
    if (previous && /^[a-f0-9]{32}$/.test(previous)) return previous
    sessionStorage.setItem(key, fresh)
  } catch {
    /* Ohne Sitzungsspeicher reicht die Kennung bis zum Neuladen. */
  }
  return fresh
}

export function startSharing(
  score: LiveScore,
  report: (state: HostState) => void,
  apply: (seat: number, entry: PlayerEntry) => void,
) {
  const seats = new LiveSeats(score)
  const host = randomId()
  const secret = randomHex()
  const link = location.origin + location.pathname + '#live=' + host + '.' + secret
  let snapshot = JSON.stringify(score)
  let peer: Peer | undefined
  let stopped = false
  let deadline: number | undefined
  let retry: number | undefined
  let attempts = 0
  let status: HostState['status'] = 'connecting'
  const guests = new Map<DataConnection, Guest>()
  const count = () => Array.from(guests.values()).filter((g) => g.state === 'ready').length
  function notify() {
    if (!stopped)
      report({
        status,
        count: count(),
        link: status === 'online' ? link : '',
        seats: seats.list(),
        reminders: seats.reminderStatus(),
      })
  }

  function push(c: DataConnection, guest: Guest) {
    if (guest.state !== 'ready' || stopped) return
    if (!guest.device) return send(c, 'score:' + snapshot)
    const access = seats.access(guest.device)
    access.saved = guest.savedVersion === access.version && access.version !== 0
    access.error = guest.error ?? null
    send(c, 'table:{"score":' + snapshot + ',"access":' + JSON.stringify(access) + '}')
  }
  function broadcast() {
    for (const [c, guest] of guests) push(c, guest)
  }
  function handle(c: DataConnection, guest: Guest, data: string) {
    if (guest.device && /^received:[1-9]\d{0,15}$/.test(data)) {
      if (seats.acknowledge(guest.device, Number(data.slice(9)))) notify()
      return
    }
    if (!guest.device || data.length > 512 || !data.startsWith('player:')) return drop(c, 'denied')
    let input: unknown
    try {
      input = JSON.parse(data.slice(7))
    } catch {
      return drop(c, 'denied')
    }
    const result = seats.receive(guest.device, input)
    guest.error = undefined
    guest.savedVersion = undefined
    if (result.kind === 'error') {
      guest.error = result.error
      push(c, guest)
    } else if (result.kind === 'save') {
      apply(result.seat, result.entry)
      guest.savedVersion = seats.access(guest.device).version
      push(c, guest)
    } else {
      broadcast()
      notify()
    }
  }

  function drop(c: DataConnection, reason?: 'denied' | 'full') {
    const guest = guests.get(c)
    if (!guest || !guests.delete(c)) return
    if (guest.device) {
      seats.disconnect(guest.device)
      broadcast()
    }
    if (reason) finish(c, reason)
    else c.close()
    notify()
  }

  function accept(c: DataConnection, key: CryptoKey) {
    if (stopped || c.label !== label || c.serialization !== 'raw' || guests.size >= maxViewers * 2) {
      c.close()
      return
    }
    const nonce = randomHex()
    const guest: Guest = { state: 'waiting', deadline: Date.now() + 20000 }
    guests.set(c, guest)
    // Ältere App-Versionen bleiben über die bisherige Nur-Lese-Verbindung kompatibel.
    const supportsEntry = c.metadata?.entry === true
    c.on('open', () => send(c, (supportsEntry ? 'challenge2:' : 'challenge:') + nonce))
    c.on('close', () => drop(c))
    c.on('error', () => drop(c))
    c.on('data', async (data) => {
      if (stopped || !guests.has(c)) return
      if (guest.state === 'ready' && data === 'pong') {
        guest.deadline = Date.now() + 45000
        return
      }
      if (guest.state === 'ready' && typeof data === 'string') return handle(c, guest, data)
      if (guest.state !== 'waiting' || typeof data !== 'string' || data.length > 100) return drop(c, 'denied')
      const proofParts = /^proof:([a-zA-Z0-9+/]{43}=)(?:\.([a-f0-9]{32}))?$/.exec(data)
      if (!proofParts || supportsEntry !== !!proofParts[2]) return drop(c, 'denied')
      const device = proofParts[2]
      guest.state = 'checking'
      try {
        const proof = Uint8Array.from(atob(proofParts[1]), (char) => char.charCodeAt(0))
        const ok = await crypto.subtle.verify(
          'HMAC',
          key,
          proof,
          challenge(host, c.peer, nonce + (device ?? '')),
        )
        if (stopped || !guests.has(c)) return
        if (!ok) return drop(c, 'denied')
        if (device) {
          for (const [previous, other] of guests) {
            if (other.device === device) {
              guests.delete(previous)
              finish(previous, 'ended')
            }
          }
        }
        if (count() >= maxViewers) return drop(c, 'full')
        guest.state = 'ready'
        guest.deadline = Date.now() + 45000
        guest.device = device
        push(c, guest)
        notify()
      } catch {
        drop(c, 'denied')
      }
    })
  }
  const heartbeat = window.setInterval(() => {
    for (const [c, guest] of guests) {
      if (guest.deadline < Date.now()) drop(c)
      else if (guest.state === 'ready') send(c, 'ping')
    }
  }, 8000)

  function stop() {
    if (stopped) return
    stopped = true
    clearTimeout(deadline)
    clearTimeout(retry)
    clearInterval(heartbeat)
    for (const [c, guest] of guests) {
      if (guest.state === 'ready') send(c, 'ended')
    }
    guests.clear()
    const current = peer
    if (current) window.setTimeout(() => current.destroy(), 250)
  }
  function failed() {
    if (stopped) return
    stop()
    report({ status: 'failed', link: '', count: 0, seats: [], reminders: [] })
  }
  async function connect() {
    try {
      const [{ default: Peer }, key] = await Promise.all([import('peerjs'), roomKey(secret)])
      if (stopped) return
      const current = (peer = new Peer(host))
      current.on('open', () => {
        clearTimeout(deadline)
        clearTimeout(retry)
        status = 'online'
        attempts = 0
        notify()
      })
      current.on('connection', (c) => accept(c, key))
      current.on('call', (call) => call.close())
      current.on('close', failed)
      current.on('error', (error) => {
        if (!['network', 'socket-closed', 'socket-error', 'webrtc', 'peer-unavailable'].includes(error.type))
          failed()
      })
      current.on('disconnected', () => {
        if (stopped) return
        status = 'interrupted'
        notify()
        clearTimeout(retry)
        clearTimeout(deadline)
        deadline = window.setTimeout(failed, 20000)
        if (++attempts > 4) return failed()
        retry = window.setTimeout(() => {
          if (stopped || !current.disconnected) return
          try {
            current.reconnect()
          } catch {
            failed()
          }
        }, 1000 * attempts)
      })
    } catch {
      failed()
    }
  }
  if (!navigator.onLine || !window.RTCPeerConnection || !crypto.subtle) failed()
  else {
    deadline = window.setTimeout(failed, 20000)
    void connect()
  }
  return {
    stop,
    remind() {
      if (stopped) return
      seats.remind()
      for (const [c, guest] of guests) {
        if (guest.device && seats.access(guest.device).reminder) push(c, guest)
      }
      notify()
    },
    decide(id: number, allow: boolean) {
      if (stopped) return
      const revoke = seats.list().find((a) => a.id === id)?.approved
      const device = seats.decide(id, allow)
      if (!device) return
      for (const guest of guests.values()) {
        if (guest.device === device)
          guest.error = allow
            ? undefined
            : revoke
              ? 'Der Spielleiter hat deinen Zugriff beendet. Du kannst weiter zuschauen.'
              : 'Der Spielleiter hat die Anfrage abgelehnt. Du kannst einen anderen Platz wählen.'
      }
      broadcast()
      notify()
    },
    update(next: LiveScore, historyChanged: boolean) {
      if (stopped) return
      const text = JSON.stringify(next)
      if (text === snapshot && !historyChanged) return
      seats.update(next, historyChanged)
      if (historyChanged) for (const guest of guests.values()) guest.error = undefined
      snapshot = text
      broadcast()
      notify()
    },
  }
}

export function watch(
  invitation: Invitation,
  report: (status: WatchState, score?: LiveScore, access?: PlayerAccess) => void,
) {
  const { host, secret } = invitation
  const device = deviceId(host)
  let channel: DataConnection | undefined
  let stopped = false
  let peer: Peer | undefined
  let deadline: number | undefined
  let retry: number | undefined
  let attempts = 0
  function disconnect() {
    const current = peer
    peer = undefined
    channel = undefined
    clearTimeout(deadline)
    clearTimeout(retry)
    current?.destroy()
  }
  function stop() {
    stopped = true
    disconnect()
  }
  function end(status: WatchState) {
    if (stopped) return
    stop()
    report(status)
  }
  function reconnect() {
    if (stopped) return
    disconnect()
    if (++attempts > 3) return end('unavailable')
    report('interrupted')
    retry = window.setTimeout(connect, 1000 * attempts)
  }
  function expectTraffic(ms: number) {
    clearTimeout(deadline)
    deadline = window.setTimeout(reconnect, ms)
  }

  async function connect() {
    if (stopped) return
    const guest = randomId()
    try {
      const [{ default: Peer }, key] = await Promise.all([import('peerjs'), roomKey(secret)])
      if (stopped) return
      expectTraffic(18000)
      const current = (peer = new Peer(guest))
      let connected = false
      const lost = () => {
        if (current === peer) reconnect()
      }
      current.on('connection', (c) => c.close())
      current.on('call', (call) => call.close())
      current.on('close', lost)
      current.on('error', () => {
        if (!connected) lost()
      })
      current.on('disconnected', () => {
        if (!connected) lost()
      })
      current.on('open', () => {
        if (current !== peer) return
        const c = current.connect(host, {
          label,
          serialization: 'raw',
          reliable: true,
          metadata: { entry: true },
        })
        c.on('error', lost)
        c.on('close', lost)
        let answered = false
        let lastReminder: number | undefined
        c.on('data', async (data) => {
          if (current !== peer || typeof data !== 'string') return
          if (data === 'ended' || data === 'full' || data === 'denied') return end(data)
          if (data === 'ping' && connected) {
            expectTraffic(35000)
            send(c, 'pong')
            return
          }
          try {
            if (!answered && /^challenge2?:[a-f0-9]{32}$/.test(data)) {
              answered = true
              const supportsEntry = data.startsWith('challenge2:')
              const nonce = data.slice(data.indexOf(':') + 1)
              const signed = await crypto.subtle.sign(
                'HMAC',
                key,
                challenge(host, guest, nonce + (supportsEntry ? device : '')),
              )
              if (current === peer)
                send(
                  c,
                  'proof:' +
                    btoa(String.fromCharCode(...new Uint8Array(signed))) +
                    (supportsEntry ? '.' + device : ''),
                )
              return
            }
            if (answered && data.startsWith('table:') && data.length <= 256 * 1024) {
              const value = JSON.parse(data.slice(6))
              if (isLiveScore(value?.score) && isPlayerAccess(value.access, value.score)) {
                attempts = 0
                connected = true
                channel = c
                expectTraffic(35000)
                report('live', value.score, value.access)
                const id = value.access.reminder
                if (id !== undefined && id !== lastReminder) {
                  lastReminder = id
                  send(c, 'received:' + id)
                }
                return
              }
            }
            if (answered && data.startsWith('score:') && data.length <= 256 * 1024) {
              const value: unknown = JSON.parse(data.slice(6))
              if (isLiveScore(value)) {
                attempts = 0
                connected = true
                expectTraffic(35000)
                report('live', value)
                return
              }
            }
          } catch {
            /* Unlesbaren Spielstand verwerfen. */
          }
          end('unavailable')
        })
      })
    } catch {
      end('unavailable')
    }
  }
  if (!navigator.onLine || !window.RTCPeerConnection || !crypto.subtle) end('unavailable')
  else void connect()
  return {
    stop,
    submit(request: PlayerRequest) {
      if (stopped || !channel?.open) return false
      send(channel, 'player:' + JSON.stringify(request))
      return true
    },
  }
}
