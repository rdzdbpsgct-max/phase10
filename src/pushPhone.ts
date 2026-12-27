export type PushPass = { id: string; ticket: string; expires: number; canTest?: true }
export const pushIdPattern = /^[a-f0-9]{32}$/
export const lifetime = 12 * 60 * 60 * 1000
export function isPushPass(value: unknown): value is PushPass {
  if (!value || typeof value !== 'object') return false
  const { id, ticket, expires, canTest } = value as PushPass
  return (
    (canTest === undefined || canTest === true) &&
    typeof id === 'string' &&
    pushIdPattern.test(id) &&
    typeof ticket === 'string' &&
    /^[a-zA-Z0-9_.-]{32,4096}$/.test(ticket) &&
    Number.isSafeInteger(expires) &&
    expires > Date.now() &&
    expires <= Date.now() + lifetime + 300_000
  )
}

// Nur nach ausdrücklichem Opt-in. Einladung und Sitzkennung bleiben auf diesem
// Gerät. Weder der Push-Dienst noch die Vercel-Funktion benötigen sie.
type ReturnSeat = { id: string; hash: string; device: string; expires: number }
const storageKey = 'phase10-push-seats'
function loadSeats(): ReturnSeat[] {
  try {
    const previous: ReturnSeat[] = JSON.parse(localStorage.getItem(storageKey) || '[]')
    const active = previous.filter(
      (seat) =>
        seat &&
        pushIdPattern.test(seat.id) &&
        pushIdPattern.test(seat.device) &&
        /^#live=P10-[a-f0-9]{32}\.[a-f0-9]{32}$/.test(seat.hash) &&
        Number.isSafeInteger(seat.expires) &&
        seat.expires > Date.now(),
    )
    if (active.length !== previous.length) saveSeats(active)
    return active
  } catch {
    return []
  }
}

function saveSeats(seats: ReturnSeat[]) {
  if (seats.length) localStorage.setItem(storageKey, JSON.stringify(seats))
  else localStorage.removeItem(storageKey)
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
    saveSeats(keep)
    for (const seat of seats) if (!keep.includes(seat)) clearNotice(seat.id)
    if (!keep.length) void unsubscribePhone().catch(() => {})
  } catch {
    // Gesperrter Speicher darf die Live-Verbindung nicht unterbrechen.
  }
}

export function clearNotice(id: string) {
  if (!navigator.serviceWorker) return
  void navigator.serviceWorker
    .getRegistration()
    .then(async (reg) => {
      const notices = await reg?.getNotifications?.({ tag: 'phase10-' + id })
      notices?.forEach((notification) => notification.close())
    })
    .catch(() => {})
}

async function currentWorker() {
  const reg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => window.setTimeout(reject, 5000)),
  ])
  const ready = await new Promise<boolean>((resolve) => {
    const channel = new MessageChannel()
    const stop = (ok: boolean) => {
      clearTimeout(timer)
      channel.port1.close()
      resolve(ok)
    }
    const timer = window.setTimeout(() => stop(false), 2000)
    channel.port1.onmessage = (reply) => stop(reply.data === 'ready-test')
    reg.active?.postMessage('phase10-push-ready', [channel.port2])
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
  if (!/^[\w-]{87}$/.test(publicKey)) throw new Error('service')
  const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
  const manager = reg.pushManager
  let subscription = await manager.getSubscription()
  const previous = subscription?.options?.applicationServerKey
  if (subscription && previous && !new Uint8Array(previous).every((byte, i) => byte === key[i])) {
    await subscription.unsubscribe()
    subscription = null
  }
  subscription ??= await manager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  const id = crypto.randomUUID().replaceAll('-', '')
  const result = await fetch('/api/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'register', subscription, id }),
    signal: AbortSignal.timeout(12000),
  })
  if (result.status === 410) {
    if (!loadSeats().length) await subscription.unsubscribe()
    throw new Error('registration')
  }
  if (!result.ok) throw new Error('service')
  const { ticket, expires } = await result.json()
  const pass: PushPass = { id, ticket, expires, canTest: true }
  if (!isPushPass(pass)) throw new Error('service')
  try {
    saveSeats([...loadSeats().filter((seat) => seat.hash !== hash), { id, hash, device, expires }])
  } catch {
    throw new Error('storage')
  }
  return pass
}

async function unsubscribePhone() {
  // Dasselbe Browser-Abo kann auch für einen anderen Spieltisch gelten.
  if (loadSeats().length || !navigator.serviceWorker) return
  const reg = await navigator.serviceWorker.getRegistration()
  const subscription = await reg?.pushManager.getSubscription()
  await subscription?.unsubscribe()
}
