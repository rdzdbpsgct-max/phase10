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

async function openShare(page: Page, guest: BrowserContext) {
  const peers = new Map<string, WebSocketRoute>()
  await localPeers(page.context(), peers)
  await localPeers(guest, peers)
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
