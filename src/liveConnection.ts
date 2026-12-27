import type { DataConnection, Peer } from 'peerjs'
import { isLiveScore, type LiveScore } from './liveScore'

export const maxViewers = 8
export type Invitation = { host: string; secret: string }
export type HostState = {
  status: 'connecting' | 'online' | 'interrupted' | 'failed'
  count: number
  link: string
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

type Guest = { state: 'waiting' | 'checking' | 'ready'; deadline: number }

export function startSharing(score: LiveScore, report: (state: HostState) => void) {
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
    if (!stopped) report({ status, count: count(), link: status === 'online' ? link : '' })
  }

  function drop(c: DataConnection, reason?: 'denied' | 'full') {
    if (!guests.delete(c)) return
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
    c.on('open', () => send(c, 'challenge:' + nonce))
    c.on('close', () => drop(c))
    c.on('error', () => drop(c))
    c.on('data', async (data) => {
      if (stopped || !guests.has(c)) return
      if (guest.state === 'ready' && data === 'pong') {
        guest.deadline = Date.now() + 45000
        return
      }
      // Es gibt keinen Nachrichtentyp, der Eingaben oder Änderungen zulässt.
      if (guest.state !== 'waiting' || typeof data !== 'string' || !/^proof:[a-zA-Z0-9+/]{43}=$/.test(data))
        return drop(c, 'denied')
      guest.state = 'checking'
      try {
        const proof = Uint8Array.from(atob(data.slice(6)), (char) => char.charCodeAt(0))
        const ok = await crypto.subtle.verify('HMAC', key, proof, challenge(host, c.peer, nonce))
        if (stopped || !guests.has(c)) return
        if (!ok) return drop(c, 'denied')
        if (count() >= maxViewers) return drop(c, 'full')
        guest.state = 'ready'
        guest.deadline = Date.now() + 45000
        send(c, 'score:' + snapshot)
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
    report({ status: 'failed', link: '', count: 0 })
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
    update(next: LiveScore) {
      if (stopped) return
      const text = JSON.stringify(next)
      if (text === snapshot) return
      snapshot = text
      for (const [c, guest] of guests) if (guest.state === 'ready') send(c, 'score:' + snapshot)
    },
  }
}

export function watch(invitation: Invitation, report: (status: WatchState, score?: LiveScore) => void) {
  const { host, secret } = invitation
  let stopped = false
  let peer: Peer | undefined
  let deadline: number | undefined
  let retry: number | undefined
  let attempts = 0
  function disconnect() {
    const current = peer
    peer = undefined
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
        const c = current.connect(host, { label, serialization: 'raw', reliable: true })
        c.on('error', lost)
        c.on('close', lost)
        let answered = false
        c.on('data', async (data) => {
          if (current !== peer || typeof data !== 'string') return
          if (data === 'ended' || data === 'full' || data === 'denied') return end(data)
          if (data === 'ping' && connected) {
            expectTraffic(35000)
            send(c, 'pong')
            return
          }
          try {
            if (!answered && /^challenge:[a-f0-9]{32}$/.test(data)) {
              answered = true
              const signed = await crypto.subtle.sign('HMAC', key, challenge(host, guest, data.slice(10)))
              if (current === peer) send(c, 'proof:' + btoa(String.fromCharCode(...new Uint8Array(signed))))
              return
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
  return stop
}
