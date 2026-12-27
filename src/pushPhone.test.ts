import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearNotice, forgetPush, lifetime, pushSeat, registerPhone, resolvePush } from './pushPhone'

const storageKey = 'phase10-push-seats'
const hash = '#live=P10-' + 'a'.repeat(32) + '.' + 'b'.repeat(32)
const device = 'c'.repeat(32)
const id = 'd'.repeat(32)
const ticket = 'x'.repeat(100)
const seat = { hash, device, id, expires: Date.now() + 60_000 }
const other = { ...seat, hash: hash.replaceAll('a', 'f'), id: 'e'.repeat(32) }

// Browser, Anmeldedienst und Push-Abo sind rein lokale Attrappen.
function phone(seats: unknown[] = []) {
  let saved: string | null = seats.length ? JSON.stringify(seats) : null
  const storage = {
    getItem: (key: string) => (key === storageKey ? saved : null),
    setItem: vi.fn((key: string, value: string) => {
      if (key === storageKey) saved = value
    }),
    removeItem: (key: string) => {
      if (key === storageKey) saved = null
    },
  }
  const notifications = ['phase10-' + id, 'phase10-test-' + id, 'phase10-' + other.id].map((tag) => ({
    tag,
    close: vi.fn(),
  }))
  const previous = { expirationTime: seat.expires, unsubscribe: vi.fn(async () => true) }
  const fresh = { expirationTime: seat.expires, unsubscribe: vi.fn(async () => true) }
  const manager = {
    getSubscription: vi.fn(async () => (seats.length ? previous : null)),
    subscribe: vi.fn(async () => fresh),
  }
  const registration = {
    active: {
      postMessage: vi.fn((_message: string, [port]: MessagePort[]) => {
        port.postMessage('ready-test')
        port.close()
      }),
    },
    getNotifications: async () => notifications,
    pushManager: manager,
  }
  const serviceWorker = {
    ready: Promise.resolve(registration),
    getRegistration: async () => registration,
  }
  const permission = { permission: 'granted', requestPermission: vi.fn(async () => 'denied') }
  const register = vi.fn(async () => Response.json({ ticket, expires: seat.expires }))
  const request = vi.fn(async (_path: string, options: RequestInit) =>
    options.method === 'POST' ? register() : Response.json({ publicKey: 'A'.repeat(87) }),
  )
  vi.stubGlobal('localStorage', storage)
  vi.stubGlobal('Notification', permission)
  vi.stubGlobal('navigator', { serviceWorker })
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('fetch', request)
  return { storage, notifications, previous, fresh, manager, permission, register, request, registration }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Gespeicherte Push-Plätze', () => {
  it('übernimmt bestehende Plätze, aber keine ungültigen oder zu lange gültigen Einträge', () => {
    const { storage, previous } = phone([
      seat,
      { ...other, id: [other.id] },
      { ...other, device: [device] },
      { ...other, hash: [other.hash] },
      { ...other, expires: Date.now() + 2 * lifetime },
    ])
    expect(resolvePush('#push=' + id)).toBe(hash)
    expect(pushSeat(hash)).toEqual(seat)
    expect(resolvePush('#push=' + other.id)).toBe('#live')
    expect(storage.getItem(storageKey)).toBe(JSON.stringify([seat]))
    expect(previous.unsubscribe).not.toHaveBeenCalled()
  })

  it('schließt beim Bestätigen nur die Erinnerung, beim Entzug auch den Test für genau diesen Platz', async () => {
    const { notifications, previous } = phone([seat, other])
    const [reminder, test, unrelated] = notifications
    clearNotice(id)
    await vi.waitFor(() => expect(reminder.close).toHaveBeenCalledOnce())
    expect(test.close).not.toHaveBeenCalled()
    forgetPush(hash, device)
    await vi.waitFor(() => expect(test.close).toHaveBeenCalledOnce())
    expect(unrelated.close).not.toHaveBeenCalled()
    expect(resolvePush('#push=' + id)).toBe('#live')
    expect(resolvePush('#push=' + other.id)).toBe(other.hash)
    expect(previous.unsubscribe).not.toHaveBeenCalled()
  })

  it.each(['abgelaufen', 'denied', 'default'])('bereinigt den letzten Platz bei %s', async (reason) => {
    const expired = reason === 'abgelaufen'
    const { storage, permission, previous, notifications } = phone([expired ? { ...seat, expires: 1 } : seat])
    if (!expired) permission.permission = reason
    expect(resolvePush('#push=' + id)).toBe('#live')
    expect(storage.getItem(storageKey)).toBeNull()
    await vi.waitFor(() => expect(previous.unsubscribe).toHaveBeenCalledOnce())
    expect(notifications[0].close).toHaveBeenCalledOnce()
    expect(notifications[1].close).toHaveBeenCalledOnce()
    expect(notifications[2].close).not.toHaveBeenCalled()
    expect(permission.requestPermission).not.toHaveBeenCalled()
  })

  it('prüft vor einer verzögerten Abmeldung erneut, ob ein anderer Tab einen Platz gespeichert hat', async () => {
    const { storage, manager, previous } = phone([seat])
    manager.getSubscription.mockImplementationOnce(async () => {
      storage.setItem(storageKey, JSON.stringify([other]))
      return previous
    })
    forgetPush(hash, device)
    await vi.waitFor(() => expect(manager.getSubscription).toHaveBeenCalledOnce())
    expect(previous.unsubscribe).not.toHaveBeenCalled()
    expect(pushSeat(other.hash)).toEqual(other)
  })
})

describe('Push-Aktivierung', () => {
  it('ersetzt ein abgelaufenes Abo und speichert nur die Daten für die lokale Rückkehr', async () => {
    const { storage, previous, manager, request } = phone([other])
    previous.expirationTime = Date.now()
    const pass = await registerPhone(hash, device)
    expect(previous.unsubscribe).toHaveBeenCalledOnce()
    expect(manager.subscribe).toHaveBeenCalledOnce()
    expect(request).toHaveBeenCalledTimes(2)
    const body = JSON.parse(String(request.mock.calls[1][1].body))
    expect(body).toEqual({ action: 'register', subscription: { expirationTime: seat.expires }, id: pass.id })
    expect(JSON.parse(storage.getItem(storageKey)!)).toEqual([
      other,
      { id: pass.id, hash, device, expires: pass.expires },
    ])
    expect(resolvePush('#push=' + pass.id)).toBe(hash)
  })

  it.each([410, 429, 502])('meldet ein gerade angelegtes Abo bei HTTP %i wieder ab', async (status) => {
    const { fresh, register, storage } = phone()
    register.mockResolvedValueOnce(Response.json({ ok: false }, { status }))
    await expect(registerPhone(hash, device)).rejects.toThrow(status === 410 ? 'registration' : 'service')
    expect(fresh.unsubscribe).toHaveBeenCalledOnce()
    expect(storage.getItem(storageKey)).toBeNull()
  })

  it('räumt bei einem Netzfehler oder einem schon abgelaufenen Ticket auf', async () => {
    const { fresh, register, storage } = phone()
    register.mockRejectedValueOnce(new Error('offline'))
    await expect(registerPhone(hash, device)).rejects.toThrow('offline')
    register.mockResolvedValueOnce(Response.json({ ticket, expires: Date.now() }))
    await expect(registerPhone(hash, device)).rejects.toThrow('service')
    expect(fresh.unsubscribe).toHaveBeenCalledTimes(2)
    expect(storage.getItem(storageKey)).toBeNull()
  })

  it('behält bei einer fehlgeschlagenen Registrierung das gemeinsame Abo anderer Spieltische', async () => {
    const { previous, register } = phone([other])
    register.mockResolvedValueOnce(Response.json({ ok: false }, { status: 410 }))
    await expect(registerPhone(hash, device)).rejects.toThrow('registration')
    expect(previous.unsubscribe).not.toHaveBeenCalled()
    expect(pushSeat(other.hash)).toEqual(other)
  })

  it('verhindert die Anmeldung bei fehlender Erlaubnis oder veraltetem Worker', async () => {
    const { permission, registration, manager, request } = phone()
    permission.permission = 'default'
    await expect(registerPhone(hash, device)).rejects.toThrow('permission')
    expect(request).not.toHaveBeenCalled()
    permission.permission = 'granted'
    registration.active.postMessage.mockImplementationOnce((_, [port]) => {
      port.postMessage('ready')
      port.close()
    })
    await expect(registerPhone(hash, device)).rejects.toThrow('update')
    expect(manager.getSubscription).not.toHaveBeenCalled()
  })

  it('behält nach Widerruf während der Anmeldung weder Platz noch Abo', async () => {
    const { permission, register, fresh, storage } = phone()
    register.mockImplementationOnce(async () => {
      permission.permission = 'denied'
      return Response.json({ ticket, expires: seat.expires })
    })
    await expect(registerPhone(hash, device)).rejects.toThrow('permission')
    expect(storage.getItem(storageKey)).toBeNull()
    expect(fresh.unsubscribe).toHaveBeenCalledOnce()
  })

  it('räumt auch bei gesperrtem Speicher auf und bewahrt die eigentliche Fehlerursache', async () => {
    const { storage, fresh } = phone()
    storage.setItem.mockImplementationOnce(() => {
      throw new Error('gesperrt')
    })
    fresh.unsubscribe.mockRejectedValueOnce(new Error('offline'))
    await expect(registerPhone(hash, device)).rejects.toThrow('storage')
    expect(fresh.unsubscribe).toHaveBeenCalledOnce()
    expect(storage.getItem(storageKey)).toBeNull()
  })
})
