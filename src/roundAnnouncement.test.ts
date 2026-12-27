import { describe, expect, it } from 'vitest'
import type { Round, Rules } from './game'
import { liveScore } from './liveScore'
import { roundAnnouncement } from './roundAnnouncement'
import { emptyDraft } from './store'

const out = { done: true, points: 0 }
const laid = { done: true, points: 10 }
const missed = { done: false, points: 5 }
const inactive = { done: false, points: 0 }

function score(rounds: Round[], rules: Partial<Rules> = {}) {
  const players = ['Rot', 'Blau', 'Gelb']
  return liveScore({
    id: 'ansage',
    players,
    faces: [0, 1, 3],
    draft: emptyDraft(players),
    created: 0,
    updated: 0,
    firstDealer: 0,
    rounds,
    rules: { mode: 'classic', target: 10, joker: 25, ...rules },
  })
}

describe('Rundenansage', () => {
  it('behält den Wortlaut der ersten Runde ohne verfrühte Führung bei', () => {
    expect(roundAnnouncement(score([]))).toBe('Runde 1. Rot gibt jedem zehn Karten. Blau beginnt.')
  })

  it('kombiniert Rundensieg und alleinige Führung und folgt der Sitzfolge', () => {
    expect(roundAnnouncement(score([[missed, laid, out]]), 'Gelb')).toBe(
      'Gelb gewinnt Runde 1 und liegt in Führung. Runde 2. Blau gibt jedem zehn Karten. Gelb beginnt.',
    )
  })

  it('nennt abweichende Führung und lässt unbekannte Rundensieger in der Live-Ansicht weg', () => {
    const current = score([
      [out, missed, missed],
      [laid, out, missed],
    ])
    expect(roundAnnouncement(current, 'Blau')).toBe(
      'Blau gewinnt Runde 2. Rot liegt in Führung. Runde 3. Gelb gibt jedem zehn Karten. Rot beginnt.',
    )
    expect(roundAnnouncement(current)).toBe(
      'Rot liegt in Führung. Runde 3. Gelb gibt jedem zehn Karten. Rot beginnt.',
    )
  })

  it('nennt alle gemeinsam Führenden bei der festen Punktwertung', () => {
    const current = score(
      [
        [out, missed, missed],
        [missed, out, missed],
        [missed, missed, out],
      ],
      {
        mode: 'fixed',
      },
    )
    expect(roundAnnouncement(current, 'Gelb')).toBe(
      'Gelb gewinnt Runde 3. Rot, Blau und Gelb teilen sich Platz eins. Runde 4. Rot gibt jedem zehn Karten. Blau beginnt.',
    )
  })

  it('überspringt ausgeschiedene Sitze im Stechen und kündigt danach keine weitere Runde an', () => {
    const tied = [
      [out, missed, laid],
      [laid, missed, out],
    ]
    expect(roundAnnouncement(score(tied, { target: 2 }), 'Gelb')).toBe(
      'Gelb gewinnt Runde 2. Rot und Gelb teilen sich Platz eins. Runde 3 ist das Stechen. Gelb gibt jedem zehn Karten. Rot beginnt.',
    )
    const final = score([...tied, [laid, inactive, out]], { target: 2 })
    expect(roundAnnouncement(final, 'Gelb')).toBe('Gelb gewinnt Runde 3 und damit die Partie.')
  })

  it('unterscheidet am Ende Rundensieg und Gesamtsieg auch bei Sitz 0', () => {
    const final = score(
      [
        [out, missed, missed],
        [laid, missed, out],
      ],
      { target: 2 },
    )
    expect(roundAnnouncement(final, 'Gelb')).toBe('Gelb gewinnt Runde 2. Rot gewinnt die Partie.')
    expect(roundAnnouncement(final)).toBe('Rot gewinnt die Partie.')
  })
})
