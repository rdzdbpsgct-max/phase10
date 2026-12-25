import { describe, expect, it } from 'vitest'
import { countPoints, evaluate, isGame, roundError, roundIssues } from './game'
import type { Game, Round, Rules } from './game'

function game(rounds: Round[] = [], rules: Partial<Rules> = {}): Game {
  return {
    id: 'test',
    created: 1,
    updated: 2,
    firstDealer: 2,
    players: ['Rot', 'Blau', 'Gelb'],
    rules: { mode: 'classic', target: 10, joker: 25, ...rules },
    rounds,
  }
}

const out = { done: true, points: 0 }
const laid = { done: true, points: 10 }
const missed = { done: false, points: 5 }
const inactive = { done: false, points: 0 }
const first = [missed, laid, out]

describe('Klassische Partie', () => {
  it('startet in Sitzreihenfolge mit geteilten Plätzen und rotiert den Geber', () => {
    const initial = evaluate(game())
    expect(initial.dealer).toBe(2)
    expect(initial.standings.map((row) => row.rank)).toEqual([1, 1, 1])
    expect(evaluate(game([first])).dealer).toBe(0)
    expect(evaluate(game([first, first])).dealer).toBe(1)
  })

  it('lässt alle mit ausgelegter Phase aufsteigen und wertet Phasen vor Punkten', () => {
    const board = evaluate(game([first]))
    expect(board.standings).toEqual([
      { index: 0, phase: 1, completed: 0, points: 5, wins: 0, rank: 3 },
      { index: 1, phase: 2, completed: 1, points: 10, wins: 0, rank: 2 },
      { index: 2, phase: 2, completed: 1, points: 0, wins: 1, rank: 1 },
    ])
    expect(board.winner).toBeNull()
  })

  it('wertet die letzte Phase erst nach ihrem Abschluss und berechnet Korrekturen neu', () => {
    const rounds = Array<Round>(9).fill(first)
    const snapshot = JSON.stringify(rounds)
    const board = evaluate(game(rounds))
    expect(board.winner).toBeNull()
    expect(board.standings[2]?.phase).toBe(10)
    expect(JSON.stringify(rounds)).toBe(snapshot)
    const result = evaluate(game([...rounds, [out, laid, missed]]))
    expect(result.winner).toBe(1)
    expect(result.standings[1]).toMatchObject({ points: 100, rank: 1, completed: 10 })
    expect(evaluate(game([...rounds, [out, laid, laid]])).winner).toBe(2)
  })

  it('berücksichtigt beim Kurzspiel auch die Punkte aus der letzten Runde', () => {
    const result = evaluate(game([first, [missed, out, { done: true, points: 15 }]], { target: 2 }))
    expect(result.winner).toBe(1)
    expect(result.standings[2]?.phase).toBe(2)
    expect(result.dealer).toBe(0)
  })

  it('beschränkt ein Stechen auf die punktbesten Finalisten', () => {
    const rounds = [
      [laid, out, laid],
      [out, laid, { done: true, points: 5 }],
    ]
    const board = evaluate(game(rounds, { target: 2 }))
    expect(board).toMatchObject({ active: [0, 1], tiebreak: true, winner: null, dealer: 1 })
    expect(roundError(board, [out, laid, missed])).toBeTruthy()
    const result = evaluate(game([...rounds, [laid, out, inactive]], { target: 2 }))
    expect(result.winner).toBe(1)
    expect(result.tiebreak).toBe(false)
    expect(result.standings.map((row) => row.rank)).toEqual([2, 1, 3])
    expect(result.standings.map((row) => row.completed)).toEqual([2, 2, 2])
    expect(result.standings.map((row) => row.wins)).toEqual([1, 2, 0])
  })

  it('überspringt beim Geben ausgeschiedene Spieler', () => {
    const board = evaluate(
      game(
        [
          [out, missed, laid],
          [laid, missed, out],
        ],
        { target: 2 },
      ),
    )
    expect(board.active).toEqual([0, 2])
    expect(board.dealer).toBe(2)
  })
})

describe('Zehn feste Runden', () => {
  it('wechselt die Phase für alle und entscheidet nur nach Gesamtpunkten', () => {
    const rounds = Array<Round>(9).fill(first)
    const board = evaluate(game(rounds, { mode: 'fixed' }))
    expect(board.standings[0]).toMatchObject({ phase: 10, completed: 0, rank: 2 })
    expect(board.winner).toBeNull()
    const final = [missed, out, { done: true, points: 55 }]
    expect(evaluate(game([...rounds, final], { mode: 'fixed' })).winner).toBe(0)
  })

  it('spielt bei Punktegleichstand die Zielphase zur Entscheidung', () => {
    const rounds = Array<Round>(10).fill(first)
    rounds[9] = [missed, out, { done: true, points: 50 }]
    const board = evaluate(game(rounds, { mode: 'fixed' }))
    expect(board).toMatchObject({ active: [0, 2], winner: null, tiebreak: true })
    const result = evaluate(game([...rounds, [out, inactive, missed]], { mode: 'fixed' }))
    expect(result.winner).toBe(0)
    expect(result.standings[0]?.completed).toBe(0)
  })
})

describe('Punkte und Validierung', () => {
  it('ordnet fehlende, ungültige und mehrfache Nullwerte den richtigen Sitzen zu', () => {
    const board = evaluate(game())
    const missing = { done: false, points: NaN }
    const bad = { done: false, points: 7 }
    expect(roundIssues(board, [missing, out, missing]).map((i) => i.seats)).toEqual([[0, 2]])
    expect(roundIssues(board, [out, bad, out]).map((i) => i.seats)).toEqual([[1], [0, 2]])
    expect(roundIssues(board, [laid, missed, laid])).toMatchObject([
      { seats: [], message: expect.stringContaining('0') },
    ])
    expect(roundIssues(board, [laid, out, laid])).toEqual([])
  })

  it('zählt beim Stechen nur die Null eines noch aktiven Spielers', () => {
    const board = evaluate(
      game(
        [
          [out, missed, laid],
          [laid, missed, out],
        ],
        { target: 2 },
      ),
    )
    expect(board.active).toEqual([0, 2])
    expect(roundIssues(board, [out, inactive, missed])).toEqual([])
    expect(roundIssues(board, [missed, inactive, laid])).toHaveLength(1)
    expect(roundIssues(board, [out, inactive, out])[0]?.seats).toEqual([0, 2])
  })

  it('rechnet Zahlenkarten, Aussetzen und Joker je nach Ausgabe', () => {
    expect(countPoints([3, 1, 2, 2], 25)).toBe(105)
    expect(countPoints([3, 1, 2, 2], 20)).toBe(95)
    expect(countPoints([0, 0, 0, 0], 25)).toBe(0)
  })

  it('verlangt eine einzige leere Hand und gültige Punkteschritte', () => {
    const board = evaluate(game())
    expect(roundError(board, [out, laid, { done: false, points: 250 }])).toBeNull()
    for (const invalid of [[out], [laid, missed, laid], [out, laid, out], [laid, missed, inactive]]) {
      expect(roundError(board, invalid)).toBeTruthy()
    }
    for (const points of [-5, 1.5, 3, 255, NaN, Infinity]) {
      expect(roundError(board, [out, laid, { done: false, points }])).toBeTruthy()
    }
    expect(() => evaluate(game([first, [out, out, missed]]))).toThrow('Runde 2')
    expect(() => evaluate(game([first, first], { target: 1 }))).toThrow('bereits beendet')
  })

  it('prüft auch importierte Metadaten, Namen und den vollständigen Spielverlauf', () => {
    expect(isGame(game([first]))).toBe(true)
    const invalid = [
      { id: '' },
      { created: 3 },
      { updated: '2' },
      { updated: 1e17 },
      { firstDealer: 3 },
      { firstDealer: -1 },
      { firstDealer: 1.1 },
      { players: ['Rot'] },
      { players: ['Rot', 'rot', 'Blau'] },
      { players: ['Rot', ' Blau', 'Gelb'] },
      { players: ['Rot', '', 'Gelb'] },
      { players: ['Rot', 'x'.repeat(33), 'Gelb'] },
      { rules: null },
      game([], { target: 11 }),
      game([], { target: 0 }),
      game([], { mode: 'fixed', target: 9 }),
      game([first, first], { target: 1 }),
      { rounds: {} },
      { rounds: [null] },
      { rounds: [[out, missed, null]] },
      { rounds: [[out, laid, { done: 'false', points: 15 }]] },
    ]
    for (const data of invalid) expect(isGame({ ...game(), ...data })).toBe(false)
    expect(isGame(null)).toBe(false)
  })

  it('erlaubt große Gruppen ohne feste Obergrenze', () => {
    const players = Array.from({ length: 42 }, (_, index) => `Platz ${index + 1}`)
    const round = players.map((_, index) => (index === 0 ? out : missed))
    expect(isGame({ ...game([round]), players })).toBe(true)
  })
})
