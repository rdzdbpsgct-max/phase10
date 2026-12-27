import { describe, expect, it, vi } from 'vitest'
import { backupBlob, decode, fresh, key, load, maxBackupBytes, start, type Data } from './store'

function archive(): Data {
  const data = fresh()
  const game = start(fresh().setup)
  game.rounds = [game.players.map((_, i) => ({ done: i === 0, points: i * 5 }))]
  data.games.push(game)
  data.current = game.id
  return data
}

describe('Lokaler Spielstand und Sicherungen im v1-Format', () => {
  it('erhält offene Namens- und Punkteeingaben beim Laden alter und neuer Sicherungen', async () => {
    const data = archive()
    data.setup.seats[0].name = ' Rot '
    data.setup.seats[1].name = 'Rot'
    data.games[0].draft = [
      { done: true, score: '' },
      { done: false, score: '7' },
      { done: false, score: '999' },
      { done: false, score: '0' },
    ]
    for (const raw of [JSON.stringify(data), JSON.stringify(data, null, 2), await backupBlob(data).text()]) {
      expect(decode(raw)).toEqual(data)
    }
  })

  it('übernimmt Zusatzfelder auf keiner Ebene, auch wenn sie anderswo zum Format gehören', async () => {
    const data = archive()
    const expected = structuredClone(data)
    const game = data.games[0]
    Object.assign(data, { note: 'Zusatz', rules: {} })
    Object.assign(data.setup, { current: 'Zusatz' })
    Object.assign(data.setup.rules, { light: true })
    Object.assign(data.setup.seats[0], { points: 15 })
    Object.assign(game, { setup: {}, winner: 1 })
    Object.assign(game.rules, { seats: [] })
    Object.assign(game.rounds[0][1], { score: '10' })
    Object.assign(game.draft[1], { points: 10 })
    expect(decode(JSON.stringify(data))).toEqual(expected)
    expect(JSON.parse(await backupBlob(data).text())).toEqual(expected)
  })

  it('erkennt falsche Versionen, doppelte Partien und ungültige Verweise', () => {
    const data = archive()
    for (const value of [
      null,
      [],
      { ...data, version: 2 },
      { ...data, light: 'true' },
      { ...data, current: 'fehlt' },
      { ...data, current: undefined },
      { ...data, current: null, games: [null] },
      { ...data, games: [...data.games, ...data.games] },
    ]) {
      expect(() => decode(JSON.stringify(value))).toThrow()
    }
    expect(() => decode('{')).toThrow()
  })

  it('prüft Sitze, Geber und Regeln auch vor dem ersten Spiel', () => {
    const data = fresh()
    const { seats, rules } = data.setup
    for (const change of [
      { seats: [seats[0]] },
      { seats: [seats[0], seats[0]] },
      ...[{ id: '' }, { id: ' ' }, { name: 'x'.repeat(33) }, { face: 8 }].map((fields) => ({
        seats: [seats[0], { ...seats[1], ...fields }],
      })),
      { dealer: -1 },
      { dealer: seats.length },
      { dealer: 0.5 },
      { rules: { ...rules, target: 0 } },
      { rules: { ...rules, joker: 15 } },
      { rules: { ...rules, mode: 'fixed', target: 9 } },
    ]) {
      const bad = { ...data, setup: { ...data.setup, ...change } }
      expect(() => decode(JSON.stringify(bad))).toThrow()
    }
  })

  it('weist ein beschädigtes Archiv auch bei einer intakten aktuellen Partie vollständig zurück', () => {
    const data = archive()
    const game = data.games[0]
    const rest = game.draft.slice(1)
    for (const change of [
      { id: ' ' },
      { updated: game.created - 1 },
      { players: ['Rot', 'rot', 'Blau', 'Gelb'] },
      { rules: { ...game.rules, target: 11 } },
      { faces: [1, 2, 3] },
      { faces: [0, 1, 2, -1] },
      { draft: rest },
      { draft: [null, ...rest] },
      { draft: [{ done: 1, score: '10' }, ...rest] },
      { draft: [{ done: true, score: 5 }, ...rest] },
      { draft: [{ done: false, score: '1000' }, ...rest] },
      { draft: [{ done: false, score: '5x' }, ...rest] },
      { rounds: [[{ done: true, points: 3 }, ...game.rounds[0].slice(1)]] },
      { rounds: [game.rounds[0], null] },
    ]) {
      const bad = { ...game, id: 'zweite-partie', ...change }
      expect(() => decode(JSON.stringify({ ...data, games: [game, bad] }))).toThrow()
    }
  })

  it('liest große Runden mit wiederverwendeten Avataren und festen Phasen', () => {
    const data = fresh()
    data.setup.seats = Array.from({ length: 64 }, (_, i) => ({ id: String(i), name: '', face: i % 8 }))
    data.setup.dealer = 63
    data.setup.rules = { mode: 'fixed', target: 10, joker: 20 }
    data.games.push(start(data.setup))
    expect(decode(JSON.stringify(data))).toEqual(data)
  })

  it('liefert für die Änderungskontrolle den exakten Speicherinhalt oder null beim ersten Start', () => {
    const data = archive()
    const raw = JSON.stringify({ ...data, note: 'Zusatz' }, null, 2)
    const getItem = vi.fn<() => string | null>().mockReturnValueOnce(null).mockReturnValueOnce(raw)
    vi.stubGlobal('localStorage', { getItem })
    try {
      expect(load()).toMatchObject({ problem: false, raw: null })
      expect(load()).toEqual({ data, problem: false, raw })
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('meldet defekten lokalen Speicher, ohne den vorhandenen Eintrag zu ersetzen', () => {
    const storage = { getItem: vi.fn(() => '{'), setItem: vi.fn(), removeItem: vi.fn() }
    vi.stubGlobal('localStorage', storage)
    try {
      expect(load()).toMatchObject({ problem: true, raw: undefined })
      expect(storage.getItem).toHaveBeenCalledWith(key)
      expect(storage.setItem).not.toHaveBeenCalled()
      expect(storage.removeItem).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('nutzt bei zu großer formatierter Datei kompaktes JSON ohne Kürzung', async () => {
    const data = archive()
    expect(maxBackupBytes).toBe(16 * 1024 * 1024)
    expect(await backupBlob(data).text()).toContain('\n')
    const size = vi.spyOn(Blob.prototype, 'size', 'get').mockReturnValueOnce(maxBackupBytes + 1)
    try {
      const compact = await backupBlob(data).text()
      expect(compact).not.toContain('\n')
      expect(decode(compact)).toEqual(data)
    } finally {
      size.mockRestore()
    }
  })
})
