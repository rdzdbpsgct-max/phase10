import { expect, test, type Locator, type Page } from '@playwright/test'

const tap = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true }).click()
const automatic = (page: Page) => page.getByRole('switch', { name: 'Automatische Ansagen', exact: true })
const speaking = (page: Page) => page.evaluate(() => JSON.parse(document.body.dataset.testSpeech ?? 'null'))

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const voices: SpeechSynthesisVoice[] = [
      { name: 'Cloud', voiceURI: 'remote', lang: 'de-DE', localService: false, default: true },
      { name: 'English', voiceURI: 'en', lang: 'en-US', localService: true, default: false },
      { name: 'Zinn', voiceURI: 'at', lang: 'de-AT', localService: true, default: false },
      { name: 'Azur', voiceURI: 'ch', lang: 'de-CH', localService: true, default: false },
    ]
    const synth = Object.assign(new EventTarget(), {
      getVoices: () => voices,
      speak({ text, voice, lang, volume, rate }: SpeechSynthesisUtterance) {
        document.body.dataset.testSpeech = JSON.stringify({
          text,
          voice: voice?.voiceURI,
          lang,
          volume,
          rate,
        })
      },
      cancel() {
        delete document.body.dataset.testSpeech
      },
    })
    Object.defineProperty(window, 'speechSynthesis', { value: synth })
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class {
        volume = 1
        rate = 1
        constructor(public text: string) {}
      },
    })
  })
  await page.goto('/')
})

async function openSettings(page: Page, scope: Page | Locator = page) {
  await tap(scope, 'Sprachansagen einstellen')
  const dialog = page.getByRole('dialog', { name: 'Sprachansagen', exact: true })
  await expect(dialog).toBeVisible()
  return {
    dialog,
    voice: dialog.getByRole('combobox', { name: 'Stimme' }),
    volume: dialog.getByRole('slider', { name: 'Lautstärke' }),
    rate: dialog.getByRole('slider', { name: 'Sprechtempo' }),
  }
}

test('Vorschau, manuelle und automatische Ansagen nutzen die gewählte lokale Stimme, Lautstärke und Tempo', async ({
  page,
}) => {
  await tap(page, 'Spiel starten')
  await expect(automatic(page)).toHaveAttribute('aria-checked', 'false')
  const { dialog, voice, volume, rate } = await openSettings(page)
  await expect(voice.locator('option')).toHaveText([/Automatisch/i, /Zinn/, /Azur/])
  await expect(voice).toHaveJSProperty('selectedIndex', 0)
  await expect(volume).toHaveValue('100')
  await expect(volume).toHaveAttribute('min', '0')
  await expect(volume).toHaveAttribute('max', '100')
  await expect(rate).toHaveValue('1')
  await expect(rate).toHaveAttribute('min', '0.5')
  await expect(rate).toHaveAttribute('max', '2')
  await expect(rate).toHaveAttribute('step', '0.1')
  await voice.selectOption({ index: 2 })
  await volume.fill('35')
  await rate.fill('1.3')
  const selected = { voice: 'ch', lang: 'de-CH', volume: 0.35, rate: 1.3 }
  await tap(dialog, 'Testansage abspielen')
  await expect.poll(() => speaking(page)).toEqual({ ...selected, text: expect.stringMatching(/\S/) })
  await tap(dialog, 'Testansage stoppen')
  await expect.poll(() => speaking(page)).toBeNull()
  await tap(dialog, 'Speichern')
  await expect(dialog).toBeHidden()
  await expect(automatic(page)).toHaveAttribute('aria-checked', 'false')
  await tap(page, 'Runde ansagen')
  await expect.poll(() => speaking(page)).toEqual({ ...selected, text: expect.stringMatching(/^Runde 1\./) })
  await tap(page, 'Ansage stoppen')

  await page.reload()
  await openSettings(page)
  await expect(voice).toHaveJSProperty('selectedIndex', 2)
  await expect(volume).toHaveValue('35')
  await expect(rate).toHaveValue('1.3')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await automatic(page).click()
  for (const seat of [1, 2, 3, 4]) {
    await page.getByLabel('Restpunkte für Spieler ' + seat).fill(seat === 3 ? '0' : '5')
  }
  expect(await speaking(page)).toBeNull()
  await tap(page, 'Runde abschließen')
  await expect
    .poll(() => speaking(page))
    .toEqual({
      ...selected,
      text: expect.stringMatching(/^Spieler 3 gewinnt Runde 1 .*Runde 2\./),
    })
})

test('Escape stoppt die Testansage und verwirft die Änderungen, der Tischmodus bleibt offen', async ({
  page,
}) => {
  await tap(page, 'Spiel starten')
  await tap(page, 'Tischmodus')
  const table = page.getByRole('dialog', { name: 'Tischmodus', exact: true })
  const { dialog, voice, volume, rate } = await openSettings(page, table)
  await voice.selectOption({ index: 2 })
  await volume.fill('50')
  await rate.fill('0.8')
  await tap(dialog, 'Testansage abspielen')
  await expect.poll(() => speaking(page)).toMatchObject({ voice: 'ch', volume: 0.5, rate: 0.8 })
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(table).toBeVisible()
  await expect.poll(() => speaking(page)).toBeNull()
  await tap(table, 'Runde ansagen')
  await expect.poll(() => speaking(page)).toMatchObject({ voice: 'at', lang: 'de-AT', volume: 1, rate: 1 })
})

test('Vor dem Spiel testen, bei stummer Vorschau die Standardwerte zurückholen und übernehmen', async ({
  page,
}) => {
  await tap(page, 'Einstellungen')
  await page.getByRole('button', { name: /^Sprachansagen Stimme, Inhalte/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Sprachansagen' })
  const volume = dialog.getByRole('slider', { name: 'Lautstärke' })
  await tap(dialog, 'Testansage abspielen')
  await expect.poll(() => speaking(page)).toMatchObject({ voice: 'at', rate: 1 })
  await volume.fill('0')
  await expect.poll(() => speaking(page)).toBeNull()
  await expect(dialog.getByRole('button', { name: 'Testansage abspielen' })).toBeDisabled()
  await tap(dialog, 'Standardwerte')
  await expect(volume).toHaveValue('100')
  await volume.fill('85')
  await tap(dialog, 'Speichern')
  await tap(page, 'Schließen')
  await tap(page, 'Spiel starten')
  await tap(page, 'Runde ansagen')
  await expect.poll(() => speaking(page)).toMatchObject({ volume: 0.85 })
})

test('Die gespeicherte Stimme kommt nach einer vorübergehenden Lücke ohne neue Eingabe zurück', async ({
  page,
}) => {
  await tap(page, 'Spiel starten')
  const { dialog, voice } = await openSettings(page)
  await voice.selectOption({ index: 2 })
  await tap(dialog, 'Speichern')
  const voices = await page.evaluate(() => speechSynthesis.getVoices())
  const replace = (list: SpeechSynthesisVoice[]) =>
    page.evaluate((list) => {
      speechSynthesis.getVoices = () => list
      speechSynthesis.dispatchEvent(new Event('voiceschanged'))
    }, list)
  await replace(voices.slice(0, 2))
  await openSettings(page)
  await expect(voice).toBeDisabled()
  await expect(dialog.getByRole('button', { name: 'Testansage abspielen' })).toBeDisabled()
  await replace(voices.slice(0, 3))
  await expect(dialog.getByText(/Bis sie wieder verfügbar ist/)).toBeVisible()
  await tap(dialog, 'Testansage abspielen')
  await expect.poll(() => speaking(page)).toMatchObject({ voice: 'at' })
  await tap(dialog, 'Testansage stoppen')
  await replace(voices)
  await expect(voice).toHaveValue('ch')
  expect(await speaking(page)).toBeNull()
  await tap(dialog, 'Testansage abspielen')
  await expect.poll(() => speaking(page)).toMatchObject({ voice: 'ch' })
})

async function openContents(page: Page) {
  const { dialog } = await openSettings(page)
  await tap(dialog, 'Inhalte')
  const checkbox = (name: string) => dialog.getByRole('checkbox', { name, exact: true })
  const button = (name: string) => dialog.getByRole('button', { name, exact: true })
  return { dialog, checkbox, button }
}

test('Standardwerte machen eine leere Auswahl wieder abspielbar und speicherbar', async ({ page }) => {
  await tap(page, 'Spiel starten')
  const { dialog, checkbox, button } = await openContents(page)
  const enabled = ['Rundensieger', 'Wer gibt', 'Wer anfängt']
  async function checkDefaults() {
    for (const name of enabled) await expect(checkbox(name)).toBeChecked()
    for (const name of ['Punkte', 'Phasen']) await expect(checkbox(name)).not.toBeChecked()
    await expect(button('Nur Führung')).toHaveAttribute('aria-pressed', 'true')
    await expect(button('Testansage abspielen')).toBeEnabled()
    await expect(button('Speichern')).toBeEnabled()
  }
  await checkDefaults()
  for (const name of enabled) await checkbox(name).click()
  await tap(dialog, 'Aus')
  await expect(button('Aus')).toHaveAttribute('aria-pressed', 'true')
  await expect(button('Testansage abspielen')).toBeDisabled()
  await expect(button('Speichern')).toBeDisabled()
  await tap(dialog, 'Standardwerte')
  await checkDefaults()
})

test('Die Testansage trennt Geber und Startspieler, Schließen verwirft den Entwurf', async ({ page }) => {
  await tap(page, 'Spiel starten')
  const { dialog, checkbox } = await openContents(page)
  await tap(dialog, 'Aus')
  await checkbox('Rundensieger').click()
  await checkbox('Wer anfängt').click()
  await tap(dialog, 'Testansage abspielen')
  await expect.poll(async () => (await speaking(page))?.text).toMatch(/gibt/i)
  expect((await speaking(page)).text).not.toMatch(/beginnt|gewinnt|Führung/i)
  await tap(dialog, 'Testansage stoppen')
  await checkbox('Wer anfängt').click()
  await checkbox('Wer gibt').click()
  await tap(dialog, 'Testansage abspielen')
  await expect.poll(async () => (await speaking(page))?.text).toMatch(/beginnt/i)
  expect((await speaking(page)).text).not.toMatch(/gibt|gewinnt|Führung/i)
  await tap(dialog, 'Schließen')
  await expect.poll(() => speaking(page)).toBeNull()
  await expect(automatic(page)).toHaveAttribute('aria-checked', 'false')
  await tap(page, 'Runde ansagen')
  await expect.poll(async () => (await speaking(page))?.text).toMatch(/Spieler 1 gibt .*Spieler 2 beginnt/)
})

test('Alle Plätze mit Punkten und Phasen gelten nach Neuladen automatisch und manuell', async ({ page }) => {
  await tap(page, 'Spiel starten')
  const { dialog, checkbox, button } = await openContents(page)
  await tap(dialog, 'Alle Plätze')
  for (const name of ['Rundensieger', 'Wer gibt', 'Wer anfängt', 'Punkte', 'Phasen']) {
    await checkbox(name).click()
  }
  await tap(dialog, 'Speichern')
  await expect(dialog).toBeHidden()
  await page.reload()
  await openContents(page)
  await expect(button('Alle Plätze')).toHaveAttribute('aria-pressed', 'true')
  await expect(checkbox('Punkte')).toBeChecked()
  await expect(checkbox('Phasen')).toBeChecked()
  await tap(dialog, 'Schließen')
  await automatic(page).click()
  for (const [seat, points] of [15, 5, 0, 20].entries()) {
    await page.getByLabel('Restpunkte für Spieler ' + (seat + 1)).fill(String(points))
  }
  async function checkRanking() {
    await expect.poll(async () => (await speaking(page))?.text).toMatch(/Platz 1.*Platz 2/s)
    const { text } = await speaking(page)
    expect(text).toMatch(/\b0 Punkte\b/)
    expect(text).toContain('Phase 2')
    expect(text).not.toMatch(/gewinnt|Sieger|gibt|beginnt|Führung/i)
  }
  await tap(page, 'Runde abschließen')
  await checkRanking()
  await tap(page, 'Ansage stoppen')
  await expect.poll(() => speaking(page)).toBeNull()
  await tap(page, 'Runde ansagen')
  await checkRanking()
})
