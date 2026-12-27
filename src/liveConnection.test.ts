import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { startSharing, watch } from './liveConnection'
import { liveScore } from './liveScore'
import { fresh, start } from './store'

// Nur lokale Ereignisse. Weder PeerJS noch ein Push-Dienst werden verbunden.
const peers: LocalPeer[] = []
class LocalPeer extends EventEmitter {
  channel = Object.assign(new EventEmitter(), {
    label: 'phase10-spectator-v1',
    serialization: 'raw',
    open: true,
    send: vi.fn(),
    close: vi.fn(),
  })
  constructor() {
    super()
    peers.push(this)
  }
  connect() {
    return this.channel
  }
  destroy() {
    this.emit('close')
  }
}
vi.mock('peerjs', () => ({ default: LocalPeer }))

const score = liveScore(start(fresh().setup))
const invitation = { host: 'lokal', secret: 'test' }
const visible = Object.assign(new EventTarget(), { hidden: false })
const getRegistration = vi.fn(async () => undefined)
let cleanup: (() => void) | undefined

beforeEach(() => {
  visible.hidden = false
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('document', visible)
  vi.stubGlobal('localStorage', { getItem: () => null })
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn() })
  vi.stubGlobal('location', { origin: 'https://tisch.invalid', pathname: '/' })
  vi.stubGlobal('navigator', { onLine: true, serviceWorker: { getRegistration } })
  vi.stubGlobal('RTCPeerConnection', class {})
})

afterEach(() => {
  cleanup?.()
  cleanup = undefined
  peers.length = 0
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

async function connected(legacy = false) {
  await vi.waitFor(() => expect(peers).toHaveLength(1))
  const [peer] = peers
  peer.emit('open')
  const { channel } = peer
  channel.emit('data', (legacy ? 'challenge:' : 'challenge2:') + '0'.repeat(32))
  await vi.waitFor(() => expect(channel.send).toHaveBeenCalledTimes(1))
  channel.send.mockClear()
  return channel
}

it('bereinigt alte Hinweise einmal und quittiert keine zurückgenommene Erinnerung', async () => {
  const viewer = watch(invitation, vi.fn())
  cleanup = viewer.stop
  const channel = await connected()
  const send = (reminder?: number) => {
    const access = {
      assignment: { id: 1, seat: 0, approved: true, code: '1000' },
      version: 2,
      saved: false,
      error: null,
      taken: [0],
      pushId: 'a'.repeat(32),
      reminder,
    }
    channel.emit('data', 'table:' + JSON.stringify({ score, access }))
  }
  send(3)
  expect(channel.send).toHaveBeenCalledWith('received:3')
  send()
  const calls = getRegistration.mock.calls.length
  send()
  send()
  expect(getRegistration).toHaveBeenCalledTimes(calls)
  visible.hidden = true
  send(4)
  send()
  expect(getRegistration).toHaveBeenCalledTimes(calls + 1)
  visible.hidden = false
  visible.dispatchEvent(new Event('visibilitychange'))
  expect(channel.send).toHaveBeenCalledTimes(1)
  visible.hidden = true
  send(5)
  viewer.stop()
  visible.hidden = false
  visible.dispatchEvent(new Event('visibilitychange'))
  expect(channel.send).toHaveBeenCalledTimes(1)
})

it('behält die frühere reine Ansicht ohne Schreibrechte bis zum Freigabeende bei', async () => {
  const report = vi.fn()
  const viewer = watch(invitation, report)
  cleanup = viewer.stop
  const channel = await connected(true)
  const snapshot = 'score:' + JSON.stringify(score)
  channel.emit('data', snapshot)
  expect(report).toHaveBeenLastCalledWith('live', score)
  expect(viewer.submit({ action: 'request', seat: 0 })).toBe(false)
  channel.emit('data', 'ended')
  channel.emit('data', snapshot)
  expect(report).toHaveBeenLastCalledWith('ended')
  expect(channel.send).not.toHaveBeenCalled()
})

it('schließt einen erst nach Freigabeende geöffneten Kanal ohne weitere Nachrichten', async () => {
  const session = startSharing(score, vi.fn(), vi.fn())
  cleanup = session.stop
  await vi.waitFor(() => expect(peers).toHaveLength(1))
  const [peer] = peers
  peer.emit('open')
  peer.emit('connection', peer.channel)
  session.stop()
  peer.channel.emit('open')
  expect(peer.channel.send).not.toHaveBeenCalled()
  expect(peer.channel.close).toHaveBeenCalled()
})
