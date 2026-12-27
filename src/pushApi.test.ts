import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sendNotification } from 'web-push'
import api from '../api/push'

vi.mock('web-push', () => ({ sendNotification: vi.fn() }))
const send = vi.mocked(sendNotification)
const origin = 'https://phase10-super-punkte-rechner.vercel.app'
const id = 'a0'.repeat(16)
// Öffentliche Testpunkte aus RFC 8291, Anhang A. Der Versand bleibt vollständig simuliert.
const publicKey = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'
const keys = {
  auth: Buffer.alloc(16, 1).toString('base64url'),
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
}
const endpoint = 'https://web.push.apple.com/Beispiel'
const subscription = { endpoint, keys, expirationTime: null }
const registration = { action: 'register', subscription, id }

function post(body: unknown, headers: HeadersInit = { origin }, host = origin) {
  return api.fetch(
    new Request(host + '/api/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  )
}

async function register(url = endpoint) {
  const response = await post({ ...registration, subscription: { ...subscription, endpoint: url } })
  expect(response.status).toBe(200)
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  return (await response.json()) as { ticket: string; expires: number }
}

const remind = (ticket: string) => post({ action: 'remind', ticket })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(1_800_000_000_123)
  vi.stubEnv('PUSH_PUBLIC_KEY', publicKey)
  vi.stubEnv('PUSH_PRIVATE_KEY', Buffer.alloc(32, 2).toString('base64url'))
  vi.stubEnv('PUSH_TICKET_KEY', Buffer.alloc(32, 3).toString('base64url'))
  vi.stubEnv('VERCEL', undefined)
  vi.stubEnv('VERCEL_URL', undefined)
  send.mockReset().mockResolvedValue({ statusCode: 201, body: '', headers: {} })
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

describe('Push-API', () => {
  it('gibt nur den öffentlichen Schlüssel heraus und reagiert auf unvollständige Konfiguration', async () => {
    const get = () => api.fetch(new Request(origin + '/api/push'))
    const response = await get()
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(await response.json()).toEqual({ publicKey })
    for (const name of ['PUSH_PUBLIC_KEY', 'PUSH_PRIVATE_KEY', 'PUSH_TICKET_KEY']) {
      const previous = process.env[name]
      vi.stubEnv(name, 'zu kurz')
      expect((await get()).status).toBe(503)
      expect((await post(registration)).status).toBe(503)
      vi.stubEnv(name, previous)
    }
  })

  it('akzeptiert ausschließlich dieselbe Herkunft auf dem eigenen Host oder lokal', async () => {
    const preview = 'https://vorschau.vercel.app'
    const local = 'http://127.0.0.1:3000'
    expect((await post(registration, {})).status).toBe(403)
    expect((await post(registration, { origin: preview })).status).toBe(403)
    expect((await post(registration, { origin, host: 'fremd.example' })).status).toBe(403)
    expect((await post(registration, { origin, 'sec-fetch-site': 'cross-site' })).status).toBe(403)
    expect((await post(registration, { origin: preview }, preview)).status).toBe(403)
    expect((await post(registration, { origin: local }, local)).status).toBe(200)
    vi.stubEnv('VERCEL', '1')
    vi.stubEnv('VERCEL_ENV', 'production')
    vi.stubEnv('VERCEL_URL', 'vorschau.vercel.app')
    expect((await post(registration, { origin: local }, local)).status).toBe(403)
    expect((await post(registration, { origin: preview }, preview)).status).toBe(200)
    expect((await api.fetch(new Request('https://fremd.example/api/push'))).status).toBe(403)
  })

  it.each([
    'https://fcm.googleapis.com/fcm/send/abc123:abc-_789',
    'https://fcm.googleapis.com/wp/example',
    'https://web.push.apple.com/Qabc-123_456',
    'https://updates.push.services.mozilla.com/wpush/v2/aBC-123_456',
    'https://wns2-db5p.notify.windows.com/w/?token=abc%2Fdef%3D',
  ])('stellt ein opakes Ticket für %s aus und sendet nur die feste Erinnerung', async (url) => {
    const { ticket, expires } = await register(url)
    expect(expires).toBe(Date.now() + 43_200_000)
    expect(ticket.length).toBeLessThanOrEqual(4096)
    expect(ticket).not.toContain(id)
    expect(ticket).not.toContain(keys.auth)
    expect(ticket).not.toContain(url)
    expect(send).not.toHaveBeenCalled()
    const response = await remind(ticket)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true })
    expect(send).toHaveBeenCalledExactlyOnceWith(
      { ...subscription, endpoint: url },
      JSON.stringify({ type: 'remind', id }),
      {
        vapidDetails: { subject: origin + '/', publicKey, privateKey: process.env.PUSH_PRIVATE_KEY },
        TTL: 90,
        urgency: 'high',
        topic: 'phase10-remind',
        timeout: 8000,
      },
    )
  })

  it('weist unbekannte Ziele, ungültige Schlüssel und abgelaufene Abos ab', async () => {
    for (const url of [
      'http://web.push.apple.com/abc',
      'https://127.0.0.1/a',
      'https://web.push.apple.com.example/abc',
      'https://web.push.apple.com@fremd.example/abc',
      'https://web.push.apple.com:444/abc',
      'https://web.push.apple.com/abc#teil',
      'https://fcm.googleapis.com/anderer-dienst/abc',
      'https://fcm.googleapis.com/fcm/send/../abc',
      'https://updates.push.services.mozilla.com/wpush/v2/abc?ziel=123',
      'https://fremdnotify.windows.com/w/?token=abc',
      endpoint + 'x'.repeat(2048),
    ]) {
      expect((await post({ ...registration, subscription: { endpoint: url, keys } })).status).toBe(410)
    }
    for (const invalid of [
      { expirationTime: Date.now() },
      { keys: { ...keys, auth: 'abc' } },
      { keys: { ...keys, p256dh: Buffer.alloc(65, 4).toString('base64url') } },
      { seat: 1 },
    ]) {
      expect((await post({ ...registration, subscription: { ...subscription, ...invalid } })).status).toBe(
        410,
      )
    }
    expect(send).not.toHaveBeenCalled()
  })

  it('prüft Ticketbindung und Ablaufzeit auf die Millisekunde', async () => {
    const { ticket, expires } = await register()
    const parts = ticket.split('.')
    parts[3] = (parts[3][0] === 'A' ? 'B' : 'A') + parts[3].slice(1)
    expect((await remind(parts.join('.'))).status).toBe(410)
    expect((await post({ action: 'remind', ticket, id })).status).toBe(400)
    vi.setSystemTime(expires)
    expect((await remind(ticket)).status).toBe(410)
    expect(send).not.toHaveBeenCalled()
  })

  it('begrenzt die Freigabe und die Zustellzeit auf die Restlaufzeit des Abos', async () => {
    const expirationTime = Date.now() + 12_500
    const short = { ...subscription, endpoint: endpoint + '-kurz', expirationTime }
    const response = await post({ ...registration, subscription: short })
    const { ticket, expires } = await response.json()
    expect(expires).toBe(expirationTime)
    expect((await remind(ticket)).status).toBe(200)
    expect(send.mock.calls[0][2]?.TTL).toBe(12)
    vi.setSystemTime(expirationTime - 300)
    expect((await post({ action: 'test', ticket })).status).toBe(200)
    expect(send.mock.calls[1][2]?.TTL).toBe(0)
    vi.setSystemTime(expirationTime)
    expect((await remind(ticket)).status).toBe(410)
    expect((await post({ action: 'test', ticket })).status).toBe(410)
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('begrenzt wiederholte Erinnerungen je Abo auch über verschiedene Tickets', async () => {
    const a = await register(endpoint + '-limit')
    const b = await register(endpoint + '-limit')
    const responses = await Promise.all([remind(a.ticket), remind(b.ticket)])
    expect(responses.map((r) => r.status).sort()).toEqual([200, 429])
    expect(send).toHaveBeenCalledTimes(1)
    vi.setSystemTime(Date.now() + 5000)
    expect((await remind(b.ticket)).status).toBe(200)
  })

  it('versendet Tests und Erinnerungen getrennt mit jeweils fünf Sekunden Pause pro Abo', async () => {
    const url = endpoint + '-test'
    const { ticket } = await register(url)
    const second = await register(url)
    const response = await post({ action: 'test', ticket })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true })
    expect(send).toHaveBeenCalledExactlyOnceWith(
      { ...subscription, endpoint: url },
      JSON.stringify({ type: 'test', id }),
      {
        vapidDetails: { subject: origin + '/', publicKey, privateKey: process.env.PUSH_PRIVATE_KEY },
        TTL: 90,
        urgency: 'high',
        topic: 'phase10-test',
        timeout: 8000,
      },
    )
    expect((await post({ action: 'test', ticket: second.ticket })).status).toBe(429)
    expect((await remind(ticket)).status).toBe(200)
    expect((await remind(second.ticket)).status).toBe(429)
    expect(send).toHaveBeenCalledTimes(2)
    vi.setSystemTime(Date.now() + 5000)
    expect((await remind(ticket)).status).toBe(200)
    expect((await post({ action: 'test', ticket })).status).toBe(200)
  })

  it('verlangt auch für Tests ein gültiges Ticket ohne Freitext oder weitere Felder', async () => {
    const { ticket, expires } = await register()
    expect((await post({ action: 'test', ticket }, {})).status).toBe(403)
    expect((await post({ action: 'test', ticket, message: 'frei' })).status).toBe(400)
    expect((await post({ action: 'test', ticket, id })).status).toBe(400)
    expect((await post({ action: 'test', ticket: 'ungültig' })).status).toBe(410)
    vi.setSystemTime(expires)
    expect((await post({ action: 'test', ticket })).status).toBe(410)
    expect(send).not.toHaveBeenCalled()
  })

  it('drosselt eine einzelne IP für höchstens eine Minute', async () => {
    const get = (ip: string) =>
      api.fetch(new Request(origin + '/api/push', { headers: { 'x-vercel-forwarded-for': ip } }))
    for (let i = 0; i < 120; i++) expect((await get('192.0.2.1')).status).toBe(200)
    expect((await get('192.0.2.1')).status).toBe(429)
    expect((await get('192.0.2.2')).status).toBe(200)
    vi.setSystemTime(Date.now() + 60_000)
    expect((await get('192.0.2.1')).status).toBe(200)
  })

  it.each([
    [404, 410],
    [410, 410],
    [429, 429],
    [302, 502],
    [503, 502],
  ])(
    'behandelt Anbietercode %i ohne Weiterleitung und ohne private Fehlerdetails',
    async (statusCode, status) => {
      const { ticket } = await register(endpoint + '-' + statusCode)
      send.mockRejectedValueOnce({ statusCode, endpoint, body: 'privat' })
      const response = await remind(ticket)
      expect(response.status).toBe(status)
      expect(response.headers.get('Cache-Control')).toBe('no-store')
      expect(await response.json()).toEqual({ ok: false })
      expect(send).toHaveBeenCalledTimes(1)
    },
  )

  it('begrenzt Methoden, Anfrageformat, Eingabefelder und Länge', async () => {
    expect((await api.fetch(new Request(origin + '/api/push', { method: 'PUT' }))).status).toBe(405)
    expect((await post(registration, { origin, 'Content-Type': 'text/plain' })).status).toBe(415)
    expect((await post('kein JSON')).status).toBe(400)
    expect((await post('ü'.repeat(4096))).status).toBe(413)
    expect((await remind('a'.repeat(4097))).status).toBe(413)
    expect((await post({ ...registration, id: id.toUpperCase() })).status).toBe(400)
    expect((await post({ ...registration, name: 'Spieler' })).status).toBe(400)
    expect((await post({ action: 'remind', ticket: 'xyz', message: 'frei' })).status).toBe(400)
    expect(send).not.toHaveBeenCalled()
  })
})

describe('Push-Worker', () => {
  function worker() {
    const events: Record<string, (event: object) => void> = {}
    const showNotification = vi.fn().mockResolvedValue(undefined)
    const openWindow = vi.fn().mockResolvedValue(undefined)
    const self = {
      addEventListener(name: string, handler: (event: object) => void) {
        events[name] = handler
      },
      registration: { showNotification },
      clients: { matchAll: async () => [], openWindow },
    }
    const source = readFileSync(new URL('../public/push-worker.js', import.meta.url), 'utf8')
    runInNewContext(source, { self })
    return { events, showNotification, openWindow }
  }

  it('meldet die Testfunktion und zeigt beide Benachrichtigungen getrennt an', async () => {
    const { events, showNotification, openWindow } = worker()
    const postMessage = vi.fn()
    events.message({ data: 'phase10-push-ready', ports: [{ postMessage }] })
    expect(postMessage).toHaveBeenCalledWith('ready-test')
    const waitUntil = vi.fn()
    for (const type of ['remind', 'test']) {
      events.push({ data: { json: () => ({ type, id }) }, waitUntil })
    }
    expect(showNotification).toHaveBeenNthCalledWith(
      1,
      'Phase 10',
      expect.objectContaining({
        body: 'Bitte trage deine Punkte ein. Tippe hier, um zum Spieltisch zurückzukehren.',
        tag: 'phase10-' + id,
        data: { id },
      }),
    )
    expect(showNotification).toHaveBeenNthCalledWith(
      2,
      'Phase 10 · Testnachricht',
      expect.objectContaining({
        body: 'Push funktioniert auf diesem Gerät. Du musst keine Punkte eintragen.',
        tag: 'phase10-test-' + id,
        data: { id },
      }),
    )
    const close = vi.fn()
    events.notificationclick({
      notification: { data: showNotification.mock.calls[1][1].data, close },
      waitUntil,
    })
    await waitUntil.mock.lastCall?.[0]
    expect(close).toHaveBeenCalledOnce()
    expect(openWindow).toHaveBeenCalledExactlyOnceWith('/#push=' + id)
  })

  it('ignoriert ungültige Kennungen und unbekannte Nachrichtentypen', () => {
    const { events, showNotification } = worker()
    for (const payload of [{ type: 'test', id: 'ungültig' }, { type: 'fremd', id }, null]) {
      events.push({ data: { json: () => payload }, waitUntil: vi.fn() })
    }
    expect(showNotification).not.toHaveBeenCalled()
  })
})
