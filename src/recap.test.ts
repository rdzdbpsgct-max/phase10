import { describe, expect, it } from 'vitest'
import type { Game, Round, Rules } from './game'
import { recap } from './recap'

const out = { points: 0, done: true }
const laid = { points: 10, done: true }
const missed = { points: 5, done: false }
const inactive = { points: 0, done: false }

function game(rounds: Round[], rules: Partial<Rules> = {}): Game {
  return {
    id: 'recap',
    players: ['Rot', 'Blau', 'Gelb'],
    rules: { mode: 'classic', target: 10, joker: 25, ...rules },
    firstDealer: 0,
    created: 0,
    updated: 0,
    rounds,
  }
}

describe('Partierückblick', () => {
  it('startet erst mit der ersten gespeicherten Runde und erfindet keine Rangänderungen', () => {
    expect(recap(game([]))).toBeNull()
    const first = recap(game([[missed, out, missed]]))!
    expect(first.runners.map((p) => p.ranks)).toEqual([[1], [2], [2]])
    expect(first.headline).toBe('Blau führt mit einer Phase Vorsprung.')
    expect(first.climb).toBe('')
    expect(first.streak).toBe('')
  })

  it('verfolgt Sitzplätze durch Rangwechsel und berechnet Korrekturen neu', () => {
    const original = game([
      [out, laid, missed],
      [missed, missed, out],
    ])
    const first = recap(original)!
    expect(first.runners.map((p) => [p.index, p.ranks])).toEqual([
      [0, [1, 1]],
      [2, [3, 1]],
      [1, [2, 3]],
    ])
    expect(first.headline).toBe('Rot und Gelb teilen sich Platz 1.')
    expect(first.climb).toContain('Gelb kletterte in Runde 2 von Platz 3 auf Platz 1')
    const corrected = recap(
      game([
        [out, laid, missed],
        [missed, laid, out],
      ]),
    )!
    expect(corrected.headline).toBe('Blau führt mit einer Phase Vorsprung.')
    expect(corrected.streak).toBe('Blau schaffte 2 Phasen in Folge.')
    expect(original.players).toEqual(['Rot', 'Blau', 'Gelb'])
  })

  it('wertet das Stechen als Rundensieg, aber nicht als weitere geschaffte Phase', () => {
    const tied = [
      [out, laid, laid],
      [laid, out, laid],
    ]
    const pending = recap(game(tied, { target: 2 }))!
    expect(pending.headline).toBe('Das Stechen entscheidet.')
    expect(pending.detail).toContain('Rot und Blau liegen mit je 10 Punkten gleichauf')
    expect(pending.playedTie).toBe(false)
    const result = recap(game([...tied, [laid, out, inactive]], { target: 2 }))!
    expect(result.headline).toBe('Blau gewinnt im Stechen.')
    expect(result.detail).toContain('Rot und Blau lagen mit je 10 Punkten gleichauf')
    expect(result.playedTie).toBe(true)
    expect(result.runners[0]).toMatchObject({ name: 'Blau', wins: 2, longest: 2, ranks: [2, 1, 1] })
    expect(result.runners[2]).toMatchObject({ name: 'Gelb', wins: 0, ranks: [2, 3, 3] })
    expect(result.together).toContain('alle')
  })

  it('wertet bei zehn festen Runden nur den Punktevorsprung', () => {
    const rounds = Array<Round>(9).fill([missed, laid, out])
    const fixed = recap(game([...rounds, [missed, out, { done: true, points: 55 }]], { mode: 'fixed' }))!
    expect(fixed.headline).toBe('Rot gewinnt mit 5 Punkten Vorsprung.')
    expect(fixed.runners[0]).toMatchObject({ name: 'Rot', wins: 0, longest: 0 })
    expect(fixed.streak).toBe('Gelb und Blau schafften je 10 Phasen in Folge.')
  })
})
