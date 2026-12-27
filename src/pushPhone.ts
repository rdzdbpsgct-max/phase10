export type PushPass = { id: string; ticket: string; expires: number; canTest?: true }
export const pushIdPattern = /^[a-f0-9]{32}$/
export const lifetime = 12 * 60 * 60 * 1000
function active(expires: number) {
  const now = Date.now()
  return Number.isSafeInteger(expires) && expires > now && expires <= now + lifetime + 300_000
}

export function isPushPass(value: unknown): value is PushPass {
  if (!value || typeof value !== 'object') return false
  const { id, ticket, expires, canTest } = value as PushPass
  return (
    (canTest === undefined || canTest === true) &&
    typeof id === 'string' &&
    pushIdPattern.test(id) &&
    typeof ticket === 'string' &&
    /^[a-zA-Z0-9_.-]{32,4096}$/.test(ticket) &&
    active(expires)
  )
}

// Nur nach ausdrücklichem Opt-in. Einladung und Sitzkennung bleiben auf diesem
// Gerät. Weder der Push-Dienst noch die Vercel-Funktion benötigen sie.
type ReturnSeat = { id: string; hash: string; device: string; expires: number }
const storageKey = 'phase10-push-seats'

function isSeat(value: unknown): value is ReturnSeat {
  if (!value || typeof value !== 'object') return false
  const { id, device, hash, expires } = value as ReturnSeat
  return (
    typeof id === 'string' &&
    pushIdPattern.test(id) &&
    typeof device === 'string' &&
    pushIdPattern.test(device) &&
    typeof hash === 'string' &&
    /^#live=P10-[a-f0-9]{32}\.[a-f0-9]{32}$/.test(hash) &&
    Number.isSafeInteger(expires)
  )
}

function loadSeats(): ReturnSeat[] {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return []
    const data: unknown = JSON.parse(raw)
    if (!Array.isArray(data)) return []
    const previous = data.filter(isSeat)
    const revoked = typeof Notification !== 'undefined' && Notification.permission !== 'granted'
    const seats = revoked ? [] : previous.filter((seat) => active(seat.expires))
    if (seats.length !== data.length) saveSeats(previous, seats)
    return seats
  } catch {
    return []
  }
}

function saveSeats(previous: ReturnSeat[], seats: ReturnSeat[]) {
  if (seats.length) localStorage.setItem(storageKey, JSON.stringify(seats))
  else localStorage.removeItem(storageKey)
  const removed = previous.filter((seat) => !seats.includes(seat))
  if (!removed.length) return
  const tags = removed.flatMap(({ id }) => ['phase10-' + id, 'phase10-test-' + id])
  void closeNotices(tags).catch(() => {})
  if (!seats.length) void withSubscription(unsubscribePhone).catch(() => {})
}

export function resolvePush(hash: string) {
  const seats = loadSeats()
  if (!hash.startsWith('#push=')) return hash
  return seats.find((seat) => seat.id === hash.slice(6))?.hash ?? '#live'
}

export function pushSeat(hash: string) {
  return loadSeats().find((seat) => seat.hash === hash)
}

export function forgetPush(hash: string, device: string) {
  const seats = loadSeats()
  const keep = seats.filter((seat) => seat.hash !== hash || seat.device !== device)
  if (keep.length === seats.length) return
  try {
    saveSeats(seats, keep)
  } catch {
    // Gesperrter Speicher darf die Live-Verbindung nicht unterbrechen.
  }
}

export function clearNotice(id: string) {
  // Eine Bestätigung der Punkte-Erinnerung soll die Testnachricht nicht schließen.
  void closeNotices(['phase10-' + id]).catch(() => {})
}

async function closeNotices(tags: string[]) {
  const reg = await navigator.serviceWorker?.getRegistration()
  const notices = await reg?.getNotifications?.(tags.length === 1 ? { tag: tags[0] } : undefined)
  for (const notice of notices ?? []) if (tags.includes(notice.tag)) notice.close()
}

// Derselbe Browser verwendet ein Abo für alle Spieltische. Eine alte Abmeldung
// muss vor dem nächsten Anmelden fertig werden, auch in einem anderen Tab.
let pending = Promise.resolve()
async function withSubscription<T>(action: () => Promise<T>): Promise<T> {
  if (navigator.locks) return await navigator.locks.request(storageKey, action)
  const result = pending.then(action)
  pending = result.then(
    () => {},
    () => {},
  )
  return result
}

async function currentWorker() {
  let deadline: number | undefined
  const reg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => {
      deadline = window.setTimeout(reject, 5000)
    }),
  ]).finally(() => clearTimeout(deadline))
  const worker = reg.active
  if (!worker) throw new Error('update')
  const ready = await new Promise<boolean>((resolve) => {
    const channel = new MessageChannel()
    const stop = (ok: boolean) => {
      clearTimeout(timer)
      channel.port1.close()
      resolve(ok)
    }
    const timer = window.setTimeout(() => stop(false), 2000)
    channel.port1.onmessage = (reply) => stop(reply.data === 'ready-test')
    try {
      worker.postMessage('phase10-push-ready', [channel.port2])
    } catch {
      channel.port2.close()
      stop(false)
    }
  })
  if (!ready) throw new Error('update')
  return reg
}

export async function registerPhone(hash: string, device: string) {
  // Die Berechtigungsabfrage muss im Klick des Spielers beginnen.
  if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted')
    throw new Error('permission')
  const [reg, response] = await Promise.all([
    currentWorker(),
    fetch('/api/push', { cache: 'no-store', signal: AbortSignal.timeout(10000) }),
  ])
  if (!response.ok) throw new Error('service')
  const { publicKey } = await response.json()
  if (typeof publicKey !== 'string' || !/^[\w-]{87}$/.test(publicKey)) throw new Error('service')
  const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
  return withSubscription(() => registerSubscription(reg.pushManager, key, hash, device))
}

async function registerSubscription(
  manager: PushManager,
  key: Uint8Array<ArrayBuffer>,
  hash: string,
  device: string,
) {
  if (Notification.permission !== 'granted') throw new Error('permission')
  let subscription = await manager.getSubscription()
  const previous = subscription?.options?.applicationServerKey
  const changed =
    previous && (previous.byteLength !== key.length || !new Uint8Array(previous).every((b, i) => b === key[i]))
  if (subscription && (changed || (subscription.expirationTime ?? Infinity) <= Date.now())) {
    await subscription.unsubscribe()
    subscription = null
  }
  const created = !subscription
  subscription ??= await manager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  try {
    if (Notification.permission !== 'granted') throw new Error('permission')
    const id = crypto.randomUUID().replaceAll('-', '')
    const result = await fetch('/api/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'register', subscription, id }),
      signal: AbortSignal.timeout(12000),
    })
    if (result.status === 410) throw new Error('registration')
    if (!result.ok) throw new Error('service')
    const { ticket, expires } = await result.json()
    const pass: PushPass = { id, ticket, expires, canTest: true }
    if (!isPushPass(pass)) throw new Error('service')
    if (Notification.permission !== 'granted') throw new Error('permission')
    const seats = loadSeats()
    try {
      saveSeats(seats, [...seats.filter((seat) => seat.hash !== hash), { id, hash, device, expires }])
    } catch {
      throw new Error('storage')
    }
    return pass
  } catch (error) {
    // Ein fehlgeschlagenes Opt-in darf kein ungenutztes Browser-Abo hinterlassen.
    if (created || (error instanceof Error && error.message === 'registration' && !loadSeats().length))
      await subscription.unsubscribe().catch(() => {})
    throw error
  }
}

async function unsubscribePhone() {
  const reg = await navigator.serviceWorker?.getRegistration()
  const subscription = await reg?.pushManager?.getSubscription()
  if (subscription && !localStorage.getItem(storageKey)) await subscription.unsubscribe()
}
