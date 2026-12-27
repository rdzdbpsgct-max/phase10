import { describe, expect, it } from 'vitest'
import type { Round } from './game'
import type { Match } from './store'
import { isLiveScore, liveScore } from './liveScore'

const out = { done: true, points: 0 }
const laid = { done: true, points: 10 }
const missed = { done: false, points: 5 }
const inactive = { done: false, points: 0 }
const first = [missed, laid, out]

function match(rounds: Round[] = []): Match {
  return {
    id: 'nur-lokal',
    created: 10000,
    updated: 20000,
    firstDealer: 2,
    players: ['Rot', 'Blau', 'Gelb'],
    faces: [7, 0, 3],
    rules: { mode: 'classic', target: 2, joker: 20 },
    rounds,
    draft: [
      { done: true, score: '' },
      { done: false, score: '0' },
      { done: false, score: '15' },
    ],
  }
}

describe('Öffentlicher Spielstand', () => {
  it('wählt ausschließlich die Anzeigefelder der aktuellen Partie aus', () => {
    const game = match([first])
    const score = liveScore({
      ...game,
      archive: ['privat'],
      rules: { ...game.rules, extra: 'privat' },
      draft: game.draft.map((d) => ({ ...d, extra: 'privat' })),
    } as Match)
    expect(Object.keys(score).sort()).toEqual(['round', 'rows', 'rules', 'tiebreak', 'winner'])
    expect(score.rules).toEqual({ mode: 'classic', target: 2, joker: 20 })
    expect(score.rules).not.toBe(game.rules)
    expect(score.rows[0]).toEqual({
      index: 2,
      name: 'Gelb',
      face: 3,
      rank: 1,
      phase: 2,
      completed: 1,
      points: 0,
      dealer: false,
      active: true,
      done: false,
      score: 15,
    })
    expect(JSON.stringify(score)).not.toMatch(/privat|nur-lokal|created|updated|rounds|wins/)
    expect(isLiveScore(JSON.parse(JSON.stringify(score)))).toBe(true)
  })

  it('behält beim Rang- und Geberwechsel die Zuordnung zum Sitz', () => {
    const initial = liveScore(match())
    expect(initial.round).toBe(1)
    expect(initial.rows.map((r) => r.index)).toEqual([0, 1, 2])
    expect(initial.rows[2].dealer).toBe(true)
    const next = liveScore(match([first]))
    expect(next.round).toBe(2)
    expect(next.rows.map((r) => r.index)).toEqual([2, 1, 0])
    expect(next.rows[1]).toMatchObject({ name: 'Blau', score: 0, done: true, points: 10 })
    expect(next.rows[2]).toMatchObject({ name: 'Rot', score: null, done: true, dealer: true })
    expect(isLiveScore(initial)).toBe(true)
    expect(isLiveScore(next)).toBe(true)
  })

  it('zeigt auch eine noch unvollständige Eingabe ohne Änderung der Gesamtpunkte', () => {
    const game = match()
    game.draft[1].score = '2'
    const score = liveScore(game)
    expect(score.rows[1]).toMatchObject({ score: 2, done: false, points: 0 })
    expect(isLiveScore(score)).toBe(true)
  })

  it('meldet beim Spielende den siegreichen Sitz und die letzte Runde ohne Entwurf', () => {
    const end = liveScore(match([first, first]))
    expect(end).toMatchObject({ round: 2, winner: 2, tiebreak: false })
    expect(end.rows[0].index).toBe(2)
    expect(end.rows.every((row) => row.score === null && !row.done)).toBe(true)
    expect(isLiveScore(end)).toBe(true)
  })

  it('zeigt im Stechen alle Sitze, jedoch nur Entwürfe der aktiven Spieler', () => {
    const rounds = [first, [missed, out, laid]]
    const tie = liveScore(match(rounds))
    expect(tie).toMatchObject({ round: 3, tiebreak: true, winner: null })
    expect(tie.rows[0]).toMatchObject({ index: 1, active: true, score: 0, done: true })
    expect(tie.rows[1]).toMatchObject({ index: 2, active: true, score: 15 })
    expect(tie.rows[2]).toMatchObject({ index: 0, active: false, score: null, done: false })
    expect(isLiveScore(tie)).toBe(true)
    const end = liveScore(match([...rounds, [inactive, missed, out]]))
    expect(end).toMatchObject({ round: 3, winner: 2, tiebreak: false })
    expect(isLiveScore(end)).toBe(true)
  })

  it('unterstützt auch Stechen und Endstand nach zehn festen Runden', () => {
    const game = match(Array<Round>(9).fill(first))
    game.rules = { mode: 'fixed', target: 10, joker: 25 }
    expect(isLiveScore(liveScore(game))).toBe(true)
    game.rounds.push([missed, out, { done: true, points: 50 }])
    const tie = liveScore(game)
    expect(tie).toMatchObject({ round: 11, winner: null, tiebreak: true })
    expect(isLiveScore(tie)).toBe(true)
    game.rounds.push([out, inactive, missed])
    expect(isLiveScore(liveScore(game))).toBe(true)
  })
})

describe('Empfangsprüfung', () => {
  it('lehnt ungültige oder erweiterte Nachrichten ab', () => {
    const score = liveScore(match([first]))
    const invalid = [
      { round: 0 },
      { round: Infinity },
      { winner: 3 },
      { tiebreak: 1 },
      { id: 'privat' },
      { rules: null },
      { rules: { ...score.rules, mode: 'fixed' } },
      { rules: { ...score.rules, joker: 30 } },
      { rules: { ...score.rules, extra: true } },
      { rows: [] },
      { rows: [score.rows[0]] },
      { rows: [null, null] },
      { rows: [...score.rows].reverse() },
    ]
    for (const patch of invalid) expect(isLiveScore({ ...score, ...patch })).toBe(false)
    for (const value of [null, undefined, [], false, '', match()]) expect(isLiveScore(value)).toBe(false)
  })

  it('weist falsche Sitz- und Bildindizes, doppelte Namen und ungültige Punkte zurück', () => {
    const score = liveScore(match([first]))
    const [row, ...rest] = score.rows
    const invalid = [
      { index: -1 },
      { index: 3 },
      { index: 0 },
      { face: 8 },
      { face: 0.1 },
      { name: '' },
      { name: 'rot' },
      { name: 'x'.repeat(33) },
      { dealer: true },
      { phase: 0 },
      { phase: 3 },
      { rank: 0 },
      { completed: -1 },
      { points: 7 },
      { points: 255 },
      { done: 1 },
      { active: false },
      { score: 0 },
      { score: -5 },
      { score: 1000 },
      { score: NaN },
      { score: '0' },
      { wins: 1 },
    ]
    for (const patch of invalid) {
      expect(isLiveScore({ ...score, rows: [{ ...row, ...patch }, ...rest] })).toBe(false)
    }
  })

  it('akzeptiert keine Entwürfe ausgeschiedener Spieler oder nach Spielende', () => {
    const tie = liveScore(match([first, [missed, out, laid]]))
    tie.rows[2].done = true
    expect(isLiveScore(tie)).toBe(false)
    const end = liveScore(match([first, first]))
    end.rows[0].score = 10
    expect(isLiveScore(end)).toBe(false)
  })
})
