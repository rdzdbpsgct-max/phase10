import { isGame, isRules, type Game, type Rules } from './game'

export type Seat = { name: string; face: number; id: string }
export type Setup = { seats: Seat[]; dealer: number; rules: Rules }
export type Draft = { done: boolean; score: string }[]
export type Match = Game & { faces: number[]; draft: Draft }
export type Data = { version: 1; games: Match[]; current: string | null; setup: Setup; light: boolean }
export const key = 'spielblock-v1'
export const maxBackupBytes = 16 * 1024 * 1024
export const id = () => crypto.randomUUID?.() ?? Date.now() + '-' + Math.random().toString(36).slice(2)
export const emptyDraft = (players: string[]): Draft => players.map(() => ({ done: false, score: '' }))

export function fresh(): Data {
  const seats = Array.from({ length: 4 }, (_, face) => ({ name: '', face, id: id() }))
  return {
    version: 1,
    games: [],
    current: null,
    light: false,
    setup: { seats, dealer: 0, rules: { mode: 'classic', target: 10, joker: 25 } },
  }
}

export function namesOf(seats: Seat[]) {
  return seats.map(({ name }, i) => name.trim() || 'Spieler ' + (i + 1))
}

export function modeOf({ mode, target }: Rules) {
  return mode === 'fixed' ? '10 Runden' : target === 10 ? 'Klassisch' : 'Kurzspiel'
}

export function start({ seats, dealer, rules }: Setup): Match {
  const players = namesOf(seats)
  const now = Date.now()
  return {
    id: id(),
    created: now,
    updated: now,
    players,
    faces: seats.map((s) => s.face),
    rules,
    rounds: [],
    draft: emptyDraft(players),
    firstDealer: dealer,
  }
}

export function asSetup(game: Match): Setup {
  return {
    seats: game.players.map((name, i) => ({ name, face: game.faces[i], id: id() })),
    dealer: game.firstDealer,
    rules: game.rules,
  }
}

function validFace(face: unknown) {
  return typeof face === 'number' && Number.isInteger(face) && face >= 0 && face < 8
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function validSetup(value: unknown): value is Setup {
  if (!record(value)) return false
  const { seats, dealer, rules } = value
  if (
    !Array.isArray(seats) ||
    seats.length < 2 ||
    typeof dealer !== 'number' ||
    !Number.isInteger(dealer) ||
    dealer < 0 ||
    dealer >= seats.length ||
    !isRules(rules)
  )
    return false

  // Während der Eingabe dürfen Namen noch leer oder doppelt sein, Sitz-IDs nicht.
  const ids = new Set<string>()
  for (const seat of seats) {
    if (
      !record(seat) ||
      typeof seat.id !== 'string' ||
      !seat.id ||
      seat.id !== seat.id.trim() ||
      ids.has(seat.id) ||
      typeof seat.name !== 'string' ||
      seat.name.length > 32 ||
      !validFace(seat.face)
    )
      return false
    ids.add(seat.id)
  }
  return true
}

function validMatch(value: unknown): value is Match {
  if (!isGame(value) || !('faces' in value) || !('draft' in value)) return false
  const { faces, draft, players } = value
  return (
    Array.isArray(faces) &&
    faces.length === players.length &&
    faces.every(validFace) &&
    Array.isArray(draft) &&
    draft.length === players.length &&
    draft.every(
      (d) =>
        record(d) && typeof d.done === 'boolean' && typeof d.score === 'string' && /^\d{0,3}$/.test(d.score),
    )
  )
}

function storedRules({ mode, target, joker }: Rules): Rules {
  return { mode, target, joker }
}

// Auf jeder Ebene nur die Felder des v1-Formats übernehmen, auch beim erneuten Export.
function storedData({ games, current, setup, light }: Data): Data {
  return {
    version: 1,
    games: games.map((game) => ({
      id: game.id,
      created: game.created,
      updated: game.updated,
      players: game.players,
      faces: game.faces,
      firstDealer: game.firstDealer,
      rules: storedRules(game.rules),
      rounds: game.rounds.map((round) => round.map(({ done, points }) => ({ done, points }))),
      draft: game.draft.map(({ done, score }) => ({ done, score })),
    })),
    current,
    setup: {
      seats: setup.seats.map(({ id, name, face }) => ({ id, name, face })),
      dealer: setup.dealer,
      rules: storedRules(setup.rules),
    },
    light,
  }
}

export function decode(raw: string): Data {
  const data: unknown = JSON.parse(raw)
  if (!record(data)) throw new Error('Ungültiger Spielstand')
  const { version, setup, games, current, light } = data
  if (
    version !== 1 ||
    typeof light !== 'boolean' ||
    !validSetup(setup) ||
    !Array.isArray(games) ||
    !games.every(validMatch) ||
    new Set(games.map((game) => game.id)).size !== games.length ||
    (current !== null && (typeof current !== 'string' || !games.some((game) => game.id === current)))
  )
    throw new Error('Ungültiger Spielstand')
  return storedData({ version, setup, games, current, light })
}

export function load():
  | { data: Data; problem: false; raw: string | null }
  | { data: Data; problem: true; raw: undefined } {
  try {
    const raw = localStorage.getItem(key)
    return { data: raw === null ? fresh() : decode(raw), problem: false, raw }
  } catch {
    return { data: fresh(), problem: true, raw: undefined }
  }
}

export function backupBlob(data: Data) {
  const stored = storedData(data)
  const json = (indent?: number) =>
    new Blob([JSON.stringify(stored, null, indent)], { type: 'application/json' })
  const readable = json(2)
  // Die Einrückung allein soll große lokale Archive nicht über die Importgrenze bringen.
  return readable.size > maxBackupBytes ? json() : readable
}

export function download(data: Data) {
  const url = URL.createObjectURL(backupBlob(data))
  const link = document.createElement('a')
  link.download = 'phase10-super-punkte-rechner-' + new Date().toISOString().slice(0, 10) + '.json'
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
