import { expect, test, type Locator, type Page } from '@playwright/test'

const tap = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true }).click()
const sections = ['Rundensieger', 'Platzierungen', 'Punkte', 'Phasen', 'Wer gibt', 'Wer anfängt']
const grip = (dialog: Locator, name: string) =>
  dialog.getByRole('button', { name: name + ' verschieben', exact: true })
const after = (dialog: Locator, name: string) =>
  dialog.getByRole('combobox', { name: 'Pause nach ' + name, exact: true })
const pause = (dialog: Locator) => dialog.getByRole('slider', { name: 'Pause zwischen Ansagen' })

type TestSpeech = SpeechSynthesis & { lines: string[]; finish: () => void }
const lines = (page: Page) => page.evaluate(() => (speechSynthesis as TestSpeech).lines)
const finish = (page: Page) => page.evaluate(() => (speechSynthesis as TestSpeech).finish())

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') })
  await page.addInitScript(() => {
    let active: SpeechSynthesisUtterance | null = null
    const synth = Object.assign(new EventTarget(), {
      lines: [] as string[],
      getVoices: () => [{ name: 'Test', voiceURI: 'local', lang: 'de-DE', localService: true }],
      speak(line: SpeechSynthesisUtterance) {
        active = line
        synth.lines.push(line.text)
      },
      finish() {
        if (!active) throw new Error('Keine laufende Ansage')
        const line = active
        active = null
        line.onend?.(new Event('end') as SpeechSynthesisEvent)
      },
      cancel() {
        active = null
      },
    })
    Object.defineProperty(window, 'speechSynthesis', { value: synth })
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class {
        constructor(public text: string) {}
      },
    })
  })
  await page.goto('/')
  await tap(page, 'Spiel starten')
})

async function openSettings(page: Page) {
  await tap(page, 'Sprachansagen einstellen')
  return page.getByRole('dialog', { name: 'Sprachansagen', exact: true })
}

async function checkOrder(dialog: Locator, expected: string[]) {
  const grips = dialog.getByRole('button', { name: / verschieben$/ })
  await expect(grips).toHaveCount(expected.length)
  for (const [i, name] of expected.entries()) {
    await expect(grips.nth(i)).toHaveAccessibleName(name + ' verschieben')
  }
}

test('Ziehen und Pfeiltasten ändern die Reihenfolge, die Pause bleibt beim Inhalt', async ({ page }) => {
  const dialog = await openSettings(page)
  const volume = dialog.getByRole('slider', { name: 'Lautstärke' })
  await volume.fill('65')
  await tap(dialog, 'Inhalte')
  const points = dialog.getByRole('checkbox', { name: 'Punkte', exact: true })
  await points.click()
  await tap(dialog, 'Reihenfolge')
  await checkOrder(dialog, sections)
  const slider = pause(dialog)
  await expect(slider).toHaveValue('0')
  await expect(slider).toHaveAttribute('min', '0')
  await expect(slider).toHaveAttribute('max', '5')
  await expect(slider).toHaveAttribute('step', '0.5')
  await slider.fill('1.5')
  await expect(after(dialog, 'Phasen')).toHaveCount(0)
  await expect(after(dialog, 'Wer anfängt')).toHaveCount(0)
  await after(dialog, 'Rundensieger').selectOption('0.5')

  await grip(dialog, 'Punkte').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const start = (await grip(dialog, 'Wer anfängt').boundingBox())!
  const end = (await grip(dialog, 'Rundensieger').boundingBox())!
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2)
  await page.mouse.down()
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 12 })
  await page.mouse.up()
  const moved = ['Wer anfängt', 'Rundensieger', 'Platzierungen', 'Punkte', 'Phasen', 'Wer gibt']
  await checkOrder(dialog, moved)
  await expect(after(dialog, 'Wer anfängt')).toHaveValue('auto')
  await expect(after(dialog, 'Wer gibt')).toHaveCount(0)
  await grip(dialog, 'Phasen').press('ArrowUp')
  await checkOrder(dialog, ['Wer anfängt', 'Rundensieger', 'Platzierungen', 'Phasen', 'Punkte', 'Wer gibt'])
  await grip(dialog, 'Phasen').press('ArrowDown')
  await checkOrder(dialog, moved)
  await tap(dialog, 'Speichern')
  await page.reload()
  await openSettings(page)
  await tap(dialog, 'Reihenfolge')
  await checkOrder(dialog, moved)
  await expect(slider).toHaveValue('1.5')
  await expect(after(dialog, 'Rundensieger')).toHaveValue('0.5')
  await tap(dialog, 'Standardwerte')
  await checkOrder(dialog, sections)
  await expect(slider).toHaveValue('0')
  await expect(after(dialog, 'Rundensieger')).toHaveValue('auto')
  await tap(dialog, 'Inhalte')
  await expect(points).toBeChecked()
  await tap(dialog, 'Speichern')
  await openSettings(page)
  await expect(volume).toHaveValue('65')
})

test('Antippen verschiebt die Ansage, Schließen verwirft den neuen Ablauf', async ({ page }, testInfo) => {
  const dialog = await openSettings(page)
  await tap(dialog, 'Reihenfolge')
  const pick = (name: string) => {
    const item = grip(dialog, name)
    return testInfo.project.use.hasTouch ? item.tap() : item.click()
  }
  await pick('Wer gibt')
  await expect(grip(dialog, 'Wer gibt')).toHaveAttribute('aria-pressed', 'true')
  await pick('Rundensieger')
  await checkOrder(dialog, ['Wer gibt', 'Rundensieger', 'Platzierungen', 'Punkte', 'Phasen', 'Wer anfängt'])
  await pause(dialog).fill('2')
  await after(dialog, 'Wer gibt').selectOption('0')
  await tap(dialog, 'Testansage abspielen')
  await expect.poll(() => lines(page)).toEqual([expect.stringMatching(/Blau gibt.*Gelb gewinnt/)])
  await tap(dialog, 'Schließen')
  await openSettings(page)
  await tap(dialog, 'Reihenfolge')
  await checkOrder(dialog, sections)
  await expect(pause(dialog)).toHaveValue('0')
  await expect(after(dialog, 'Wer gibt')).toHaveValue('auto')
})

test('Vorschau wartet ab Sprachende und lässt sich während der Pause stoppen oder schließen', async ({
  page,
}) => {
  const dialog = await openSettings(page)
  await tap(dialog, 'Inhalte')
  await tap(dialog, 'Aus')
  await tap(dialog, 'Reihenfolge')
  await pause(dialog).fill('1.5')
  await after(dialog, 'Rundensieger').selectOption('0.5')
  await tap(dialog, 'Testansage abspielen')
  await page.clock.pauseAt(new Date('2026-01-01T12:01:00Z'))
  const winner = expect.stringContaining('Gelb gewinnt Runde 1')
  await expect.poll(() => lines(page)).toEqual([winner])
  await finish(page)
  await page.clock.fastForward(499)
  expect(await lines(page)).toEqual([winner])
  await page.clock.fastForward(1)
  await expect.poll(() => lines(page)).toEqual([winner, expect.stringContaining('Blau gibt')])
  await finish(page)
  await page.clock.fastForward(1000)
  await tap(dialog, 'Testansage stoppen')
  await page.clock.fastForward(6000)
  expect(await lines(page)).toHaveLength(2)
  await tap(dialog, 'Testansage abspielen')
  await finish(page)
  await tap(dialog, 'Schließen')
  await page.clock.fastForward(6000)
  expect(await lines(page)).toHaveLength(3)
})

test('Die automatische Rundenansage beachtet die gespeicherte Reihenfolge und Pause', async ({ page }) => {
  const dialog = await openSettings(page)
  await tap(dialog, 'Inhalte')
  await tap(dialog, 'Aus')
  await tap(dialog, 'Reihenfolge')
  await grip(dialog, 'Wer anfängt').press('ArrowUp')
  await pause(dialog).fill('1')
  await tap(dialog, 'Speichern')
  await page.getByRole('switch', { name: 'Automatische Ansagen' }).click()
  for (const seat of [1, 2, 3, 4]) {
    await page.getByLabel('Restpunkte für Spieler ' + seat).fill(seat === 3 ? '0' : '5')
  }
  await tap(page, 'Runde abschließen')
  await page.clock.pauseAt(new Date('2026-01-01T12:01:00Z'))
  const winner = expect.stringContaining('Spieler 3 gewinnt Runde 1')
  await expect.poll(() => lines(page)).toEqual([winner])
  await finish(page)
  await page.clock.fastForward(999)
  expect(await lines(page)).toEqual([winner])
  await page.clock.fastForward(1)
  const starter = expect.stringContaining('Spieler 3 beginnt')
  await expect.poll(() => lines(page)).toEqual([winner, starter])
  await finish(page)
  await page.clock.fastForward(1000)
  await expect.poll(() => lines(page)).toEqual([winner, starter, expect.stringContaining('Spieler 2 gibt')])
  await finish(page)
  await expect(page.getByRole('button', { name: 'Runde ansagen', exact: true })).toBeVisible()
})
