import { expect, test, type BrowserContext, type Page, type WebSocketRoute } from '@playwright/test'
import { key } from '../src/store'

test.setTimeout(60_000)

test('Ohne Netzwerk bleibt der lokale Spieltisch auch nach einem Freigabeversuch nutzbar', async ({
  page,
}) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Spiel starten').click()
  await page.evaluate(() => Object.defineProperty(navigator, 'onLine', { value: false }))
  await button('Live teilen').click()
  await expect(page.getByRole('alert')).toContainText('Internetverbindung')
  await expect(page.getByLabel('Zuschauerlink')).toHaveCount(0)
  await button('Abbrechen').click()
  const points = page.getByLabel('Restpunkte für Spieler 1')
  await points.fill('25')
  await expect(points).toHaveValue('25')
})

// Nur die Vermittlung läuft im Testprozess. Die Spieldaten laufen über echte WebRTC-Datenkanäle.
async function localPeers(context: BrowserContext, peers: Map<string, WebSocketRoute>) {
  const webkit = context.browser()?.browserType().name() === 'webkit'
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort())
  await context.addInitScript(() => {
    // STUN und TURN sind für Geräte auf derselben Maschine nicht erforderlich.
    window.RTCPeerConnection = class extends RTCPeerConnection {
      constructor(config?: RTCConfiguration) {
        super({ ...config, iceServers: [] })
        this.addEventListener('datachannel', ({ channel }) => {
          window.addEventListener('test-disconnect', () => channel.close(), { once: true })
        })
      }
    }
  })
  await context.routeWebSocket(/^wss?:\/\/(?:[\w-]+\.)*peerjs\.com[:/]/, (socket) => {
    const id = new URL(socket.url()).searchParams.get('id')
    if (!id) throw new Error('Lokale Peer-ID fehlt')
    peers.set(id, socket)
    socket.onClose(() => {
      if (peers.get(id) === socket) peers.delete(id)
    })
    socket.onMessage((data) => {
      const message = JSON.parse(data.toString())
      // Isolierte WebKit-Kontexte lösen die gegenseitigen mDNS-Namen nicht auf.
      // Beide Testgeräte laufen auf derselben Maschine, der ICE-Port bleibt erhalten.
      if (webkit && message.type === 'CANDIDATE') {
        const ice = message.payload.candidate
        ice.candidate = ice.candidate.replace(/[\w-]+\.local/g, '127.0.0.1')
      }
      if (['OFFER', 'ANSWER', 'CANDIDATE'].includes(message.type)) {
        peers.get(message.dst)?.send(JSON.stringify({ ...message, src: id }))
      }
    })
    socket.send(JSON.stringify({ type: 'OPEN' }))
  })
}

async function expectNoArchive(page: Page) {
  const games = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}').games ?? [], key)
  expect(games).toEqual([])
}

async function openShare(page: Page, ...guests: BrowserContext[]) {
  const peers = new Map<string, WebSocketRoute>()
  await Promise.all([page.context(), ...guests].map((context) => localPeers(context, peers)))
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Spiel starten').click()
  await button('Live teilen').click()
  const dialog = page.getByRole('dialog')
  const link = dialog.getByLabel('Zuschauerlink')
  await expect(link).toHaveValue(/#live=[\w-]+\.[\w-]+$/)
  await expect(dialog.locator('svg[role="img"]')).toBeVisible()
  const url = new URL(await link.inputValue())
  expect(url.origin).toEqual(new URL(page.url()).origin)
  await button('Weiterspielen').click()
  return { button, dialog, url }
}

const score = (page: Page, seat: number) => page.getByLabel('Restpunkte für Spieler ' + seat, { exact: true })

async function requestSeat(context: BrowserContext, url: URL, seat: number) {
  const phone = await context.newPage()
  await phone.goto(url.href)
  const button = (name: string) => phone.getByRole('button', { name, exact: true })
  await button('Mitspielen').click()
  await button('Als Spieler ' + seat + ' mitspielen').click()
  await expect(phone.getByLabel(/^Restpunkte für /)).toHaveCount(0)
  return {
    phone,
    points: score(phone, seat),
    phase: button('Phase ausgelegt von Spieler ' + seat),
    send: button('Eintrag senden'),
  }
}

test('Alle erinnern erreicht nur freigegebene Handys mit noch fehlenden Punkten', async ({
  browser,
  page,
}) => {
  const first = await browser.newContext()
  const second = await browser.newContext()
  try {
    await page.clock.install()
    const { button, url } = await openShare(page, first, second)
    const remind = button('Alle erinnern')
    const notice = (device: Page) =>
      device.getByRole('alert').filter({ hasText: 'Bitte trage deine Punkte ein.' })
    const viewer = await first.newPage()
    await viewer.goto(url.href)
    await expect(viewer.getByRole('status')).toHaveText('Live', { timeout: 15_000 })
    await expect(remind).toBeHidden()

    const one = await requestSeat(first, url, 1)
    await button('Spieler 1 zulassen').click()
    const two = await requestSeat(second, url, 2)
    await button('Spieler 2 zulassen').click()
    await two.phase.click()
    await two.send.click()
    await expect(two.phone.getByText('Eintrag am Spieltisch angekommen.')).toBeVisible()
    await two.points.fill('15')

    await remind.click()
    await expect(page.getByRole('button', { name: 'Alle erinnern', disabled: false })).toHaveCount(0)
    await expect(page.getByText('2 von 2 Handys erreicht')).toBeVisible()
    for (const device of [one.phone, two.phone]) await expect(notice(device)).toBeVisible()
    for (const device of [page, viewer]) await expect(notice(device)).toHaveCount(0)
    await expect(two.points).toHaveValue('15')
    await two.phone.getByRole('button', { name: 'Zum Punktefeld' }).click()
    await expect(two.points).toBeFocused()

    await one.points.fill('0')
    await one.send.click()
    await expect(score(page, 1)).toHaveValue('0')
    await expect(notice(one.phone)).toBeHidden()
    await page.clock.fastForward(5100)
    await remind.click()
    await expect(page.getByText(/1 von 1 Handys? erreicht/)).toBeVisible()
    await expect(notice(two.phone)).toBeVisible()
    await expect(notice(one.phone)).toHaveCount(0)
    await expect(two.points).toHaveValue('15')
    await two.send.click()
    await expect(score(page, 2)).toHaveValue('15')
    await expect(notice(two.phone)).toBeHidden()
    await expect(remind).toBeHidden()

    await score(page, 3).fill('10')
    await score(page, 4).fill('20')
    await button('Runde abschließen').click()
    for (const device of [one.phone, two.phone, viewer]) {
      await expect(device.getByRole('heading', { name: 'Runde 2' })).toBeVisible()
      await expect(notice(device)).toHaveCount(0)
    }
  } finally {
    await Promise.all([first.close(), second.close()])
  }
})

test('Nur der Spieltisch meldet die letzte QR-Punkteingabe und nimmt den Hinweis beim Leeren zurück', async ({
  browser,
  page,
}) => {
  const guest = await browser.newContext()
  try {
    const { button, url } = await openShare(page, guest)
    const { phone, phase, points, send } = await requestSeat(guest, url, 2)
    await button('Spieler 2 zulassen').click()
    const overview = page.getByRole('group', { name: 'Punkteeingaben' })
    const missing = overview.getByRole('button', { name: 'Spieler 2 – Punkte fehlen' })
    const captured = overview.getByRole('button', { name: 'Spieler 2 – Punkte erfasst' })
    const message = 'Du kannst die Runde abschließen.'
    const ready = page.getByRole('status').filter({ hasText: message })
    await score(page, 1).fill('0')
    await score(page, 3).fill('10')
    await score(page, 4).fill('7')
    await expect(overview.getByRole('button', { name: 'Spieler 4 – Punkte prüfen' })).toBeVisible()
    await score(page, 4).fill('20')
    await expect(missing).toBeVisible()

    await phase.click()
    await send.click()
    await expect(button('Phase ausgelegt von Spieler 2')).toHaveAttribute('aria-pressed', 'true')
    await expect(missing).toBeVisible()
    await expect(ready).toBeHidden()

    await points.fill('15')
    await expect(missing).toBeVisible()
    await send.click()
    await expect(captured).toBeVisible()
    await expect(ready).toBeVisible()
    await expect(phone.getByText('Eintrag am Spieltisch angekommen.')).toBeVisible()
    await expect(phone.getByText(message)).toHaveCount(0)
    await expect(phone.getByRole('group', { name: 'Punkteeingaben' })).toHaveCount(0)
    await expect(phone.getByRole('button', { name: 'Runde abschließen' })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Runde 1', exact: true })).toBeVisible()

    await points.clear()
    await send.click()
    await expect(missing).toBeVisible()
    await expect(captured).toHaveCount(0)
    await expect(ready).toBeHidden()
    await expect(score(page, 2)).toHaveValue('')
    await expect(page.getByRole('heading', { name: 'Runde 1', exact: true })).toBeVisible()
  } finally {
    await guest.close()
  }
})

test('Freigegebener Sitz bleibt nach Rangwechsel erhalten und lässt sich wieder entziehen', async ({
  browser,
  page,
}) => {
  const guest = await browser.newContext()
  try {
    const { button, url } = await openShare(page, guest)
    const { phone, points, phase, send } = await requestSeat(guest, url, 2)
    await button('Spieler 2 zulassen').click()
    await expect(points).toBeEditable()
    await expect(phone.getByLabel(/^Restpunkte für /)).toHaveCount(1)
    await expect(phone.getByRole('button', { name: 'Runde abschließen' })).toHaveCount(0)
    await points.fill('0')
    await expect(phase).toHaveAttribute('aria-pressed', 'true')
    await send.click()
    await expect(score(page, 2)).toHaveValue('0')
    await expect(button('Phase ausgelegt von Spieler 2')).toHaveAttribute('aria-pressed', 'true')
    for (const seat of [1, 3, 4]) await score(page, seat).fill('10')
    await button('Runde abschließen').click()
    await expect(phone.getByRole('heading', { name: 'Runde 2' })).toBeVisible()
    await expect(page.getByLabel(/^Restpunkte für /).first()).toHaveAccessibleName('Restpunkte für Spieler 2')
    await expect(points).toHaveValue('')
    await expect(phase).toHaveAttribute('aria-pressed', 'false')
    await phase.click()
    await points.fill('15')
    await expect(score(page, 2)).toHaveValue('')
    await send.click()
    await expect(score(page, 2)).toHaveValue('15')
    await expect(button('Phase ausgelegt von Spieler 2')).toHaveAttribute('aria-pressed', 'true')
    await expect(score(page, 1)).toHaveValue('')

    await button('Live teilen').click()
    await button('Zugriff für Spieler 2 entziehen').click()
    await expect(points).toHaveCount(0)
    await expect(send).toHaveCount(0)
    await expect(phone.getByText('Nur Ansicht', { exact: true })).toBeVisible()
    await expectNoArchive(phone)
  } finally {
    await guest.close()
  }
})

test('Abgelehnte Anfrage bleibt schreibgeschützt, zwei zugelassene Handys senden gleichzeitig', async ({
  browser,
  page,
}) => {
  const first = await browser.newContext()
  const second = await browser.newContext()
  try {
    const { button, url } = await openShare(page, first, second)
    const rejected = await requestSeat(first, url, 2)
    await button('Spieler 2 ablehnen').click()
    await expect(rejected.phone.getByRole('button', { name: 'Mitspielen', exact: true })).toBeVisible()
    await expect(rejected.points).toHaveCount(0)
    await expect(rejected.send).toHaveCount(0)
    await rejected.phone.close()

    const one = await requestSeat(first, url, 1)
    await button('Spieler 1 zulassen').click()
    const two = await requestSeat(second, url, 2)
    await button('Spieler 2 zulassen').click()
    await one.points.fill('20')
    await two.points.fill('35')
    await two.phase.click()
    await Promise.all([one.send.click(), two.send.click()])
    await expect(score(page, 1)).toHaveValue('20')
    await expect(score(page, 2)).toHaveValue('35')
    await expect(button('Phase ausgelegt von Spieler 1')).toHaveAttribute('aria-pressed', 'false')
    await expect(button('Phase ausgelegt von Spieler 2')).toHaveAttribute('aria-pressed', 'true')
    await expect(score(page, 3)).toHaveValue('')

    await score(page, 3).fill('0')
    await expect(one.phone.getByText('+0', { exact: true })).toBeVisible()
    await one.points.fill('0')
    if (await one.send.isEnabled()) await one.send.click()
    await expect(one.phone.getByText(/bereits 0 Punkte/)).toBeVisible()
    await expect(score(page, 1)).toHaveValue('20')

    // Beide Handys sehen noch keine Null, wenn sie den Rundensieg melden.
    await score(page, 3).fill('')
    await expect(one.phone.getByText('+0', { exact: true })).toHaveCount(0)
    await expect(two.phone.getByText('+0', { exact: true })).toHaveCount(0)
    await two.points.fill('0')
    await Promise.all([one.send.click(), two.send.click()])
    const values = () => Promise.all([score(page, 1).inputValue(), score(page, 2).inputValue()])
    await expect.poll(async () => (await values()).filter((n) => n === '0').length).toBe(1)
    const other = (await values())[0] === '0' ? two : one
    await expect(other.phone.getByText(/bereits 0 Punkte/)).toBeVisible()
    await other.points.fill('25')
    await other.send.click()
    await expect(other.phone.getByText('Eintrag am Spieltisch angekommen.')).toBeVisible()
    expect((await values()).sort()).toEqual(['0', '25'])
  } finally {
    await Promise.all([first.close(), second.close()])
  }
})

test('Das Handy erhält nach einem Kanalabbruch die Erinnerung und kann für denselben Sitz senden', async ({
  browser,
  page,
}) => {
  const guest = await browser.newContext()
  try {
    const { button, url } = await openShare(page, guest)
    const { phone, points, send } = await requestSeat(guest, url, 2)
    await button('Spieler 2 zulassen').click()
    await expect(points).toBeEditable()
    await page.evaluate(() => window.dispatchEvent(new Event('test-disconnect')))
    await expect(phone.getByRole('heading', { name: 'Verbindung unterbrochen' })).toBeVisible()
    await button('Alle erinnern').click()
    await expect(phone.getByText('Live', { exact: true })).toBeVisible({ timeout: 15_000 })
    const notice = phone.getByRole('alert').filter({ hasText: 'Bitte trage deine Punkte ein.' })
    await expect(notice).toBeVisible()
    await expect(page.getByText('1 von 1 Handy erreicht')).toBeVisible()
    await expect(points).toBeEditable()
    await points.fill('30')
    await send.click()
    await expect(score(page, 2)).toHaveValue('30')
    await expect(notice).toBeHidden()
    await expectNoArchive(phone)
  } finally {
    await guest.close()
  }
})

test('QR-Freigabe zeigt die aktuelle Runde schreibgeschützt bis zum Stopp', async ({ browser, page }) => {
  const guest = await browser.newContext()
  try {
    const { button, dialog, url } = await openShare(page, guest)
    const points = (i: number) => page.getByLabel('Restpunkte für Spieler ' + i)

    const viewer = await guest.newPage()
    await viewer.goto(url.href)
    await expect(viewer.getByRole('heading', { level: 1, name: 'Runde 1' })).toBeVisible({ timeout: 15_000 })
    await expect(viewer.getByRole('status')).toHaveText('Live')
    await expect(viewer.locator('input, textarea, select')).toHaveCount(0)
    await expect(viewer.getByRole('button', { name: 'Runde abschließen' })).toHaveCount(0)
    const names = viewer.getByText(/^Spieler [1-4]$/)
    await expect(names).toHaveText(['Spieler 1', 'Spieler 2', 'Spieler 3', 'Spieler 4'])

    await points(1).fill('15')
    await button('Phase ausgelegt von Spieler 1').click()
    await expect(viewer.getByText('+15', { exact: true })).toBeVisible()
    await expect(viewer.getByText('Ausgelegt', { exact: true })).toBeVisible()
    // Ein weiterer Gast steigt mitten in der Runde ein und bekommt sofort den Entwurf.
    const lateViewer = await guest.newPage()
    await lateViewer.goto(url.href)
    await expect(lateViewer.getByText('+15', { exact: true })).toBeVisible({ timeout: 15_000 })
    await points(2).fill('5')
    await points(3).fill('10')
    await points(4).fill('0')
    await button('Runde abschließen').click()
    await expect(viewer.getByRole('heading', { level: 1, name: 'Runde 2' })).toBeVisible()
    await expect(names).toHaveText(['Spieler 4', 'Spieler 1', 'Spieler 2', 'Spieler 3'])
    await expect(lateViewer.getByRole('heading', { level: 1, name: 'Runde 2' })).toBeVisible()
    await expectNoArchive(viewer)

    await button('Live teilen').click()
    await expect(dialog.getByRole('status')).toHaveText(/^2 von /)
    await button('Freigabe beenden').click()
    await expect(viewer.getByText('Freigabe beendet', { exact: true })).toBeVisible()
    await expect(lateViewer.getByText('Freigabe beendet', { exact: true })).toBeVisible()
    await expectNoArchive(viewer)
  } finally {
    await guest.close()
  }
})

test('Nach einem Kanalabbruch holt der Zuschauer die aktuellen Eingaben nach', async ({ browser, page }) => {
  const guest = await browser.newContext()
  try {
    const { url } = await openShare(page, guest)
    const viewer = await guest.newPage()
    await viewer.goto(url.href)
    const status = viewer.getByRole('status')
    await expect(status).toHaveText('Live', { timeout: 15_000 })
    await page.evaluate(() => window.dispatchEvent(new Event('test-disconnect')))
    await expect(status).toContainText('Verbindung unterbrochen')
    await page.getByLabel('Restpunkte für Spieler 2').fill('40')
    await expect(status).toHaveText('Live', { timeout: 15_000 })
    await expect(viewer.getByText('+40', { exact: true })).toBeVisible()
    await expectNoArchive(viewer)
  } finally {
    await guest.close()
  }
})

test('Ungültige Einladungen bleiben ohne Spielstand, die Freigabe endet erst beim Partiewechsel', async ({
  browser,
  page,
}) => {
  const guest = await browser.newContext()
  try {
    const { button, dialog, url } = await openShare(page, guest)
    const wrongSecret = url.href.slice(0, -1) + (url.href.endsWith('0') ? '1' : '0')
    for (const invalid of [url.href.split('#')[0] + '#live=unvollständig', wrongSecret]) {
      const rejected = await guest.newPage()
      await rejected.goto(invalid)
      await expect(rejected.getByRole('heading', { name: 'Ungültiger Link' })).toBeVisible({
        timeout: 15_000,
      })
      await expect(rejected.getByText('Spieler 1', { exact: true })).toHaveCount(0)
      await expectNoArchive(rejected)
      await rejected.close()
    }

    const viewer = await guest.newPage()
    await viewer.goto(url.href)
    await expect(viewer.getByRole('status')).toHaveText('Live', { timeout: 15_000 })
    await button('Live teilen').click()
    await expect(dialog.getByRole('status')).toHaveText(/^1 von /)
    await button('Schließen').click()
    await button('Spielregeln').click()
    await expect(page.getByRole('heading', { name: 'Spielregeln' })).toBeVisible()
    await button('Spieltisch').click()
    await page.getByLabel('Restpunkte für Spieler 2').fill('25')
    await expect(viewer.getByText('+25', { exact: true })).toBeVisible()
    await button('Neues Spiel').click()
    await expect(viewer.getByRole('heading', { name: 'Freigabe beendet' })).toBeVisible()
    await expect(viewer.getByText('+25', { exact: true })).toHaveCount(0)
    await expectNoArchive(viewer)
  } finally {
    await guest.close()
  }
})

// Jedes Handy bekommt ein eigenes Testabo und ein unabhängig erkennbares Ticket.
async function mockPhonePush(guest: BrowserContext, publicKey: string) {
  const { createECDH, randomBytes } = await import('node:crypto')
  const subscription = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/' + randomBytes(96).toString('base64url'),
    keys: {
      auth: randomBytes(16).toString('base64url'),
      p256dh: createECDH('prime256v1').generateKeys().toString('base64url'),
    },
  }
  const ticket = randomBytes(144).toString('base64url')
  const registered: { id: string }[] = []
  // WebKit reicht Anfragen aus dem zweiten, bereits vom Service Worker
  // kontrollierten Fenster nicht an Playwrights Netzwerk-Routen weiter.
  await guest.exposeFunction('registerTestPhone', (body: { id: string }) => {
    registered.push(body)
    return { ticket, expires: Date.now() + 12 * 60 * 60 * 1000 }
  })
  await guest.addInitScript(
    ({ publicKey, subscription }) => {
      // Playwrights WebKit hat keinen systemweiten Push-Dienst. Simuliere wie
      // in Chromium die Browser-Schnittstelle im installierten App-Fenster.
      Object.defineProperty(navigator, 'standalone', { value: true })
      const request = window.fetch
      window.fetch = async (input, options) => {
        if (input !== '/api/push') return request(input, options)
        if (!options?.method || options.method === 'GET') return Response.json({ publicKey })
        const body = JSON.parse(String(options.body))
        if (body.action !== 'register') return Response.json({ ok: false }, { status: 400 })
        const phone = window as unknown as { registerTestPhone: (data: unknown) => Promise<unknown> }
        return Response.json(await phone.registerTestPhone(body))
      }
      if (!('Notification' in window)) Object.defineProperty(window, 'Notification', { value: {} })
      if (!('PushManager' in window)) Object.defineProperty(window, 'PushManager', { value: {} })
      const active = 'test-push-active'
      let granted = !!localStorage.getItem(active)
      function decode(text: string) {
        const data = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
        return Uint8Array.from(data, (char) => char.charCodeAt(0)).buffer
      }
      Object.defineProperties(Notification, {
        permission: { get: () => (granted ? 'granted' : 'default') },
        requestPermission: {
          value: async () => {
            granted = true
            return 'granted'
          },
        },
      })
      const sub = {
        endpoint: subscription.endpoint,
        expirationTime: null,
        options: { userVisibleOnly: true, applicationServerKey: decode(publicKey) },
        getKey: (name: 'p256dh' | 'auth') => decode(subscription.keys[name]),
        toJSON: () => subscription,
        unsubscribe: async () => {
          localStorage.removeItem(active)
          return true
        },
      }
      Object.defineProperty(ServiceWorkerRegistration.prototype, 'pushManager', {
        get: () => ({
          permissionState: async () => (granted ? 'granted' : 'prompt'),
          getSubscription: async () => (localStorage.getItem(active) ? sub : null),
          subscribe: async () => {
            localStorage.setItem(active, '1')
            return sub
          },
        }),
      })
    },
    { publicKey, subscription },
  )
  return { ticket, subscription, registered }
}

async function activatePush(phone: Page, device: Awaited<ReturnType<typeof mockPhonePush>>) {
  await phone.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  const enable = phone.getByRole('button', { name: 'Push aktivieren', exact: true })
  const disable = phone.getByRole('button', { name: 'Push ausschalten', exact: true })
  await enable.click()
  await expect(disable).toBeVisible()
  expect(device.registered).toEqual([
    { action: 'register', subscription: device.subscription, id: expect.stringMatching(/^[a-f0-9]{32}$/) },
  ])
  return { enable, disable }
}

// Der Service Worker und die RTC-Verbindung laufen wie im Produktionsbuild.
async function preparePush(page: Page, guest: BrowserContext, ...others: BrowserContext[]) {
  const { createECDH } = await import('node:crypto')
  const publicKey = createECDH('prime256v1').generateKeys().toString('base64url')
  const [device, ...additional] = await Promise.all(
    [guest, ...others].map((c) => mockPhonePush(c, publicKey)),
  )
  const sent: unknown[] = []
  await page.context().route('**/api/push', async (route) => {
    const body = route.request().postDataJSON()
    if (!['remind', 'test'].includes(body.action)) return route.fulfill({ status: 400, json: { ok: false } })
    sent.push(body)
    return route.fulfill({ json: { ok: true } })
  })

  await page.clock.install()
  const { button, url } = await openShare(page, guest, ...others)
  const { phone } = await requestSeat(guest, url, 2)
  await button('Spieler 2 zulassen').click()
  const { enable, disable } = await activatePush(phone, device)
  const resume = url.origin + '/#push=' + device.registered[0].id
  return { button, url, phone, enable, disable, ticket: device.ticket, sent, resume, additional }
}

test.describe('Push-Erinnerungen', () => {
  test('Nur der Spielleiter testet gezielt ein Abo, auch bei 0 Punkten und geschlossenem Handy', async ({
    browser,
    page,
  }) => {
    const guest = await browser.newContext()
    const other = await browser.newContext()
    try {
      const { button, phone, url, ticket, additional, sent } = await preparePush(page, guest, other)
      const overview = page.getByRole('group', { name: 'Punkteeingaben' })
      const seats = page.getByRole('dialog').getByRole('region', { name: 'Freigegebene Spieler' })
      const testOne = 'Testnachricht an Spieler 1 senden'
      const testTwo = 'Testnachricht an Spieler 2 senden'
      const one = await requestSeat(other, url, 1)
      await button('Spieler 1 zulassen').click()
      await expect(one.points).toBeEditable()
      await expect(overview.getByText('Am Tisch', { exact: true })).toHaveCount(2)
      await expect(overview.getByText('Push aus', { exact: true })).toBeVisible()
      await expect(overview.getByText('Push aktiv', { exact: true })).toBeVisible()
      await expect(overview.getByRole('button', { name: /^Testnachricht an / })).toHaveCount(1)
      await expect(overview.getByRole('button', { name: testTwo })).toBeEnabled()
      await expect(phone.getByRole('button', { name: /^Testnachricht an / })).toHaveCount(0)
      await expect(phone.getByText(/^(Push aktiv|Push aus|Am Tisch)$/)).toHaveCount(0)
      await button('Live teilen').click()
      await expect(seats.getByText('Push aus', { exact: true })).toBeVisible()
      await expect(seats.getByText('Push aktiv', { exact: true })).toBeVisible()
      await expect(seats.getByRole('button', { name: testOne })).toHaveCount(0)
      await expect(seats.getByRole('button', { name: testTwo })).toBeEnabled()
      // Auf schmalen Displays dürfen die Aktionen den Namen nicht auf
      // einzelne Buchstaben zusammendrücken.
      const name = seats.getByText('Spieler 2', { exact: true })
      expect(await name.evaluate((el) => el.getBoundingClientRect().height)).toBeLessThan(42)
      await button('Weiterspielen').click()

      await activatePush(one.phone, additional[0])
      await expect(overview.getByText('Push aktiv', { exact: true })).toHaveCount(2)
      await score(phone, 2).fill('0')
      await phone.getByRole('button', { name: 'Eintrag senden' }).click()
      await expect(score(page, 2)).toHaveValue('0')
      await phone.close()
      const sendTest = overview.getByRole('button', { name: testTwo })
      await sendTest.click()
      await expect(overview.getByText('Test versendet')).toBeVisible()
      await expect(sendTest).toBeDisabled()
      await expect(score(page, 2)).toHaveValue('0')
      await expect(button('Alle erinnern')).toBeEnabled()
      expect(sent).toEqual([{ action: 'test', ticket }])
      await page.clock.fastForward(5100)
      await expect(sendTest).toBeEnabled()

      await button('Live teilen').click()
      await seats.getByRole('button', { name: testOne }).click()
      await expect(seats.getByText('Test versendet', { exact: true })).toBeVisible()
      await expect(one.phone.getByText('Bitte trage deine Punkte ein.')).toHaveCount(0)
      await button('Weiterspielen').click()
      await one.phone.close()
      await button('Alle erinnern').click()
      await expect(page.getByText('1 Push versendet')).toBeVisible({ timeout: 10_000 })
      expect(sent).toEqual([
        { action: 'test', ticket },
        { action: 'test', ticket: additional[0].ticket },
        { action: 'remind', ticket: additional[0].ticket },
      ])
    } finally {
      await Promise.all([guest.close(), other.close()])
    }
  })

  test('Bei HTTP 410 wechselt der Status auf Push aus und der Testbutton verschwindet', async ({
    browser,
    page,
  }) => {
    const guest = await browser.newContext()
    try {
      const { phone, ticket } = await preparePush(page, guest)
      const overview = page.getByRole('group', { name: 'Punkteeingaben' })
      const sendTest = overview.getByRole('button', { name: 'Testnachricht an Spieler 2 senden' })
      await phone.close()
      await page.route('**/api/push', (route) => route.fulfill({ status: 410, json: { ok: false } }))
      const request = page.waitForRequest('**/api/push')
      await sendTest.click()
      expect((await request).postDataJSON()).toEqual({ action: 'test', ticket })
      await expect(sendTest).toHaveCount(0)
      await expect(overview.getByText('Push aus', { exact: true })).toBeVisible()
      await expect(overview.getByText('Test versendet')).toHaveCount(0)
    } finally {
      await guest.close()
    }
  })

  test('Live-Empfang spart Push, ein geschlossenes Handy erhält genau einen Push und behält seinen Sitz', async ({
    browser,
    page,
  }) => {
    const guest = await browser.newContext()
    try {
      const { button, phone, sent, ticket, resume } = await preparePush(page, guest)
      await phone.bringToFront()
      await button('Alle erinnern').click()
      await expect(page.getByText('1 von 1 Handy erreicht')).toBeVisible()
      await page.clock.fastForward(5100)
      expect(sent).toEqual([])

      await phone.close()
      await button('Alle erinnern').click()
      await expect(page.getByText('1 Push versendet')).toBeVisible({ timeout: 10_000 })
      await expect(page.getByText('1 von 1 Handy erreicht')).toBeHidden()
      expect(sent).toEqual([{ action: 'remind', ticket }])

      // Neuer Tab ohne Sitzungsspeicher, wie beim Antippen einer Systembenachrichtigung.
      const reopened = await guest.newPage()
      await reopened.goto(resume)
      await expect(score(reopened, 2)).toBeEditable({ timeout: 15_000 })
      await expect(button('Spieler 2 zulassen')).toHaveCount(0)
      await score(reopened, 2).fill('25')
      await reopened.getByRole('button', { name: 'Eintrag senden' }).click()
      await expect(score(page, 2)).toHaveValue('25')
      await expectNoArchive(reopened)
      expect(sent).toHaveLength(1)
    } finally {
      await guest.close()
    }
  })

  test('Bei null Punkten und nach Sitzentzug geht kein Push an das geschlossene Handy', async ({
    browser,
    page,
  }) => {
    const guest = await browser.newContext()
    const other = await browser.newContext()
    try {
      const { button, url, phone, sent } = await preparePush(page, guest, other)
      await phone.close()
      const one = await requestSeat(other, url, 1)
      await button('Spieler 1 zulassen').click()
      await expect(one.points).toBeEditable()
      await score(page, 2).fill('0')
      await button('Alle erinnern').click()
      await expect(page.getByText('1 von 1 Handy erreicht')).toBeVisible()
      await page.clock.fastForward(5100)
      expect(sent).toEqual([])

      await score(page, 2).clear()
      await button('Live teilen').click()
      await button('Zugriff für Spieler 2 entziehen').click()
      await button('Weiterspielen').click()
      await button('Alle erinnern').click()
      await page.clock.fastForward(5100)
      await expect(page.getByText('1 von 1 Handy erreicht')).toBeVisible()
      expect(sent).toEqual([])
    } finally {
      await Promise.all([guest.close(), other.close()])
    }
  })

  test('Push ausschalten entfernt das Abo und unterbindet spätere Sendungen', async ({ browser, page }) => {
    const guest = await browser.newContext()
    try {
      const { button, phone, sent, enable, disable } = await preparePush(page, guest)
      const overview = page.getByRole('group', { name: 'Punkteeingaben' })
      const sendTest = overview.getByRole('button', { name: 'Testnachricht an Spieler 2 senden' })
      await expect(sendTest).toBeEnabled()
      await disable.click()
      await expect(enable).toBeVisible()
      await expect(sendTest).toHaveCount(0)
      await expect(overview.getByText('Push aus', { exact: true })).toBeVisible()
      await expect.poll(() => phone.evaluate(() => localStorage.getItem('test-push-active'))).toBeNull()
      await phone.close()
      await button('Alle erinnern').click()
      await page.clock.fastForward(5100)
      await expect(button('Alle erinnern')).toBeEnabled()
      expect(sent).toEqual([])
    } finally {
      await guest.close()
    }
  })

  test('Ersetzt ein ungültiges Abo beim erneuten Aktivieren', async ({ browser, page }) => {
    const guest = await browser.newContext()
    try {
      const { button, phone, url } = await preparePush(page, guest)
      await phone.close()
      await page.route('**/api/push', (route) => route.fulfill({ status: 410, json: { ok: false } }))
      await button('Alle erinnern').click()
      await expect(page.getByText('Push fehlgeschlagen bei 1 von 1')).toBeVisible({ timeout: 10000 })
      const reopened = await guest.newPage()
      await reopened.goto(url.href)
      const enable = reopened.getByRole('button', { name: 'Push aktivieren', exact: true })
      await expect(enable).toBeVisible({ timeout: 15_000 })
      await expect.poll(() => reopened.evaluate(() => localStorage.getItem('test-push-active'))).toBeNull()
      await enable.click()
      await expect(reopened.getByRole('button', { name: 'Push ausschalten' })).toBeVisible()
    } finally {
      await guest.close()
    }
  })
})

test('Tischmodus schützt Handypunkte vor paralleler Wertung und zeigt Zuschauern die nächste Runde', async ({
  browser,
  page,
}) => {
  const guest = await browser.newContext()
  const spectator = await browser.newContext()
  try {
    const { button, url } = await openShare(page, guest, spectator)
    for (const seat of [1, 3, 4]) await score(page, seat).fill('10')
    await button('Tischmodus').click()
    const table = page.getByRole('dialog', { name: 'Tischmodus' })
    await expect(table).toBeVisible()

    const viewer = await spectator.newPage()
    await viewer.goto(url.href)
    await viewer.getByRole('button', { name: 'Tischmodus', exact: true }).click({ timeout: 15_000 })
    const screen = viewer.getByRole('dialog', { name: 'Tischmodus' })
    const card = screen.getByRole('region', { name: 'Spielstand für Spieler 2' })
    await expect(table.getByRole('switch', { name: 'Automatische Ansagen' })).toBeVisible()
    await expect(viewer.getByRole('switch', { name: 'Automatische Ansagen' })).toHaveCount(0)
    await expect(viewer.getByRole('button', { name: 'Sprachansagen einstellen' })).toHaveCount(0)
    await expect(screen.getByText('Live · Nur Ansicht')).toBeVisible()
    await expect(card.getByText('Noch offen')).toBeVisible()

    const { phone, points, phase, send } = await requestSeat(guest, url, 2)
    await table.getByRole('button', { name: 'Spieler 2 zulassen' }).click()
    await expect(points).toBeEditable()
    const edit = table.getByRole('button', { name: 'Wertung für Spieler 2' })
    await expect(phone.getByRole('switch', { name: 'Automatische Ansagen' })).toHaveCount(0)
    await expect(phone.getByRole('button', { name: 'Sprachansagen einstellen' })).toHaveCount(0)
    await edit.click()
    const sheet = page.getByRole('dialog', { name: 'Restpunkte', exact: true })
    await sheet.getByRole('button', { name: '25 Punkte', exact: true }).click()
    const save = sheet.getByRole('button', { name: 'Übernehmen' })
    await expect(save).toBeEnabled()

    await phone.getByRole('button', { name: 'Hand leer, 0 Punkte', exact: true }).click()
    await expect(points).toHaveValue('0')
    await expect(phase).toHaveAttribute('aria-pressed', 'true')
    await expect(sheet.getByLabel('Restpunkte für Spieler 2')).toHaveValue('25')
    await expect(card.getByText('Noch offen')).toBeVisible()
    await send.click()
    await expect(sheet.getByRole('alert')).toContainText('Der Eintrag hat sich inzwischen geändert.')
    await expect(save).toHaveCount(0)
    await sheet.getByRole('button', { name: 'Zum Spielstand' }).click()
    await expect(edit).toHaveText('Hand leer')

    await expect(card.getByText('Hand leer')).toBeVisible()
    await expect(card.getByText('Ausgelegt')).toBeVisible()
    await expect(screen.getByRole('textbox')).toHaveCount(0)
    await expect(
      screen.getByRole('button', {
        name: /Wertung für|Phase ausgelegt von|Runde werten|Weiter werten|Runde abschließen|Mein Eintrag/,
      }),
    ).toHaveCount(0)
    await table.getByRole('button', { name: 'Runde abschließen' }).click()
    await expect(screen.getByRole('heading', { name: 'Runde 2', exact: true })).toBeVisible()
    await expect(card.getByText('Phase 2', { exact: true })).toBeVisible()
    await expect(card.getByText('Noch offen')).toBeVisible()
    await expectNoArchive(viewer)
  } finally {
    await Promise.all([guest.close(), spectator.close()])
  }
})
