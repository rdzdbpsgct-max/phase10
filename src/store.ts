import { isGame, type Game, type Rules } from './game'

export type Seat = { name: string; face: number; id: string }
export type Setup = { seats: Seat[]; dealer: number; rules: Rules }
export type Draft = { done: boolean; score: string }[]
export type Match = Game & { faces: number[]; draft: Draft }
export type Data = { version: 1; games: Match[]; current: string | null; setup: Setup; light: boolean }
export const key = 'spielblock-v1'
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

function validGame(m: Match) {
  return (
    isGame(m) &&
    Array.isArray(m.faces) &&
    m.faces.length === m.players.length &&
    m.faces.every(validFace) &&
    Array.isArray(m.draft) &&
    m.draft.length === m.players.length &&
    m.draft.every(
      (d) => d && typeof d.done === 'boolean' && typeof d.score === 'string' && /^\d{0,3}$/.test(d.score),
    )
  )
}

export function decode(raw: string): Data {
  const data = JSON.parse(raw) as Data
  const { setup, games, current, version, light } = data
  if (
    version !== 1 ||
    typeof light !== 'boolean' ||
    !Array.isArray(games) ||
    !games.every(validGame) ||
    new Set(games.map((g) => g.id)).size !== games.length ||
    (current !== null && !games.some((g) => g.id === current)) ||
    !Array.isArray(setup?.seats) ||
    setup.seats.length < 2 ||
    !setup.seats.every(
      (s) =>
        s &&
        typeof s.name === 'string' &&
        s.name.length <= 32 &&
        typeof s.id === 'string' &&
        validFace(s.face),
    ) ||
    new Set(setup.seats.map((s) => s.id)).size !== setup.seats.length ||
    !isGame({
      id: 'setup',
      created: 0,
      updated: 0,
      rounds: [],
      players: setup.seats.map((_, i) => String(i)),
      rules: setup.rules,
      firstDealer: setup.dealer,
    })
  )
    throw new Error('Ungültiger Spielstand')
  return data
}

export function load() {
  try {
    const raw = localStorage.getItem(key)
    return { data: raw === null ? fresh() : decode(raw), problem: false }
  } catch {
    return { data: fresh(), problem: true }
  }
}

export function download(data: Data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.download = 'phase10-super-punkte-rechner-' + new Date().toISOString().slice(0, 10) + '.json'
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
