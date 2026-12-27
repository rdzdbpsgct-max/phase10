import { describe, expect, it, vi } from 'vitest'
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

describe('Push für einen freigegebenen Platz', () => {
  const pass = () => ({ id: 'a'.repeat(32), ticket: 'x'.repeat(180), expires: Date.now() + 60000 })
  const testPass = () => ({ ...pass(), canTest: true })

  it('zeigt dem Spieltisch testbare Plätze ohne Versanddaten und lässt nur ihn Tests starten', () => {
    const seats = new LiveSeats(liveScore(match()))
    const id = request(seats, 'A', 1)
    expect(seats.startTest(id)).toBeUndefined()
    seats.decide(id, true)
    expect(seats.hostSeats()[0].push).toBe('off')
    seats.configurePush('A', pass())
    expect(seats.hostSeats()[0].push).toBe('legacy')
    expect(seats.startTest(id)).toBeUndefined()
    const value = testPass()
    seats.configurePush('A', value)
    seats.remind()
    const before = seats.access('A')
    const reminder = seats.reminderStatus()
    for (const device of ['A', 'Zuschauer'])
      expect(seats.receive(device, { action: 'test', id }).kind).toBe('error')
    const test = seats.startTest(id)
    expect(test?.ticket).toBe(value.ticket)
    expect(seats.hostSeats()[0]).toMatchObject({ push: 'active', test: 'pending' })
    expect(JSON.stringify(seats.hostSeats())).not.toContain(value.ticket)
    expect(JSON.stringify(seats.hostSeats())).not.toContain(value.id)
    expect(seats.startTest(id)).toBeUndefined()
    expect(test?.finish(200)).toBe(true)
    expect(seats.hostSeats()[0].test).toBe('sent')
    expect(seats.access('A')).toEqual(before)
    expect(seats.reminderStatus()).toEqual(reminder)
    expect(seats.pushJobs()[0].start()).toBe(value.ticket)
  })

  it('verwirft verspätete Ergebnisse bei Platzwechsel und erneuter Aktivierung', () => {
    const seats = new LiveSeats(liveScore(match()))
    const old = approve(seats, 'A', 1)
    seats.configurePush('A', testPass())
    const job = seats.startTest(old)
    seats.configurePush('A', null)
    seats.configurePush('A', testPass())
    expect(job?.finish(410)).toBe(false)
    expect(seats.hostSeats()[0].push).toBe('active')
    const again = seats.startTest(old)
    seats.decide(old, false)
    const replacement = approve(seats, 'B', 1)
    seats.configurePush('B', testPass())
    expect(again?.finish(200)).toBe(false)
    expect(seats.startTest(old)).toBeUndefined()
    expect(seats.hostSeats()[0].test).toBeUndefined()
    expect(seats.startTest(replacement)).toBeDefined()
  })

  it.each(['Testnachricht', 'Ablaufzeit'])(
    'beendet eine laufende Erinnerung bei ungültigem Abo durch %s',
    (reason) => {
      vi.useFakeTimers()
      try {
        const seats = new LiveSeats(liveScore(match()))
        const id = approve(seats, 'A', 1)
        const active = testPass()
        seats.configurePush('A', active)
        seats.remind()
        const [job] = seats.pushJobs()
        expect(job.start()).toBe(active.ticket)
        expect(seats.reminderStatus()[0].push).toBe('pending')
        if (reason === 'Testnachricht') expect(seats.startTest(id)?.finish(410)).toBe(true)
        else vi.advanceTimersByTime(60000)
        expect(seats.reminderStatus()[0]).toMatchObject({ push: 'failed', received: false })
        expect(seats.hostSeats()[0].push).toBe('expired')
        expect(job.finish(200)).toBe(false)
        expect(seats.reminderStatus()[0].push).toBe('failed')
        expect(seats.pushJobs()).toEqual([])
      } finally {
        vi.useRealTimers()
      }
    },
  )

  it('übergibt eine alte Freigabe und ihr Abo nicht an eine neue Person auf demselben Sitz', () => {
    const game = match()
    const seats = new LiveSeats(liveScore(game))
    const assignment = approve(seats, 'A', 1)
    const waiting = request(seats, 'B', 0)
    approve(seats, 'C', 2)
    const unchanged = seats.access('C')
    seats.configurePush('A', testPass())
    seats.remind()
    const [job] = seats.pushJobs()
    game.players = ['Grün', 'Violett', 'Gelb']
    seats.update(liveScore(game), false)
    expect(seats.access('A')).toMatchObject({ assignment: null, pushId: null, taken: [2] })
    expect(seats.access('B').assignment).toBeNull()
    expect(seats.decide(waiting, true)).toBeUndefined()
    expect(seats.access('C').assignment).toEqual(unchanged.assignment)
    expect(seats.access('C').version).toBe(unchanged.version)
    expect(seats.startTest(assignment)).toBeUndefined()
    expect(job.start()).toBeUndefined()
    expect(seats.receive('A', input(seats, 'A')).kind).toBe('error')
    approve(seats, 'D', 1)
    expect(seats.access('D').pushId).toBeNull()
  })

  it('aktualisiert Fehler, Sendesperre und Ablaufzeit automatisch und nur für das betroffene Handy', () => {
    vi.useFakeTimers()
    try {
      const start = Date.now()
      const seats = new LiveSeats(liveScore(match()))
      const a = approve(seats, 'A', 1)
      const b = approve(seats, 'B', 2)
      seats.configurePush('A', testPass())
      seats.configurePush('B', testPass())
      expect(seats.nextPushChange()).toBe(start + 60000)
      seats.startTest(a)?.finish(429)
      seats.startTest(b)?.finish(502)
      expect(seats.hostSeats().map((seat) => seat.test)).toEqual(['limited', 'failed'])
      expect(seats.nextPushChange()).toBe(start + 5000)
      expect(seats.startTest(a)).toBeUndefined()
      vi.advanceTimersByTime(5000)
      expect(seats.startTest(a)?.finish(410)).toBe(true)
      expect(seats.hostSeats().map((seat) => seat.push)).toEqual(['expired', 'active'])
      expect(seats.nextPushChange()).toBe(start + 60000)
      vi.advanceTimersByTime(55000)
      expect(seats.startTest(b)).toBeUndefined()
      expect(seats.hostSeats()[1].push).toBe('expired')
      expect(seats.nextPushChange()).toBe(Infinity)
    } finally {
      vi.useRealTimers()
    }
  })
  it('übergibt nur dem berechtigten Gerät die eigene Kennung und gibt nie das Ticket weiter', () => {
    const seats = new LiveSeats(liveScore(match()))
    const value = pass()
    expect(seats.configurePush('B', value)).toBe(false)
    const id = request(seats, 'A', 1)
    expect(seats.configurePush('A', value)).toBe(false)
    seats.decide(id, true)
    for (const invalid of [
      { ...value, id: 'falsch' },
      { ...value, ticket: 'x' },
      { ...value, expires: 0 },
    ])
      expect(seats.configurePush('A', invalid)).toBe(false)
    expect(seats.configurePush('A', value)).toBe(true)
    expect(seats.access('A').pushId).toBe(value.id)
    expect(seats.access('B').pushId).toBeNull()
    expect(JSON.stringify([seats.list(), seats.access('A'), seats.reminderStatus()])).not.toContain(
      value.ticket,
    )
  })

  it.each(['Quittung', 'Punkte', 'Entzug', 'Opt-out', 'Neue Runde', 'Platz freigeben', 'Neue Erinnerung'])(
    'stoppt einen wartenden Auftrag nach %s',
    (change) => {
      const game = match()
      const seats = new LiveSeats(liveScore(game))
      const id = approve(seats, 'A', 1)
      seats.configurePush('A', pass())
      seats.remind()
      const [job] = seats.pushJobs()
      if (change === 'Quittung') seats.acknowledge('A', seats.access('A').reminder!)
      if (change === 'Punkte') {
        game.draft[1].score = '0'
        seats.update(liveScore(game), false)
      }
      if (change === 'Entzug') seats.decide(id, false)
      if (change === 'Opt-out') seats.configurePush('A', null)
      if (change === 'Neue Runde') seats.update(liveScore(match([])), true)
      if (change === 'Platz freigeben') seats.receive('A', { action: 'release' })
      if (change === 'Neue Erinnerung') seats.remind()
      expect(job.start()).toBeUndefined()
    },
  )

  it('trennt eine Annahme durch den Push-Dienst vom Live-Empfang und erkennt ungültige Abos', () => {
    const seats = new LiveSeats(liveScore(match()))
    approve(seats, 'A', 1)
    const value = pass()
    seats.configurePush('A', value)
    seats.disconnect('A')
    seats.remind()
    const [job] = seats.pushJobs()
    expect(job.start()).toBe(value.ticket)
    expect(job.start()).toBeUndefined()
    expect(job.finish(200)).toBe(true)
    expect(job.finish(410)).toBe(false)
    expect(seats.access('A').pushId).toBe(value.id)
    expect(seats.reminderStatus()[0]).toMatchObject({ push: 'sent', received: false })
    seats.remind()
    expect(job.finish(410)).toBe(false)
    const [retry] = seats.pushJobs()
    expect(retry.start()).toBe(value.ticket)
    expect(retry.finish(410)).toBe(true)
    expect(seats.access('A').pushId).toBeNull()
    seats.remind()
    expect(seats.pushJobs()).toEqual([])
  })
})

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
    expect(seats.disconnect('A')).toBe(true)
    expect(seats.disconnect('A')).toBe(false)
    expect(seats.disconnect('B')).toBe(false)
    expect(seats.receive('A', { action: 'release' }).kind).toBe('error')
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

describe('Erinnerungen an fehlende Restpunkte', () => {
  function reminderId(seats: LiveSeats, device: string) {
    const id = seats.access(device).reminder
    expect(id).toBeGreaterThan(0)
    return id!
  }

  it('erinnert nur bestätigte Plätze, auch bei Phasenhaken und vorübergehender Trennung', () => {
    const game = match()
    game.draft[2].done = true
    const seats = new LiveSeats(liveScore(game))
    approve(seats, 'A', 2)
    approve(seats, 'B', 0)
    seats.disconnect('B')
    const pending = request(seats, 'C', 1)
    expect(seats.reminderStatus().sort((a, b) => a.seat - b.seat)).toEqual([
      { seat: 0, id: null, received: false },
      { seat: 2, id: null, received: false },
    ])

    seats.remind()
    const firstId = reminderId(seats, 'A')
    const secondId = reminderId(seats, 'B')
    expect(seats.reminderStatus()).toHaveLength(2)
    expect(seats.access('C').reminder).toBeUndefined()
    expect(seats.access('Zuschauer').reminder).toBeUndefined()
    expect(seats.acknowledge('Zuschauer', firstId)).toBe(false)
    expect(seats.acknowledge('C', secondId)).toBe(false)
    seats.decide(pending, false)
    seats.remind()
    expect(seats.access('C').reminder).toBeUndefined()
    expect(seats.reminderStatus()).toHaveLength(2)
    expect(seats.acknowledge('B', reminderId(seats, 'B'))).toBe(true)
  })

  it('erlaubt nur der Spielleitung das Erinnern und quittiert jede eigene Nachricht genau einmal', () => {
    const seats = new LiveSeats(liveScore(match()))
    approve(seats, 'A', 2)
    approve(seats, 'B', 0)
    const draft = input(seats, 'A')
    for (const device of ['Zuschauer', 'A']) {
      expect(seats.receive(device, { action: 'remind' }).kind).toBe('error')
    }
    expect(seats.access('A').reminder).toBeUndefined()
    expect(seats.access('B').reminder).toBeUndefined()

    seats.remind()
    const a = reminderId(seats, 'A')
    const b = reminderId(seats, 'B')
    expect(seats.acknowledge('A', b)).toBe(false)
    expect(seats.acknowledge('A', a)).toBe(true)
    expect(seats.acknowledge('A', a)).toBe(false)
    expect(seats.reminderStatus()).toEqual(
      expect.arrayContaining([
        { seat: 2, id: a, received: true },
        { seat: 0, id: b, received: false },
      ]),
    )

    seats.remind()
    const next = reminderId(seats, 'A')
    expect(next).not.toBe(a)
    expect(reminderId(seats, 'B')).not.toBe(b)
    expect(seats.acknowledge('B', b)).toBe(false)
    expect(seats.reminderStatus()).toContainEqual({ seat: 2, id: next, received: false })
    expect(seats.access('A').version).toBe(draft.version)
    expect(seats.receive('A', draft)).toEqual({ kind: 'save', seat: 2, entry: points })
  })

  it('entfernt die Erinnerung bei erfassten Punkten einschließlich 0', () => {
    const game = match()
    const seats = new LiveSeats(liveScore(game))
    approve(seats, 'A', 0)
    approve(seats, 'B', 1)
    seats.remind()
    const id = reminderId(seats, 'A')
    game.draft[0] = { score: '0', done: true }
    game.draft[1].score = '15'
    seats.update(liveScore(game), false)
    expect(seats.acknowledge('A', id)).toBe(false)
    seats.remind()
    expect(seats.reminderStatus()).toEqual([])
    expect(seats.access('A').reminder).toBeUndefined()
    expect(seats.access('B').reminder).toBeUndefined()
  })

  it('überträgt Erinnerungen weder auf einen neu vergebenen Sitz noch in die Folgerunde', () => {
    const seats = new LiveSeats(liveScore(match([])))
    const assignment = approve(seats, 'A', 1)
    seats.remind()
    const old = reminderId(seats, 'A')
    seats.decide(assignment, false)
    expect(seats.acknowledge('A', old)).toBe(false)
    expect(seats.reminderStatus()).toEqual([])
    approve(seats, 'B', 1)
    expect(seats.access('B').reminder).toBeUndefined()
    seats.remind()
    const current = reminderId(seats, 'B')
    expect(seats.acknowledge('B', old)).toBe(false)
    seats.update(liveScore(match()), true)
    expect(seats.acknowledge('B', current)).toBe(false)
    expect(seats.access('B').reminder).toBeUndefined()
    expect(seats.reminderStatus()).toEqual([{ seat: 1, id: null, received: false }])
  })

  it('berücksichtigt beim Stechen nur aktive Sitze und endet mit der Partie', () => {
    const seats = new LiveSeats(liveScore(match()))
    approve(seats, 'A', 0)
    approve(seats, 'B', 2)
    seats.remind()
    const rounds = [first, [missed, out, laid]]
    seats.update(liveScore(match(rounds)), true)
    seats.remind()
    expect(seats.access('A').reminder).toBeUndefined()
    const id = reminderId(seats, 'B')
    expect(seats.reminderStatus()).toEqual([{ seat: 2, id, received: false }])
    seats.update(liveScore(match([...rounds, [{ done: false, points: 0 }, missed, out]])), true)
    seats.remind()
    expect(seats.reminderStatus()).toEqual([])
    expect(seats.access('B').reminder).toBeUndefined()
    expect(seats.acknowledge('B', id)).toBe(false)
  })

  it('akzeptiert Zugriffsdaten mit und ohne Erinnerung und prüft die Kennung', () => {
    const board = liveScore(match())
    const seats = new LiveSeats(board)
    approve(seats, 'A', 0)
    expect(isPlayerAccess(seats.access('A'), board)).toBe(true)
    seats.remind()
    const access = seats.access('A')
    expect(isPlayerAccess(access, board)).toBe(true)
    for (const reminder of [null, 0, -1, 0.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1, '1', true]) {
      expect(isPlayerAccess({ ...access, reminder }, board)).toBe(false)
    }
  })

  it('erkennt widersprüchliche Sitzlisten und Speicherbestätigungen ohne Freigabe', () => {
    const board = liveScore(match())
    const seats = new LiveSeats(board)
    request(seats, 'A', 1)
    const pending = seats.access('A')
    expect(isPlayerAccess(pending, board)).toBe(true)
    expect(isPlayerAccess({ ...pending, taken: [1, 1] }, board)).toBe(false)
    expect(isPlayerAccess({ ...pending, saved: true }, board)).toBe(false)
    expect(isPlayerAccess({ ...pending, version: 3 }, board)).toBe(false)
    expect(isPlayerAccess({ ...pending, assignment: { ...pending.assignment, id: 0 } }, board)).toBe(false)
  })
})
