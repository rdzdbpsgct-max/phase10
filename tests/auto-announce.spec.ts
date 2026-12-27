import { expect, test, type Locator, type Page } from '@playwright/test'

const tap = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true }).click()
const automatic = (scope: Page | Locator) =>
  scope.getByRole('switch', { name: 'Automatische Ansagen', exact: true })
const table = (page: Page) => page.getByRole('dialog', { name: 'Tischmodus', exact: true })
const points = (page: Page, player: string) => page.getByLabel('Restpunkte für ' + player, { exact: true })

async function prepareSpeech(page: Page, local = true) {
  await page.addInitScript((local) => {
    const voices = [
      { lang: 'de-DE', localService: false },
      { lang: 'en-US', localService: true },
    ]
    if (local) voices.push({ lang: 'de-AT', localService: true })
    const synth = Object.assign(new EventTarget(), {
      getVoices: () => voices,
      speaking: false,
      speak(line: SpeechSynthesisUtterance) {
        // Der Verlauf überlebt Abbruch und Neuladen, damit doppelte Ansagen auffallen.
        const history = JSON.parse(sessionStorage.getItem('test-spoken') ?? '[]')
        history.push({ text: line.text, lang: line.lang, local: line.voice?.localService })
        sessionStorage.setItem('test-spoken', JSON.stringify(history))
        synth.speaking = true
      },
      cancel() {
        synth.speaking = false
      },
    })
    Object.defineProperty(window, 'speechSynthesis', { value: synth })
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class {
        constructor(public text: string) {}
      },
    })
  }, local)
  await page.goto('/')
}

async function spoken(page: Page, ...lines: string[]) {
  await expect
    .poll(() => page.evaluate(() => JSON.parse(sessionStorage.getItem('test-spoken') ?? '[]')))
    .toEqual(lines.map((text) => ({ text, lang: 'de-AT', local: true })))
}

test('Nur ein gültiger Rundenabschluss löst die Ansage aus, Neuladen und Rücknahme bleiben stumm', async ({
  page,
}) => {
  await prepareSpeech(page)
  await tap(page, 'Spiel starten')
  const toggle = automatic(page)
  await expect(toggle).toBeVisible()
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await spoken(page)
  await tap(page, 'Runde abschließen')
  await expect(page.getByRole('alert')).toBeVisible()
  for (const seat of [1, 2, 3, 4]) await points(page, 'Spieler ' + seat).fill(seat === 3 ? '0' : '5')
  await spoken(page)
  await tap(page, 'Runde abschließen')
  const result =
    'Spieler 3 gewinnt Runde 1 und liegt in Führung. Runde 2. Spieler 2 gibt jedem zehn Karten. Spieler 3 beginnt.'
  await spoken(page, result)
  await page.reload()
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('heading', { name: 'Runde 2' })).toBeVisible()
  await spoken(page, result)
  await tap(page, 'Rückgängig')
  await tap(page, 'Zurücknehmen')
  await expect(points(page, 'Spieler 3')).toHaveValue('0')
  await spoken(page, result)
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await tap(page, 'Runde abschließen')
  await expect(page.getByRole('heading', { name: 'Runde 2' })).toBeVisible()
  await page.reload()
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await spoken(page, result)
})

test('Tischmodus und normale Ansicht teilen die Einstellung bis zum Finale und zur Revanche', async ({
  page,
}) => {
  await prepareSpeech(page)
  await tap(page, 'Spieler 4 entfernen')
  await tap(page, 'Spieler 3 entfernen')
  await page.getByLabel('Name Spieler 1').fill('Rot')
  await page.getByLabel('Name Spieler 2').fill('Blau')
  await page.getByRole('button', { name: /Kurzspiel/ }).click()
  await page.getByLabel('Zielphase').selectOption('2')
  await tap(page, 'Spiel starten')
  await points(page, 'Rot').fill('0')
  await points(page, 'Blau').fill('20')
  await tap(page, 'Tischmodus')
  const board = table(page)
  const toggle = automatic(board)
  await expect(toggle).toBeVisible()
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await toggle.click()
  await spoken(page)
  await tap(board, 'Runde abschließen')
  const first = 'Rot gewinnt Runde 1 und liegt in Führung. Runde 2. Blau gibt jedem zehn Karten. Rot beginnt.'
  await expect(board.getByRole('heading', { name: 'Runde 2' })).toBeVisible()
  await spoken(page, first)
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  expect(await page.evaluate(() => speechSynthesis.speaking)).toBe(true)
  await toggle.click()
  await expect.poll(() => page.evaluate(() => speechSynthesis.speaking)).toBe(false)
  await tap(board, 'Tischmodus schließen')
  await expect(automatic(page)).toHaveAttribute('aria-checked', 'false')
  await automatic(page).click()
  await tap(page, 'Phase ausgelegt von Rot')
  await points(page, 'Rot').fill('5')
  await points(page, 'Blau').fill('0')
  await spoken(page, first)
  await tap(page, 'Runde abschließen')
  await expect(page.getByRole('heading', { name: 'Rot gewinnt!' })).toBeVisible()
  const final = 'Blau gewinnt Runde 2. Rot gewinnt die Partie.'
  await spoken(page, first, final)
  await tap(page, 'Revanche')
  await expect(automatic(page)).toHaveAttribute('aria-checked', 'true')
  await expect.poll(() => page.evaluate(() => speechSynthesis.speaking)).toBe(false)
  await spoken(page, first, final)
})

test('Ohne lokale deutsche Stimme bleiben automatische Ansagen in beiden Ansichten deaktiviert', async ({
  page,
}) => {
  await prepareSpeech(page, false)
  await tap(page, 'Spiel starten')
  await expect(automatic(page)).toBeDisabled()
  await tap(page, 'Tischmodus')
  await expect(automatic(table(page))).toBeDisabled()
  await spoken(page)
})
