import { describe, expect, it } from 'vitest'
import type { Round } from './game'
import type { PlayerEntry } from './liveEntry'
import { liveScore } from './liveScore'
import { LiveSeats, isPlayerAccess } from './liveSeats'
import { emptyDraft, type Match } from './store'

const out = { done: true, points: 0 }
const laid = { done: true, points: 10 }
const missed = { done: false, points: 5 }
const first = [missed, laid, out]
const zero: PlayerEntry = { score: 0, done: true }
const points: PlayerEntry = { score: 15, done: false }

function match(rounds: Round[] = [first]): Match {
  const players = ['Rot', 'Blau', 'Gelb']
  return {
    id: 'test',
    created: 1,
    updated: 2,
    firstDealer: 0,
    players,
    faces: [1, 2, 3],
    rules: { mode: 'classic', target: 2, joker: 25 },
    rounds,
    draft: emptyDraft(players),
  }
}

function request(seats: LiveSeats, device: string, seat: number) {
  expect(seats.receive(device, { action: 'request', seat })).toEqual({ kind: 'changed' })
  const { assignment } = seats.access(device)
  expect(assignment).toMatchObject({ seat, approved: false, code: expect.stringMatching(/^\d{4}$/) })
  return assignment!.id
}

function approve(seats: LiveSeats, device: string, seat: number) {
  const id = request(seats, device, seat)
  expect(seats.decide(id, true)).toBe(device)
  expect(seats.access(device).assignment).toMatchObject({ id, seat, approved: true })
  return id
}

function input(seats: LiveSeats, device: string, entry: PlayerEntry = points) {
  return { action: 'entry', version: seats.access(device).version, entry }
}

describe('Platzfreigabe am Spieltisch', () => {
  it('erlaubt weder Zuschauern noch wartenden oder abgelehnten Geräten einen Eintrag', () => {
    const seats = new LiveSeats(liveScore(match()))
    const send = () => seats.receive('A', input(seats, 'A'))
    expect(send().kind).toBe('error')
    const id = request(seats, 'A', 1)
    expect(send().kind).toBe('error')
    expect(seats.receive('A', { action: 'decide', id, allow: true }).kind).toBe('error')
    expect(seats.receive('B', { action: 'request', seat: 1 }).kind).toBe('error')
    expect(seats.decide(id, false)).toBe('A')
    expect(send().kind).toBe('error')
    expect(seats.list()).toEqual([])
    approve(seats, 'B', 1)
    expect(seats.receive('A', input(seats, 'B')).kind).toBe('error')
    expect(seats.decide(id, true)).toBeUndefined()
    expect(seats.access('A').assignment).toBeNull()
  })

  it('bindet das Gerät an seinen Sitz und lässt weder Platzwechsel noch Rundenschluss zu', () => {
    const board = liveScore(match())
    expect(board.rows.map((row) => row.index)).toEqual([2, 1, 0])
    const seats = new LiveSeats(board)
    approve(seats, 'A', 2)
    const own = input(seats, 'A')
    for (const invalid of [
      { action: 'request', seat: 0 },
      { ...own, seat: 0 },
      { ...own, entry: { ...points, index: 0 } },
      { ...own, action: 'finish' },
      { ...own, entry: { ...points, finish: true } },
      { action: 'release', seat: 0 },
      { ...own, version: String(own.version) },
      null,
    ]) {
      expect(seats.receive('A', invalid).kind).toBe('error')
    }
    expect(seats.receive('A', own)).toEqual({ kind: 'save', seat: 2, entry: points })
    expect(board).toEqual(liveScore(match()))
  })

  it('verwirft offene Anfragen beim Trennen, behält bestätigte Plätze für die Rückkehr', () => {
    const board = liveScore(match())
    const seats = new LiveSeats(board)
    request(seats, 'A', 0)
    approve(seats, 'B', 2)
    seats.disconnect('A')
    seats.disconnect('B')
    expect(seats.access('A')).toMatchObject({ assignment: null, taken: [2] })
    expect(isPlayerAccess(seats.access('B'), board)).toBe(true)
    expect(seats.receive('B', input(seats, 'B')).kind).toBe('save')
    expect(seats.receive('B', { action: 'release' })).toEqual({ kind: 'changed' })
    expect(seats.receive('B', input(seats, 'B')).kind).toBe('error')
    approve(seats, 'A', 2)
  })

  it('sperrt nach Widerruf auch alte Nachrichten bei erneuter Freigabe desselben Platzes', () => {
    const seats = new LiveSeats(liveScore(match()))
    const id = approve(seats, 'A', 0)
    const old = input(seats, 'A')
    seats.decide(id, false)
    expect(seats.receive('A', old).kind).toBe('error')
    const newId = approve(seats, 'A', 0)
    expect(newId).not.toBe(id)
    expect(seats.receive('A', old).kind).toBe('error')
    expect(seats.receive('A', input(seats, 'A')).kind).toBe('save')
  })
})

describe('Einträge und Sitzversionen', () => {
  it('speichert echte Entwürfe mit jeweils aktueller Version und hält andere Plätze unabhängig', () => {
    const game = match()
    const seats = new LiveSeats(liveScore(game))
    approve(seats, 'A', 2)
    approve(seats, 'B', 0)
    const pending = input(seats, 'B', zero)
    for (const entry of [{ score: null, done: true }, zero, points, { score: null, done: false }]) {
      const current = input(seats, 'A', entry)
      const result = seats.receive('A', current)
      if (result.kind !== 'save') throw new Error('Zulässiger Eintrag abgelehnt')
      expect(result).toEqual({ kind: 'save', seat: 2, entry })
      expect(seats.receive('A', current).kind).toBe('error')
      game.draft[result.seat] = { score: String(result.entry.score ?? ''), done: result.entry.done }
      seats.update(liveScore(game), false)
      expect(seats.access('A').version).not.toBe(current.version)
      expect(seats.access('B').version).toBe(pending.version)
      if (entry.score === 0) {
        expect(seats.receive('B', pending)).toMatchObject({
          kind: 'error',
          error: expect.stringContaining('0'),
        })
      }
    }
    expect(seats.receive('B', pending)).toEqual({ kind: 'save', seat: 0, entry: zero })
  })

  it('bewahrt lokale Korrekturen und lässt nach ungültigen Werten eine erneute Eingabe zu', () => {
    const game = match()
    const seats = new LiveSeats(liveScore(game))
    approve(seats, 'A', 1)
    const stale = input(seats, 'A')
    game.draft[1].score = '30'
    seats.update(liveScore(game), false)
    expect(seats.receive('A', stale).kind).toBe('error')
    const current = input(seats, 'A')
    expect(seats.receive('A', { ...current, entry: { score: 7, done: true } }).kind).toBe('error')
    expect(seats.receive('A', current).kind).toBe('save')
  })

  it('verwirft alte Eingaben nach Rundenwechsel, Rücknahme und Korrektur bei gleicher Rundennummer', () => {
    const initial = liveScore(match([]))
    const seats = new LiveSeats(initial)
    approve(seats, 'A', 2)
    const before = input(seats, 'A')
    seats.update(liveScore(match()), false)
    expect(seats.receive('A', before).kind).toBe('error')
    const after = input(seats, 'A')
    seats.update(initial, true)
    expect(seats.receive('A', before).kind).toBe('error')
    expect(seats.receive('A', after).kind).toBe('error')
    const restored = input(seats, 'A')
    seats.update(initial, true)
    expect(seats.receive('A', restored).kind).toBe('error')
    expect(seats.receive('A', input(seats, 'A')).kind).toBe('save')
  })

  it('sperrt Ausgeschiedene im Stechen und alle Geräte bei Spielende', () => {
    const seats = new LiveSeats(liveScore(match()))
    approve(seats, 'A', 0)
    approve(seats, 'B', 2)
    const rounds = [first, [missed, out, laid]]
    seats.update(liveScore(match(rounds)), true)
    expect(seats.receive('A', input(seats, 'A')).kind).toBe('error')
    seats.receive('A', { action: 'release' })
    expect(seats.receive('A', { action: 'request', seat: 0 }).kind).toBe('error')
    request(seats, 'C', 1)
    expect(seats.receive('B', input(seats, 'B', zero))).toEqual({ kind: 'save', seat: 2, entry: zero })
    const final = liveScore(match([...rounds, [{ done: false, points: 0 }, missed, out]]))
    seats.update(final, true)
    expect(seats.access('C').assignment).toBeNull()
    expect(seats.receive('C', { action: 'request', seat: 1 }).kind).toBe('error')
    expect(seats.receive('B', input(seats, 'B')).kind).toBe('error')
  })
})
