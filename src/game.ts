export type Rules = { mode: 'classic' | 'fixed'; target: number; joker: 20 | 25 }
export type Entry = { done: boolean; points: number }
export type Round = Entry[]
export type Game = {
  id: string
  created: number
  updated: number
  players: string[]
  rules: Rules
  rounds: Round[]
  firstDealer: number
}

export type Standing = {
  index: number
  phase: number
  completed: number
  points: number
  wins: number
  rank: number
}
export type Board = {
  standings: Standing[]
  dealer: number
  active: number[]
  winner: number | null
  tiebreak: boolean
}

export function countPoints(counts: number[], joker: 20 | 25): number {
  const values = [5, 10, 15, joker]
  return values.reduce((total, value, index) => total + value * (counts[index] ?? 0), 0)
}

export type RoundIssue = { message: string; seats: number[] }

export function roundIssues(board: Board, round: Round): RoundIssue[] {
  if (board.winner !== null) return [{ message: 'Die Partie ist bereits beendet.', seats: [] }]
  if (!Array.isArray(round) || round.length !== board.standings.length) {
    return [{ message: 'Für jeden Spieler wird ein Eintrag benötigt.', seats: [] }]
  }

  const active = new Set(board.active)
  const missing: number[] = []
  const invalid: number[] = []
  const zeros: number[] = []
  for (const [index, entry] of round.entries()) {
    if (!entry || typeof entry.done !== 'boolean') {
      return [{ message: 'Ungültiger Phasenstatus.', seats: [index] }]
    }
    const { points, done } = entry
    if (!active.has(index)) {
      if (done || points !== 0) {
        return [{ message: 'Nur die Spieler im Stechen dürfen gewertet werden.', seats: [index] }]
      }
      continue
    }
    if (Number.isNaN(points)) missing.push(index)
    else if (!Number.isInteger(points) || points < 0 || points > 250 || points % 5 !== 0) {
      invalid.push(index)
    } else if (points === 0) {
      if (!done) return [{ message: 'Wer 0 Punkte hat, muss die Phase geschafft haben.', seats: [index] }]
      zeros.push(index)
    }
  }
  const issues: RoundIssue[] = []
  if (missing.length) issues.push({ message: 'Hier fehlen noch die Restpunkte.', seats: missing })
  if (invalid.length) issues.push({ message: 'Gib 0 bis 250 Punkte in 5er-Schritten ein.', seats: invalid })
  if (zeros.length > 1) {
    issues.push({
      message: 'Mehrere Spieler haben 0 Punkte. Nur der Rundensieger darf 0 haben.',
      seats: zeros,
    })
  } else if (!zeros.length && !issues.length) {
    issues.push({
      message: 'Wer hat die Runde gewonnen? Trage bei genau einer Person 0 Punkte ein.',
      seats: [],
    })
  }
  return issues
}

export function roundError(board: Board, round: Round): string | null {
  return roundIssues(board, round)[0]?.message ?? null
}

// Ein Stechen kann die zuvor ausgeschiedenen Spieler nicht mehr nach vorne bringen.
function assignRanks(board: Board, classic: boolean) {
  const active = new Set(board.active)
  const compare = (a: Standing, b: Standing) =>
    Number(active.has(b.index)) - Number(active.has(a.index)) ||
    (classic ? b.completed - a.completed : 0) ||
    a.points - b.points

  let previous: Standing | undefined
  const sorted = [...board.standings].sort(compare)
  for (const [index, row] of sorted.entries()) {
    row.rank = previous && compare(row, previous) === 0 ? previous.rank : index + 1
    previous = row
  }
}

// Der Rundenverlauf ist die einzige Quelle für Punkte, Phasen und Platzierungen.
// So werden nach einer Korrektur auch die folgenden Runden neu ausgewertet.
export function evaluate(game: Game): Board {
  const { players, rules, rounds, firstDealer } = game
  const classic = rules.mode === 'classic'
  const board: Board = {
    standings: players.map((_, index) => ({
      index,
      phase: 1,
      completed: 0,
      points: 0,
      wins: 0,
      rank: 1,
    })),
    dealer: firstDealer,
    active: players.map((_, index) => index),
    winner: null,
    tiebreak: false,
  }

  for (const [index, round] of rounds.entries()) {
    const error = roundError(board, round)
    if (error) throw new Error(`Runde ${index + 1} – ${error}`)

    for (const seat of board.active) {
      const row = board.standings[seat]!
      const entry = round[seat]!
      row.points += entry.points
      if (entry.points === 0) row.wins++
      if (board.tiebreak) {
        if (entry.points === 0) board.winner = seat
        continue
      }
      if (entry.done) row.completed++
      row.phase = Math.min(rules.target, classic ? row.completed + 1 : index + 2)
    }

    if (board.tiebreak) {
      board.tiebreak = false
      continue
    }

    const finalists = classic
      ? board.standings.filter((row) => row.completed === rules.target)
      : index === 9
        ? board.standings
        : []

    if (finalists.length) {
      const best = finalists.reduce((min, row) => Math.min(min, row.points), Infinity)
      const tied = finalists.filter((row) => row.points === best).map((row) => row.index)
      if (tied.length === 1) {
        board.winner = tied[0]!
        continue
      }
      board.active = tied
      board.tiebreak = true
    }
    board.dealer = board.active.find((seat) => seat > board.dealer) ?? board.active[0]!
  }

  assignRanks(board, classic)
  return board
}

function isTimestamp(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    Number.isFinite(new Date(value).getTime())
  )
}

export function isRules(value: unknown): value is Rules {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const { mode, target, joker } = value as Partial<Rules>
  return (
    (mode === 'classic' || mode === 'fixed') &&
    typeof target === 'number' &&
    Number.isInteger(target) &&
    target >= 1 &&
    target <= 10 &&
    (mode !== 'fixed' || target === 10) &&
    (joker === 20 || joker === 25)
  )
}

export function isGame(value: unknown): value is Game {
  if (!value || typeof value !== 'object') return false
  const { id, created, updated, players, rules, rounds, firstDealer } = value as Partial<Game>
  if (
    typeof id !== 'string' ||
    !id ||
    id !== id.trim() ||
    !isTimestamp(created) ||
    !isTimestamp(updated) ||
    created > updated ||
    !Array.isArray(players) ||
    players.length < 2 ||
    typeof firstDealer !== 'number' ||
    !Number.isInteger(firstDealer) ||
    firstDealer < 0 ||
    firstDealer >= players.length ||
    !isRules(rules) ||
    !Array.isArray(rounds)
  )
    return false

  const names = new Set<string>()
  for (const name of players) {
    if (typeof name !== 'string' || !name || name !== name.trim() || name.length > 32) return false
    const key = name.normalize().toLowerCase()
    if (names.has(key)) return false
    names.add(key)
  }

  try {
    evaluate(value as Game)
    return true
  } catch {
    return false
  }
}
