import { expect, test, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function checkSeats(page: Page, dealer: number, starter: number) {
  await expect(page.getByText('Gibt Karten', { exact: true })).toBeVisible()
  await expect(page.getByText('Fängt an', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Name Spieler ' + dealer)).toHaveAccessibleDescription('Gibt Karten')
  await expect(page.getByLabel('Name Spieler ' + starter)).toHaveAccessibleDescription('Fängt an')
  await expect(page.getByRole('button', { name: / als ersten Geber wählen$/, pressed: true })).toHaveCount(1)
}

test('Geber bleibt beim Verschieben am Spieler, der nächste Platz fängt an', async ({ page }) => {
  await page.goto('/')
  await checkSeats(page, 1, 2)
  await page.getByLabel('Name Spieler 4').fill('Rot')
  const choose = button(page, 'Rot als ersten Geber wählen')
  await choose.click()
  await checkSeats(page, 4, 1)
  await button(page, 'Rot verschieben').press('ArrowUp')
  await expect(choose).toHaveAttribute('aria-pressed', 'true')
  await checkSeats(page, 3, 4)
  await button(page, 'Weitere Optionen').click()
  const dealer = page.getByRole('combobox', { name: 'Erster Geber' })
  await expect(dealer).toHaveValue('2')
  await dealer.selectOption('1')
  await checkSeats(page, 2, 3)
  await button(page, 'Spieler 2 entfernen').click()
  await checkSeats(page, 1, 2)
})

test('Auslosen erhält die Sitzfolge und übernimmt den Geber auch nach Neuladen', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await button(page, 'Hellmodus').click()
  await page.getByLabel('Name Spieler 3').fill('Blau')
  await page.evaluate(() => {
    Math.random = () => 0.625
  })
  await button(page, 'Geber auslosen').click()
  await checkSeats(page, 3, 4)
  await expect(page.getByLabel('Name Spieler 3')).toHaveValue('Blau')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.reload()
  await checkSeats(page, 3, 4)
  await button(page, 'Spiel starten').click()
  await expect(page.getByRole('button', { name: /^Verlauf für Blau \d+\. Platz/ })).toContainText(
    'Gibt Karten',
  )
})
