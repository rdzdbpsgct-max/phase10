import { expect, test, type Page } from '@playwright/test'

const table = (page: Page) => page.getByRole('dialog', { name: 'Tischmodus', exact: true })
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Restpunkte', exact: true })
const byName = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const tap = (page: Page, name: string) => byName(page, name).click()
const points = (page: Page, n: number) => page.getByLabel('Restpunkte für Spieler ' + n, { exact: true })

test('Tischmodus führt reihum an eingetragenen Sitzen vorbei und wartet auf die Bestätigung', async ({
  page,
}) => {
  await page.goto('/')
  await tap(page, 'Spiel starten')
  await points(page, 1).fill('35')
  await tap(page, 'Tischmodus')
  const board = table(page)
  await expect(board.locator('.deal-line')).toContainText('Spieler 1gibt')
  await tap(page, 'Phase 1 für Spieler 2 erklären')
  await tap(page, 'Phase 8 nachschlagen')
  await expect(page.getByRole('dialog', { name: 'Phase 8' })).toContainText('derselben Farbe')
  await page.keyboard.press('Escape')
  await expect(board).toBeVisible()
  await board.getByRole('button', { name: 'Phase ausgelegt von Spieler 4' }).click()
  await tap(page, 'Weiter werten')
  await tap(page, 'Spieler 3 hat die Hand leer')
  await expect(sheet(page).getByLabel('Restpunkte für Spieler 4')).toBeEditable()
  await expect(byName(page, 'Phase ausgelegt')).toHaveAttribute('aria-pressed', 'true')
  await tap(page, 'Hand leer, 0 Punkte')
  await expect(sheet(page).getByRole('alert')).toContainText('bereits 0 Punkte')
  await tap(page, '15 Punkte')
  await tap(page, 'Karten zählen')
  await tap(page, 'Joker mehr')
  await page.keyboard.press('Escape')
  await expect(sheet(page).getByLabel('Restpunkte für Spieler 4')).toHaveValue('15')
  await tap(page, 'Weiter zu Spieler 2')
  await tap(page, 'Karten zählen')
  await tap(page, 'Zahlen 10 bis 12 mehr')
  await tap(page, '10 Punkte übernehmen')
  await tap(page, 'Übernehmen')
  await expect(board).toContainText('Alle Punkte sind da')
  await expect(board.getByRole('heading', { name: 'Runde 1' })).toBeVisible()
  await table(page).getByRole('button', { name: 'Runde abschließen' }).click()
  await expect(board.getByRole('region')).toHaveCount(4)
  await expect(board.getByRole('region').first()).toHaveAccessibleName('Spielstand für Spieler 3')
  await expect(board.locator('.deal-line')).toContainText('Spieler 2gibtSpieler 3beginnt')
  await expect(board).toContainText('Runde 1 an Spieler 3')
  await tap(page, 'Tischmodus schließen')
  await tap(page, 'Partierückblick')
  const recap = page.getByRole('dialog', { name: 'Partierückblick' })
  await expect(recap).toContainText('Spieler 3 führt mit 15 Punkten Vorsprung')
  await recap.getByRole('button', { name: /Spieler 4/ }).click()
  await expect(recap).toContainText('Bestes Ergebnis auf Platz 2')
  await tap(page, 'Schließen')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Runde 2' })).toBeVisible()
  await expect(
    page.getByRole('button', { name: /^Verlauf für Spieler 1 \d+\. Platz/ }).locator('..'),
  ).toContainText('35')
})

test('Doppelte Null lässt sich mit einem Schritt korrigieren und behält den manuell gesetzten Haken', async ({
  page,
}) => {
  await page.goto('/')
  await tap(page, 'Spieler 4 entfernen')
  await tap(page, 'Spieler 3 entfernen')
  await tap(page, 'Hellmodus')
  await tap(page, 'Spiel starten')
  await tap(page, 'Phase ausgelegt von Spieler 2')
  await points(page, 1).fill('0')
  await points(page, 2).fill('0')
  await tap(page, 'Tischmodus')
  await tap(page, 'Runde werten')
  await expect(sheet(page).getByLabel('Restpunkte für Spieler 2')).toBeEditable()
  await tap(page, '10 Punkte')
  await expect(byName(page, 'Phase ausgelegt')).toHaveAttribute('aria-pressed', 'true')
  await tap(page, 'Übernehmen')
  await expect(sheet(page)).toHaveCount(0)
  await expect(table(page)).toContainText('Alle Punkte sind da')
  await table(page).getByRole('button', { name: 'Runde abschließen' }).click()
  await expect(table(page).getByText('Phase 2', { exact: true })).toHaveCount(2)
})

test('Im Stechen gibt und beginnt nur, wer noch mitspielt. Der Rückblick folgt der Korrektur.', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Kurzspiel/ }).click()
  await page.getByLabel('Zielphase').selectOption('2')
  await tap(page, 'Spiel starten')
  for (const winner of [1, 3]) {
    for (const seat of [1, 2, 3, 4]) await points(page, seat).fill(seat === winner ? '0' : '5')
    await tap(page, 'Phase ausgelegt von Spieler ' + (winner === 1 ? 3 : 1))
    await tap(page, 'Runde abschließen')
  }
  await tap(page, 'Tischmodus')
  const board = table(page)
  await expect(board.getByRole('heading', { name: 'Stechen' })).toBeVisible()
  await expect(board.getByRole('region')).toHaveCount(2)
  await expect(board.locator('.deal-line')).toContainText('Spieler 3gibtSpieler 1beginnt')
  await tap(page, 'Runde werten')
  await tap(page, 'Spieler 3 hat die Hand leer')
  await tap(page, '5 Punkte')
  await tap(page, 'Übernehmen')
  await table(page).getByRole('button', { name: 'Runde abschließen' }).click()
  await expect(page.getByRole('heading', { name: 'Spieler 3 gewinnt!' })).toBeVisible()
  await tap(page, 'Partierückblick')
  await expect(page.getByRole('dialog')).toContainText('Spieler 3 gewinnt im Stechen')
  await tap(page, 'Schließen')
  await tap(page, 'Rückgängig')
  await tap(page, 'Zurücknehmen')
  await tap(page, 'Partierückblick')
  await expect(page.getByRole('dialog')).toContainText('Das Stechen entscheidet')
})

test('Die Ansage ist freiwillig und wählt nur eine lokale deutsche Stimme', async ({ page }) => {
  await page.addInitScript(() => {
    const stub = Object.assign(new EventTarget(), {
      getVoices: () => [
        { lang: 'de-DE', localService: false },
        { lang: 'en-US', localService: true },
        { lang: 'de-AT', localService: true },
      ],
      speak: (line: SpeechSynthesisUtterance) => {
        document.body.dataset.speech = String(line.voice?.localService) + ' ' + line.lang + ' ' + line.text
      },
      cancel: () => delete document.body.dataset.speech,
    })
    Object.defineProperty(window, 'speechSynthesis', { value: stub })
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class {
        constructor(public text: string) {}
      },
    })
  })
  await page.goto('/')
  await tap(page, 'Spiel starten')
  await tap(page, 'Tischmodus')
  await expect(page.locator('body')).not.toHaveAttribute('data-speech')
  await tap(page, 'Runde ansagen')
  await expect(page.locator('body')).toHaveAttribute(
    'data-speech',
    'true de-AT Runde 1. Spieler 1 gibt jedem zehn Karten. Spieler 2 beginnt.',
  )
  await tap(page, 'Tischmodus schließen')
  await expect(page.locator('body')).not.toHaveAttribute('data-speech')
})
