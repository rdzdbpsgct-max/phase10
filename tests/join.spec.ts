import { expect, test, type Page } from '@playwright/test'
import { key } from '../src/store'

// Rein synthetischer Test ohne Kontakt zur Vermittlung.
test.use({ trace: 'off', screenshot: 'off' })
const fragment = '#live=P10-' + 'a'.repeat(32) + '.' + 'b'.repeat(32)
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const join = 'Mit Link beitreten'

test('Im normalen Browser bleibt die lokale Startseite unverändert', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Neues Spiel' })).toBeVisible()
  await expect(button(page, join)).toHaveCount(0)
})

test.describe('Beitritt aus der installierten App', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'standalone', { value: true })
      Object.defineProperty(navigator, 'onLine', { value: false })
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          readText: async () => {
            document.body.dataset.paste = 'requested'
            throw new DOMException('Kein Zugriff', 'NotAllowedError')
          },
        },
      })
    })
    await page.goto('/')
  })

  test('liest die Zwischenablage nur auf Wunsch und prüft manuell eingefügte Links', async ({ page }) => {
    const start = page.url()
    await button(page, join).click()
    const field = page.getByLabel('Einladungslink', { exact: true })
    await expect(field).toBeVisible()
    expect(await page.locator('body').getAttribute('data-paste')).toBeNull()
    await button(page, 'Einfügen').click()
    await expect(page.getByRole('alert')).toContainText('gedrückt')
    for (const invalid of [fragment, start + '#live=unvollständig', 'https://example.invalid/' + fragment]) {
      await field.fill(invalid)
      await button(page, 'Beitreten').click()
      await expect(page.getByRole('alert')).toContainText('vollständigen Einladungslink')
      await expect(page).toHaveURL(start)
    }
    await field.fill(start + '?test=1' + fragment)
    await button(page, 'Beitreten').click()
    await expect(page.getByRole('heading', { name: 'Spieltisch nicht erreichbar' })).toBeVisible()
    expect(page.url() === start + fragment).toBe(true)
    expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull()
  })

  test('der Tischwechsel verlangt bei einer laufenden Partie eine Bestätigung', async ({ page }) => {
    const start = page.url()
    await button(page, 'Spiel starten').click()
    await page.getByLabel('Restpunkte für Spieler 1', { exact: true }).fill('15')
    await button(page, 'Einstellungen').click()
    await button(page, join).click()
    await page.getByLabel('Einladungslink', { exact: true }).fill(start + fragment)
    await button(page, 'Beitreten').click()
    await expect(page.getByText(/Eine laufende Live-Freigabe endet/)).toBeVisible()
    await button(page, 'Abbrechen').click()
    await button(page, 'Schließen').click()
    await expect(page).toHaveURL(start)
    await expect(page.getByLabel('Restpunkte für Spieler 1', { exact: true })).toHaveValue('15')
  })
})
