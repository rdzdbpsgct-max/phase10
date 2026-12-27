import { describe, expect, it } from 'vitest'
import type { Round, Rules } from './game'
import { liveScore } from './liveScore'
import { announcementPlan, roundAnnouncement } from './roundAnnouncement'
import { defaults, type AnnouncementContent } from './speechSettings'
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

describe('Auswahl der Ansageinhalte', () => {
  const off: AnnouncementContent = {
    winner: false,
    standings: 'off',
    points: false,
    phases: false,
    dealer: false,
    first: false,
  }
  const current = score([[missed, laid, out]])

  it('nennt auf Wunsch nur den Rundensieg, auch bei gleichzeitiger Führung', () => {
    expect(roundAnnouncement(current, 'Gelb', { ...off, winner: true })).toBe('Gelb gewinnt Runde 1.')
  })

  it('sagt Geben und Beginnen unabhängig voneinander an', () => {
    const dealer = roundAnnouncement(current, 'Gelb', { ...off, dealer: true })
    expect(dealer).toContain('Blau gibt')
    expect(dealer).not.toMatch(/Rot|Gelb|beginnt|gewinnt|Führung|Platz/)

    const first = roundAnnouncement(current, 'Gelb', { ...off, first: true })
    expect(first).toContain('Gelb beginnt')
    expect(first).not.toMatch(/Rot|Blau|gibt|gewinnt|Führung|Platz/)
  })

  it.each(['all', 'off'] as const)(
    'nennt Gesamtpunkte und aktuelle Phase aller Personen in Rangfolge bei Platzierung %s',
    (standings) => {
      const second = score([
        [missed, laid, out],
        [missed, missed, out],
      ])
      const text = roundAnnouncement(second, 'Gelb', { ...off, standings, points: true, phases: true })
      if (standings === 'all') expect(text.match(/Platz \d+/g)).toEqual(['Platz 1', 'Platz 2', 'Platz 3'])
      else expect(text).not.toMatch(/Platz|Rang|Führung|führt/)
      expect(text.match(/Rot|Blau|Gelb/g)).toEqual(['Gelb', 'Blau', 'Rot'])
      expect(text.match(/\d+ Punkte/g)).toEqual(['0 Punkte', '15 Punkte', '10 Punkte'])
      expect(text.match(/Phase \d+/g)).toEqual(['Phase 3', 'Phase 2', 'Phase 1'])
      expect(text).not.toMatch(/gewinnt|gibt|beginnt/)
    },
  )

  it('nennt bei Gleichstand denselben Platz und lässt abgewählte Details weg', () => {
    const tied = score([[missed, missed, out]])
    const text = roundAnnouncement(tied, 'Gelb', { ...off, standings: 'all' })
    expect(text.match(/Platz \d+/g)).toEqual(['Platz 1', 'Platz 2', 'Platz 2'])
    expect(text).toContain('Gelb')
    expect(text).toContain('Rot')
    expect(text).toContain('Blau')
    expect(text).not.toMatch(/Punkte|Phase/)
  })

  it('lässt sich auf Punkte oder auf Phasen beschränken', () => {
    const points = roundAnnouncement(current, 'Gelb', { ...off, points: true })
    expect(points).toContain('10 Punkte')
    expect(points).not.toMatch(/Phase|Platz|Rang|Führung|führt/)
    const phases = roundAnnouncement(current, 'Gelb', { ...off, phases: true })
    expect(phases).toContain('Phase 2')
    expect(phases).not.toMatch(/Punkte|Platz|Rang|Führung|führt/)
  })

  it('überspringt den ausgeschiedenen Sitz beim Beginn des Stechens', () => {
    const tied = score(
      [
        [missed, out, laid],
        [missed, laid, out],
      ],
      { target: 2 },
    )
    const text = roundAnnouncement(tied, 'Gelb', { ...off, dealer: true, first: true })
    expect(text).toContain('Gelb gibt')
    expect(text).toContain('Blau beginnt')
    expect(text).not.toContain('Rot')
  })

  it('bleibt am Spielende bei reiner Geber- oder Startansage still', () => {
    const final = score([[missed, laid, out]], { target: 1 })
    expect(roundAnnouncement(final, 'Gelb', { ...off, dealer: true })).toBe('')
    expect(roundAnnouncement(final, 'Gelb', { ...off, first: true })).toBe('')
  })

  it('trennt Rundensieg, Gesamtsieg und abgeschlossene Phasen im Endstand', () => {
    const final = score(
      [
        [out, missed, missed],
        [laid, missed, out],
      ],
      { target: 2 },
    )
    expect(roundAnnouncement(final, 'Gelb', { ...off, winner: true })).toBe('Gelb gewinnt Runde 2.')
    expect(roundAnnouncement(final, 'Gelb', { ...off, standings: 'leaders' })).toBe('Rot gewinnt die Partie.')
    expect(roundAnnouncement(final, 'Gelb', { ...off, phases: true })).toBe(
      'Rot, 2 Phasen geschafft. Gelb, eine Phase geschafft. Blau, keine Phase geschafft.',
    )
  })

  it('liest weder die erste leere Wertung noch laufende Eingaben als Ergebnis vor', () => {
    const statistics = { ...off, standings: 'all', points: true, phases: true } as const
    expect(roundAnnouncement(score([]), undefined, statistics)).toBe('')
    const draft = score([[missed, laid, out]])
    draft.rows[0].score = 125
    draft.rows[0].done = true
    expect(roundAnnouncement(draft, undefined, statistics)).toBe(
      roundAnnouncement(current, undefined, statistics),
    )
  })
})

describe('Reihenfolge und Pausen der Rundenansage', () => {
  const current = score([[missed, laid, out]])
  const all: AnnouncementContent = { ...defaults.content, standings: 'all', points: true, phases: true }
  const turns: AnnouncementContent = { ...defaults.content, winner: false, standings: 'off' }

  it('behält ohne Pausen die bisherige zusammenhängende Ansage bei', () => {
    for (const content of [defaults.content, all]) {
      expect(announcementPlan(current, 'Gelb', { ...defaults, content })).toEqual([
        { text: roundAnnouncement(current, 'Gelb', content), pause: 0 },
      ])
    }
  })

  it('trennt alle sechs Inhalte mit genau fünf Pausen', () => {
    const plan = announcementPlan(current, 'Gelb', { ...defaults, content: all, pause: 1 })
    expect(plan.map((part) => part.pause)).toEqual([1, 1, 1, 1, 1, 0])
    expect(plan.map((part) => part.text)).toEqual([
      expect.stringContaining('Gelb gewinnt Runde 1'),
      expect.stringMatching(/Platz 1.*Platz 2.*Platz 3/s),
      expect.stringMatching(/0 Punkte.*10 Punkte.*5 Punkte/s),
      expect.stringMatching(/Phase 2.*Phase 2.*Phase 1/s),
      expect.stringMatching(/Runde 2.*Blau gibt/s),
      expect.stringContaining('Gelb beginnt'),
    ])
    expect(
      plan
        .map((part) => part.text)
        .join(' ')
        .match(/Runde \d+/g),
    ).toEqual(['Runde 1', 'Runde 2'])
  })

  it('ordnet auch die Wertungen um und behält die Pause beim zugehörigen Inhalt', () => {
    const plan = announcementPlan(current, 'Gelb', {
      ...defaults,
      content: all,
      order: ['phases', 'first', 'points', 'winner', 'standings', 'dealer'],
      pause: 1,
      pauses: { first: 2, winner: 0.5, dealer: 2 },
    })
    expect(plan.map((part) => part.pause)).toEqual([1, 2, 1, 0.5, 1, 0])
    expect(plan.map((part) => part.text)).toEqual([
      expect.stringContaining('Phase 2'),
      expect.stringMatching(/Runde 2.*Gelb beginnt/s),
      expect.stringContaining('10 Punkte'),
      expect.stringContaining('Gelb gewinnt Runde 1'),
      expect.stringContaining('Platz 1'),
      expect.stringContaining('Blau gibt'),
    ])
    expect(
      plan
        .map((part) => part.text)
        .join(' ')
        .match(/Runde 2/g),
    ).toHaveLength(1)
  })

  it('setzt auch ohne Grundpause eine einzelne Pause nur nach einem bekannten Rundensieg', () => {
    const settings = { ...defaults, pauses: { winner: 0.5 } }
    const plan = announcementPlan(current, 'Gelb', settings)
    expect(plan[0]).toEqual({ text: 'Gelb gewinnt Runde 1.', pause: 0.5 })
    expect(
      plan
        .slice(1)
        .map((part) => part.text)
        .join(' '),
    ).toContain('Gelb liegt in Führung')

    const live = announcementPlan(current, undefined, settings)
    expect(live[0].text).toContain('Gelb liegt in Führung')
    expect(live.every((part) => part.pause === 0)).toBe(true)
  })

  it('überspringt abgewählte Inhalte und respektiert eine ausdrückliche Pause von null Sekunden', () => {
    const plan = announcementPlan(current, 'Gelb', {
      ...defaults,
      content: { ...turns, points: true },
      pause: 1,
      pauses: { winner: 2, standings: 2, phases: 2, dealer: 0, first: 2 },
    })
    expect(plan[0].text).toContain('10 Punkte')
    expect(plan[0].pause).toBe(1)
    expect(plan.slice(1).every((part) => part.pause === 0)).toBe(true)
    const text = plan.map((part) => part.text).join(' ')
    expect(text).toMatch(/Runde 2.*Blau gibt.*Gelb beginnt/s)
    expect(text).not.toMatch(/gewinnt|Platz|Führung|Phase/)
  })

  it('wartet in Runde eins nicht auf ein Ergebnis und bleibt ohne passenden Inhalt still', () => {
    const start = score([])
    const settings = { ...defaults, content: all, pause: 1 }
    expect(announcementPlan(start, undefined, settings)).toEqual([
      { text: expect.stringMatching(/Runde 1.*Rot gibt/s), pause: 1 },
      { text: expect.stringContaining('Blau beginnt'), pause: 0 },
    ])
    const results = { ...all, dealer: false, first: false }
    expect(announcementPlan(start, undefined, { ...settings, content: results })).toEqual([])
  })

  it('endet nach dem Gesamtsieg ohne nächste Runde oder abschließende Pause', () => {
    const final = score(
      [
        [out, missed, missed],
        [laid, missed, out],
      ],
      { target: 2 },
    )
    const settings = { ...defaults, pause: 1, pauses: { winner: 0.5, standings: 2 } }
    expect(announcementPlan(final, 'Gelb', settings)).toEqual([
      { text: 'Gelb gewinnt Runde 2.', pause: 0.5 },
      { text: 'Rot gewinnt die Partie.', pause: 0 },
    ])
    expect(announcementPlan(final, 'Gelb', { ...settings, content: turns })).toEqual([])
  })

  it('kündigt das Stechen nur beim ersten aktiven Zughinweis an', () => {
    const tied = score(
      [
        [missed, out, laid],
        [missed, laid, out],
      ],
      { target: 2 },
    )
    const plan = announcementPlan(tied, 'Gelb', {
      ...defaults,
      content: turns,
      order: ['first', 'dealer', 'winner', 'standings', 'points', 'phases'],
      pause: 1,
    })
    expect(plan).toEqual([
      { text: expect.stringMatching(/Runde 3.*Stechen.*Blau beginnt/s), pause: 1 },
      { text: expect.stringContaining('Gelb gibt'), pause: 0 },
    ])
    expect(plan[1].text).not.toMatch(/Runde|Stechen/)
    expect(plan.map((part) => part.text).join(' ')).not.toContain('Rot')
  })
})
