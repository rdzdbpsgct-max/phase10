import { describe, expect, it } from 'vitest'
import { entryError, type PlayerEntry } from './liveEntry'
import { liveScore } from './liveScore'
import type { Round } from './game'

const out = { done: true, points: 0 }
const laid = { done: true, points: 10 }
const missed = { done: false, points: 5 }
const first = [missed, laid, out]
const zero: PlayerEntry = { score: 0, done: true }

function board(rounds: Round[] = [first]) {
  return liveScore({
    id: 'test',
    created: 1,
    updated: 2,
    firstDealer: 0,
    players: ['Rot', 'Blau', 'Gelb'],
    faces: [1, 2, 3],
    rules: { mode: 'classic', target: 2, joker: 25 },
    rounds,
    draft: [
      { score: '', done: false },
      { score: '15', done: true },
      { score: '0', done: true },
    ],
  })
}

describe('Eingaben der Mitspieler', () => {
  it('erlaubt Restpunkte, frühes Abhaken und bewusstes Leeren', () => {
    const current = board()
    for (const score of [null, 5, 15, 250]) {
      for (const done of [true, false]) expect(entryError(current, 1, { score, done })).toBeNull()
    }
  })

  it('erkennt die eigene Null auch nach dem Sortieren und blockiert die zweite Null', () => {
    const current = board()
    expect(current.rows.map((row) => row.index)).toEqual([2, 1, 0])
    expect(entryError(current, 2, zero)).toBeNull()
    expect(entryError(current, 0, zero)).toContain('bereits 0 Punkte')
    expect(entryError(current, 2, { score: 0, done: false })).toContain('ausgelegt')
    expect(entryError(current, 2, { score: null, done: false })).toBeNull()
    expect(current).toEqual(board())
  })

  it('prüft den zugewiesenen Sitz und sperrt die beendete Partie auch bei Sieger auf Sitz 0', () => {
    for (const seat of [-1, 3, 0.5, NaN]) expect(entryError(board(), seat, zero)).toContain('Platz')
    const last = [out, missed, missed]
    const end = board([last, last])
    expect(end.winner).toBe(0)
    expect(entryError(end, 0, zero)).toContain('beendet')
    expect(entryError(end, 1, { score: null, done: false })).toContain('beendet')
  })

  it('wertet im Stechen nur aktive Sitze und ignoriert Nullen ausgeschiedener Spieler', () => {
    const tie = board([first, [missed, out, laid]])
    expect(tie.tiebreak).toBe(true)
    expect(entryError(tie, 0, { score: null, done: false })).toContain('Stechen')
    expect(entryError(tie, 1, zero)).toContain('bereits 0 Punkte')
    tie.rows.find((row) => row.index === 2)!.score = null
    tie.rows.find((row) => row.index === 0)!.score = 0
    expect(entryError(tie, 1, zero)).toBeNull()
  })

  it('weist fremde Felder und falsche Typen zurück', () => {
    const current = board()
    const invalid = [
      null,
      undefined,
      [],
      0,
      '15',
      false,
      {},
      { done: true },
      { score: null },
      { score: undefined, done: true },
      { score: 5, done: 1 },
      { score: null, done: 'true' },
      { ...zero, seat: 0 },
      { ...zero, index: 0 },
      { ...zero, [Symbol()]: 0 },
      Object.create(zero),
    ]
    for (const entry of invalid) expect(entryError(current, 2, entry)).toBeTruthy()
  })

  it('erlaubt nur ganze Punktwerte von 0 bis 250 in Fünferschritten', () => {
    const current = board()
    for (const score of [-5, 1, 2.5, 255, Infinity, NaN, '5', true, {}, [5]]) {
      expect(entryError(current, 1, { score, done: true })).toContain('5er-Schritten')
    }
  })
})
