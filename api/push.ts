import { createHash, ECDH } from 'node:crypto'
import { EncryptJWT, jwtDecrypt } from 'jose'
import { sendNotification, type PushSubscription } from 'web-push'

const production = 'https://phase10-super-punkte-rechner.vercel.app'
const lifetime = 12 * 60 * 60 * 1000
const maxBody = 6 * 1024
const maxTicket = 4096
const audience = 'phase10-remind-v1'

function reply(status: number, body: object = { ok: false }) {
  const headers = new Headers({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  if (status === 405) headers.set('Allow', 'GET, POST')
  return Response.json(body, { status, headers })
}

function sameOrigin(request: Request) {
  const url = new URL(request.url)
  const { headers } = request
  const local =
    (!process.env.VERCEL || process.env.VERCEL_ENV === 'development') &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
    ['http:', 'https:'].includes(url.protocol)
  const deployment = process.env.VERCEL_URL
  if (!local && url.origin !== production && !(deployment && url.origin === 'https://' + deployment))
    return false
  if (headers.has('host') && headers.get('host') !== url.host) return false
  if (headers.has('sec-fetch-site') && headers.get('sec-fetch-site') !== 'same-origin') return false
  // Bei GET lässt der Browser den Origin-Header üblicherweise weg.
  return (request.method === 'GET' && !headers.has('origin')) || headers.get('origin') === url.origin
}

// Pro warmer Funktionsinstanz. IP-Adressen und Push-URLs nicht im Klartext aufbewahren.
const limits = new Map<string, { count: number; until: number }>()
function allowed(key: string, count: number, windowMs: number) {
  const hash = createHash('sha256').update(key).digest('hex')
  const now = Date.now()
  const limit = limits.get(hash)
  if (limit && now < limit.until) return ++limit.count <= count
  if (limits.size >= 2048) {
    for (const [k, item] of limits) if (item.until <= now) limits.delete(k)
    if (limits.size >= 2048) return false
  }
  limits.set(hash, { count: 1, until: now + windowMs })
  return true
}

function base64url(value: unknown, length: number): value is string {
  if (typeof value !== 'string' || value.length !== Math.ceil((length * 8) / 6)) return false
  return Buffer.from(value, 'base64url').toString('base64url') === value
}

function publicPoint(value: unknown): value is string {
  if (!base64url(value, 65)) return false
  const bytes = Buffer.from(value, 'base64url')
  if (bytes[0] !== 4) return false
  try {
    ECDH.convertKey(bytes, 'prime256v1')
    return true
  } catch {
    return false
  }
}

// Nur die Endpunkte der Browser akzeptieren, einschließlich des jeweiligen Pfads.
const providers = [
  /^https:\/\/fcm\.googleapis\.com\/(?:fcm\/send|wp)\/[\w:-]+$/,
  /^https:\/\/web\.push\.apple\.com\/[\w:-]+={0,2}$/,
  /^https:\/\/updates\.push\.services\.mozilla\.com\/wpush\/v[12]\/[\w-]+={0,2}$/,
  /^https:\/\/[a-z0-9-]{1,63}\.notify\.windows\.com\/w\/\?token=(?:[\w+./=-]|%[\da-fA-F]{2})+$/,
]

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function subscription(value: unknown): value is PushSubscription {
  if (!object(value) || Object.keys(value).some((k) => !['endpoint', 'keys', 'expirationTime'].includes(k)))
    return false
  const { endpoint, keys, expirationTime } = value
  return (
    typeof endpoint === 'string' &&
    endpoint.length <= 2048 &&
    providers.some((pattern) => pattern.test(endpoint)) &&
    (expirationTime == null ||
      (Number.isSafeInteger(expirationTime) && Number(expirationTime) > Date.now())) &&
    object(keys) &&
    Object.keys(keys).length === 2 &&
    base64url(keys.auth, 16) &&
    publicPoint(keys.p256dh)
  )
}

function validId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-f0-9]{32}$/.test(id)
}

async function readBody(request: Request) {
  if (Number(request.headers.get('content-length')) > maxBody) return reply(413)
  const reader = request.body?.getReader()
  if (!reader) return reply(400)
  const bytes = new Uint8Array(maxBody)
  let length = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (length + value.length > maxBody) {
        await reader.cancel()
        return reply(413)
      }
      bytes.set(value, length)
      length += value.length
    }
    const body: unknown = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length)),
    )
    return object(body) ? body : reply(400)
  } catch {
    return reply(400)
  } finally {
    reader.releaseLock()
  }
}

async function openTicket(ticket: string, key: Uint8Array) {
  try {
    const { payload } = await jwtDecrypt(ticket, key, {
      audience,
      requiredClaims: ['exp'],
      keyManagementAlgorithms: ['dir'],
      contentEncryptionAlgorithms: ['A256GCM'],
    })
    const { id, expires, subData } = payload
    if (typeof expires !== 'number' || expires <= Date.now() || !validId(id) || !subscription(subData))
      return null
    // Auch ältere Tickets können länger als das zugehörige Browser-Abo gelten.
    return { id, subData, expires: Math.min(expires, subData.expirationTime ?? Infinity) }
  } catch {
    return null
  }
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'POST') return reply(405)
    if (!sameOrigin(request)) return reply(403)
    const ip = request.headers.get('x-vercel-forwarded-for') ?? request.headers.get('x-real-ip') ?? 'local'
    if (!allowed('ip:' + ip, 120, 60_000)) return reply(429)
    const { PUSH_PUBLIC_KEY: publicKey, PUSH_PRIVATE_KEY: privateKey, PUSH_TICKET_KEY: key } = process.env
    if (!publicPoint(publicKey) || !base64url(privateKey, 32) || !base64url(key, 32)) return reply(503)
    if (request.method === 'GET') return reply(200, { publicKey })
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
      return reply(415)
    const body = await readBody(request)
    if (body instanceof Response) return body
    const ticketKey = Buffer.from(key, 'base64url')
    if (body.action === 'register') {
      if (Object.keys(body).length !== 3 || !validId(body.id)) return reply(400)
      if (!subscription(body.subscription)) return reply(410)
      const expires = Math.min(Date.now() + lifetime, body.subscription.expirationTime ?? Infinity)
      try {
        const ticket = await new EncryptJWT({ id: body.id, subData: body.subscription, expires })
          .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
          .setAudience(audience)
          .setExpirationTime(Math.ceil(expires / 1000))
          .encrypt(ticketKey)
        if (ticket.length > maxTicket) return reply(413)
        return reply(200, { ticket, expires })
      } catch {
        return reply(503)
      }
    }
    const type = body.action
    if (
      (type !== 'remind' && type !== 'test') ||
      Object.keys(body).length !== 2 ||
      typeof body.ticket !== 'string'
    )
      return reply(400)
    if (body.ticket.length > maxTicket) return reply(413)
    const data = await openTicket(body.ticket, ticketKey)
    if (!data) return reply(410)
    const remaining = data.expires - Date.now()
    if (remaining <= 0) return reply(410)
    if (!allowed(type + ':' + data.subData.endpoint, 1, 5000)) return reply(429)
    try {
      // web-push verwendet https.request ohne automatische Weiterleitungen.
      await sendNotification(data.subData, JSON.stringify({ type, id: data.id }), {
        vapidDetails: { subject: production + '/', publicKey, privateKey },
        TTL: Math.min(90, Math.floor(remaining / 1000)),
        urgency: 'high',
        topic: 'phase10-' + type,
        timeout: 8000,
      })
      return reply(200, { ok: true })
    } catch (error) {
      // Anbieterfehler enthalten die private Abo-URL und dürfen nicht ins Log gelangen.
      const status = object(error) ? error.statusCode : undefined
      if (status === 404 || status === 410) return reply(410)
      return reply(status === 429 ? 429 : 502)
    }
  },
}
