import { expect, test, type Page } from '@playwright/test'
import { key, fresh, start, maxBackupBytes, type Data } from '../src/store'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const saved = (page: Page): Promise<Data> => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), key)
const first = (page: Page) => page.getByLabel('Restpunkte für Spieler 1', { exact: true })
const file = (page: Page) => page.locator('input[type=file]')
const upload = (page: Page, data: Data) =>
  file(page).setInputFiles({
    name: 'partien.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  })
async function startHere(page: Page) {
  await page.goto('/')
  await button(page, 'Spiel starten').click()
  await first(page).fill('35')
}
function backup() {
  const data = fresh()
  const setup = data.setup
  setup.seats = ['Grün', 'Rot'].map((name, i) => ({ id: String(i), name, face: i + 2 }))
  setup.dealer = 1
  setup.rules = { mode: 'classic', target: 3, joker: 20 }
  const game = start(setup)
  game.rounds.push([
    { done: true, points: 0 },
    { done: false, points: 15 },
  ])
  game.draft[1].score = '5'
  data.games = [game]
  data.current = game.id
  data.light = true
  return data
}

test('Import ergänzt nur neue Partien und findet eine frühere Spielgruppe ohne deren Punkte', async ({
  page,
}) => {
  await startHere(page)
  const before = await saved(page)
  const source = backup()
  const duplicate = structuredClone(before.games[0])
  duplicate.draft[0].score = '95'
  source.games.push(duplicate)
  await button(page, 'Einstellungen').click()
  await upload(page, source)
  await expect(page.getByRole('dialog')).toContainText('1 neue Partie · 1 bereits vorhanden')
  await button(page, 'Partie hinzufügen').click()
  await expect(first(page)).toHaveValue('35')
  await expect(button(page, 'Hellmodus')).toBeVisible()
  expect(await saved(page)).toEqual({ ...before, games: [before.games[0], source.games[0]] })
  await page.reload()
  await button(page, 'Partien').click()
  const search = page.getByRole('searchbox', { name: 'Nach Spielern suchen' })
  await search.fill('GRUN, rot')
  await expect(page.locator('.resume')).toHaveCount(1)
  await expect(page.locator('.resume')).toContainText('Grün, Rot')
  await search.fill('Blau')
  await expect(page.getByText('Keine passenden Partien')).toBeVisible()
  await button(page, 'Suche löschen').click()
  await expect(search).toBeFocused()
  await expect(page.locator('.resume')).toHaveCount(2)
  await button(page, 'Neues Spiel').click()
  await button(page, 'Spielgruppe übernehmen').click()
  await page.getByRole('dialog').getByRole('searchbox').fill('rot')
  await page.getByRole('button', { name: /Grün, Rot/ }).click()
  await expect(page.getByLabel('Name Spieler 2')).toHaveValue('Rot')
  await expect(page.getByLabel('Zielphase')).toHaveValue('3')
  await button(page, 'Spiel starten').click()
  const after = await saved(page)
  expect(after.games).toHaveLength(3)
  expect(after.games[0]).toMatchObject({
    players: ['Grün', 'Rot'],
    faces: [2, 3],
    firstDealer: 1,
    rules: source.setup.rules,
    rounds: [],
    draft: [
      { score: '', done: false },
      { score: '', done: false },
    ],
  })
  expect(after.games[2]).toEqual(source.games[0])
  await button(page, 'Einstellungen').click()
  await upload(page, source)
  await expect(page.getByRole('dialog')).toContainText('0 neue Partien · 2 bereits vorhanden')
  await expect(button(page, 'Partie hinzufügen')).toHaveCount(0)
})

test('Bei langen Listen findet die Suche auch noch nicht angezeigte Partien und Gruppen', async ({
  page,
}) => {
  const data = backup()
  data.games = Array.from({ length: 24 }, (_, i) => ({
    ...data.games[0],
    id: 'partie-' + i,
    updated: data.games[0].updated + i,
    players: [i === 0 ? 'Rot Zirkon' : 'Rot ' + i, 'Blau'],
  }))
  data.current = null
  await page.addInitScript(({ k, raw }) => localStorage.setItem(k, raw), {
    k: key,
    raw: JSON.stringify(data),
  })
  await page.goto('/')
  await button(page, 'Spielgruppe übernehmen').click()
  await expect(page.locator('.group-pick')).toHaveCount(20)
  await page.getByRole('searchbox').fill('Rot Zirkon')
  await expect(page.locator('.group-pick')).toHaveCount(1)
  await button(page, 'Schließen').click()
  await button(page, 'Partien').click()
  await expect(page.locator('.resume')).toHaveCount(20)
  await page.getByRole('button', { name: /Weitere Partien anzeigen/ }).click()
  await expect(page.locator('.resume')).toHaveCount(24)
  await expect(page.locator('.resume').nth(20)).toBeFocused()
  await page.getByRole('searchbox').fill('Rot Zirkon')
  await expect(page.locator('.resume')).toHaveCount(1)
  await expect(page.locator('.resume')).toContainText('Rot Zirkon, Blau')
})

test('Gescheitertes Ersetzen und Hinzufügen bewahrt den bisherigen Stand', async ({ page }) => {
  await startHere(page)
  const before = await saved(page)
  await button(page, 'Einstellungen').click()
  await upload(page, backup())
  await page.evaluate((k) => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, value) {
      if (name === k) throw new DOMException('Test', 'QuotaExceededError')
      write.call(this, name, value)
    }
  }, key)
  for (const name of ['Partie hinzufügen', 'Ersetzen']) {
    await button(page, name).click()
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Speichern fehlgeschlagen')
    expect(await saved(page)).toEqual(before)
  }
  await button(page, 'Abbrechen').click()
  await button(page, 'Schließen').click()
  await expect(first(page)).toHaveValue('35')
  await page.reload()
  await expect(first(page)).toHaveValue('35')
})

test('Größenprüfung erfolgt vor dem Lesen, eine zweite Auswahl hat Vorrang', async ({ page }) => {
  await startHere(page)
  await button(page, 'Einstellungen').click()
  const second = backup()
  await page.evaluate(
    ({ limit, raw }) => {
      const input = document.querySelector<HTMLInputElement>('input[type=file]')!
      const large = new File(['{}'], 'gross.json')
      Object.defineProperty(large, 'size', { value: limit + 1 })
      large.text = () => {
        throw Error('Unerwartetes Lesen')
      }
      Object.defineProperty(input, 'files', { value: [large], configurable: true })
      input.dispatchEvent(new Event('change', { bubbles: true }))
      const slow = new File([raw], 'langsam.json')
      slow.text = () =>
        new Promise((resolve) => {
          window.addEventListener('done', () => resolve(raw), { once: true })
        })
      Object.defineProperty(input, 'files', { value: [slow], configurable: true })
    },
    { limit: maxBackupBytes, raw: JSON.stringify(fresh()) },
  )
  await expect(page.getByRole('alert')).toContainText('16 MiB')
  await file(page).dispatchEvent('change')
  await page.evaluate((raw) => {
    const input = document.querySelector<HTMLInputElement>('input[type=file]')!
    Object.defineProperty(input, 'files', { value: [new File([raw], 'schnell.json')] })
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }, JSON.stringify(second))
  await expect(button(page, 'Partie hinzufügen')).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('done')))
  await button(page, 'Ersetzen').click()
  expect(await saved(page)).toEqual(second)
})

test('Nach Speicherfehler gelingt erneutes Speichern, fremde Änderungen überschreiben keinen Entwurf', async ({
  page,
  context,
}) => {
  await startHere(page)
  const blockWrite = () =>
    page.evaluate((k) => {
      const write = Storage.prototype.setItem
      Storage.prototype.setItem = function (name, value) {
        if (name === k) {
          Storage.prototype.setItem = write
          throw new DOMException('Test', 'QuotaExceededError')
        }
        write.call(this, name, value)
      }
    }, key)
  await blockWrite()
  await first(page).fill('55')
  await button(page, 'Erneut versuchen').click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect((await saved(page)).games[0].draft[0].score).toBe('55')
  const other = await context.newPage()
  await other.goto('/')
  await expect(first(other)).toHaveValue('55')
  await blockWrite()
  await first(page).fill('65')
  await first(other).fill('75')
  await expect(page.getByRole('alert')).toContainText('anderer Tab')
  await expect(first(page)).toHaveValue('65')
  await first(page).fill('85')
  expect((await saved(page)).games[0].draft[0].score).toBe('75')
  await expect(button(page, 'Jetzt sichern')).toBeVisible()
})

test('Beschädigte Browserdaten nach dem Start werden nur durch bestätigte Wiederherstellung ersetzt', async ({
  page,
  context,
}) => {
  await startHere(page)
  const other = await context.newPage()
  await other.goto('/')
  await other.evaluate((k) => localStorage.setItem(k, 'defekt'), key)
  await expect(page.getByRole('alert')).toContainText('nicht lesen')
  await first(page).fill('65')
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBe('defekt')
  const source = backup()
  await button(page, 'Einstellungen').click()
  await upload(page, source)
  await expect(button(page, 'Partie hinzufügen')).toHaveCount(0)
  await button(page, 'Ersetzen').click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByRole('main')).toHaveCount(1)
  expect(await saved(page)).toEqual(source)
})
