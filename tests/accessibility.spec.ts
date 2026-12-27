import { test, expect, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function check(page: Page, view: string) {
  await page.evaluate(() => document.fonts.ready)
  await expect
    .poll(
      () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
      { message: view },
    )
    .toBe(true)
  const issues = await page.evaluate(async () => {
    const axe = (window as Window & typeof globalThis & { axe: typeof import('axe-core') }).axe
    const report = await axe.run({
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    })
    return report.violations.map(({ id, nodes }) => [id, nodes.slice(0, 4).map((n) => n.target)])
  })
  expect.soft(issues, view).toEqual([])
}

for (const scheme of ['Dunkel', 'Hell']) {
  test('Bedienung und Kontrast in den Hauptansichten – ' + scheme, async ({ page }) => {
    test.setTimeout(75000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const blocked: string[] = []
    await page.addInitScript({ path: 'node_modules/axe-core/axe.min.js' })
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) => console.warn('CSP ' + e.violatedDirective))
    })
    page.on('console', (message) => {
      if (message.text().startsWith('CSP ')) blocked.push(message.text())
    })
    const response = await page.goto('/')
    const policy = response?.headers()['content-security-policy']
    expect(policy).toContain("frame-ancestors 'none'")
    expect(policy).not.toContain('unsafe-inline')
    if (scheme === 'Hell') await button(page, 'Hellmodus').click()
    await expect(button(page, 'Spiel starten')).toBeVisible()
    await check(page, 'Vorbereitung')
    await button(page, 'Spiel starten').click()
    await check(page, 'Spieltisch')
    await button(page, 'Einstellungen').click()
    await check(page, 'Einstellungen')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await button(page, 'Spielregeln').click()
    await check(page, 'Spielregeln')
    await button(page, 'Partien').click()
    await check(page, 'Archiv')
    await button(page, 'Neues Spiel').click()
    await button(page, 'Spielgruppe übernehmen').press('Enter')
    await check(page, 'Spielgruppen')
    await page.keyboard.press('Escape')
    await expect(button(page, 'Spielgruppe übernehmen')).toBeFocused()
    expect(blocked).toEqual([])
  })
}
