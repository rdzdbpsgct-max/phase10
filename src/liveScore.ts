import { evaluate, type Rules } from './game'
import type { Match } from './store'

export type LiveRow = {
  index: number
  name: string
  face: number
  phase: number
  completed: number
  points: number
  rank: number
  dealer: boolean
  active: boolean
  done: boolean
  score: number | null
}

export type LiveScore = {
  round: number
  rules: Rules
  tiebreak: boolean
  winner: number | null
  rows: LiveRow[]
}

// Nur Anzeigedaten übertragen. Auch importierte Regeln können weitere Felder enthalten.
export function liveScore(game: Match, board = evaluate(game)): LiveScore {
  const { standings, active, dealer, winner, tiebreak } = board
  const { mode, target, joker } = game.rules
  const playing = new Set(active)
  const rows = standings.map(({ index, phase, completed, points, rank }) => {
    const draft = winner === null && playing.has(index) ? game.draft[index] : null
    const score = draft?.score ? Number(draft.score) : null
    return {
      index,
      name: game.players[index],
      face: game.faces[index],
      phase,
      completed,
      points,
      rank,
      dealer: index === dealer,
      active: playing.has(index),
      done: score === 0 || draft?.done === true,
      score,
    }
  })
  return {
    round: game.rounds.length + (winner === null ? 1 : 0),
    rules: { mode, target, joker },
    tiebreak,
    winner,
    rows: rows.sort((a, b) => a.rank - b.rank),
  }
}

function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
}

function fields(value: unknown, names: string[]): value is Record<string, unknown> {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === names.length &&
    names.every((key) => Object.hasOwn(value, key))
  )
}

const rowFields = [
  'index',
  'name',
  'face',
  'phase',
  'completed',
  'points',
  'rank',
  'dealer',
  'active',
  'done',
  'score',
] satisfies (keyof LiveRow)[]

export function isLiveScore(value: unknown): value is LiveScore {
  if (!fields(value, ['round', 'rules', 'tiebreak', 'winner', 'rows'])) return false
  const { round, rules, tiebreak, winner, rows } = value
  if (!fields(rules, ['mode', 'target', 'joker']) || !Array.isArray(rows) || rows.length < 2) return false
  const { mode, target, joker } = rules
  const fixed = mode === 'fixed'
  const finished = winner !== null
  if (
    (!fixed && mode !== 'classic') ||
    !integer(target, 1, 10) ||
    (fixed && target !== 10) ||
    (joker !== 20 && joker !== 25) ||
    typeof tiebreak !== 'boolean' ||
    (finished && (tiebreak || !integer(winner, 0, rows.length - 1))) ||
    !integer(round, 1, fixed ? 11 : (target - 1) * rows.length + 2) ||
    (fixed && (finished ? round < 10 : tiebreak !== (round === 11)))
  )
    return false

  const settled = finished ? round : round - 1
  const seats = new Set<number>()
  const names = new Set<string>()
  let activeCount = 0
  let dealers = 0
  let lastRank = 0
  for (const [position, row] of rows.entries()) {
    if (!fields(row, rowFields)) return false
    const { index, name, face, phase, completed, points, rank, dealer, active, done, score } = row
    if (
      !integer(index, 0, rows.length - 1) ||
      seats.has(index) ||
      typeof name !== 'string' ||
      !name ||
      name !== name.trim() ||
      name.length > 32 ||
      !integer(face, 0, 7) ||
      typeof dealer !== 'boolean' ||
      typeof active !== 'boolean' ||
      typeof done !== 'boolean'
    )
      return false

    if (
      !integer(completed, 0, Math.min(target, settled)) ||
      phase !== Math.min(target, fixed ? round : completed + 1) ||
      !integer(points, 0, 250 * settled) ||
      points % 5 !== 0 ||
      !integer(rank, 1, rows.length) ||
      (rank !== lastRank && rank !== position + 1)
    )
      return false

    // Eine noch unbestätigte Eingabe kann z. B. die erste Ziffer von „25“ sein.
    if (score !== null && !integer(score, 0, 999)) return false
    if (score === 0 && !done) return false
    if ((finished || !active) && (done || score !== null)) return false

    // Aktive Sitze stehen vor Ausgeschiedenen. Nur im Stechen wird der Kreis kleiner.
    if (!active && (dealer || (!tiebreak && !finished))) return false
    if (active && position !== activeCount) return false
    if (finished && (index === winner) !== (rank === 1)) return false
    if (tiebreak && (active !== (rank === 1) || (active && points !== rows[0].points))) return false
    if (!fixed && rank === 1 && (finished || tiebreak) !== (completed === target)) return false

    const key = name.normalize().toLowerCase()
    if (names.has(key)) return false
    names.add(key)
    seats.add(index)
    lastRank = rank
    if (dealer) dealers++
    if (active) activeCount++
  }
  return dealers === 1 && activeCount >= 2
}
