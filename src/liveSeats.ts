import { entryError, type PlayerEntry } from './liveEntry'
import type { LiveScore } from './liveScore'
import { isPushPass, pushIdPattern, type PushPass } from './pushPhone'

// Die Gerätekennung bleibt im Transport. Nur die Vergleichsnummer ist sichtbar.
export type Assignment = { id: number; seat: number; code: string; approved: boolean }
type TestResult = 'pending' | 'sent' | 'failed' | 'limited'
// Diese Anzeige bleibt auf dem Gerät der Spielleitung. Ein abgelaufenes
// Abo lässt sich hier von einem noch nie angemeldeten Platz unterscheiden.
export type HostSeat = Assignment & {
  push: 'active' | 'off' | 'expired' | 'legacy'
  test?: TestResult
}
type Delivery = 'ready' | 'pending' | 'sent' | 'failed'
export type ReminderStatus = { seat: number; id: number | null; received: boolean; push?: Delivery }
export type PlayerAccess = {
  assignment: Assignment | null
  reminder?: number
  pushId?: string | null
  taken: number[]
  version: number
  saved: boolean
  error: string | null
}
export type PlayerRequest =
  | { action: 'request'; seat: number }
  | { action: 'release' }
  | { action: 'entry'; version: number; entry: PlayerEntry }

export function isPlayerAccess(value: unknown, score: LiveScore): value is PlayerAccess {
  if (!value || typeof value !== 'object') return false
  const { assignment, taken, version, saved, error, reminder, pushId } = value as PlayerAccess
  const validSeat = (s: number) => Number.isInteger(s) && s >= 0 && s < score.rows.length
  return (
    Array.isArray(taken) &&
    taken.length <= score.rows.length &&
    taken.every(validSeat) &&
    new Set(taken).size === taken.length &&
    Number.isSafeInteger(version) &&
    version >= 0 &&
    typeof saved === 'boolean' &&
    (assignment?.approved === true || (!saved && version === 0)) &&
    (pushId === undefined ||
      pushId === null ||
      (typeof pushId === 'string' && pushIdPattern.test(pushId) && assignment?.approved === true)) &&
    (error === null || (typeof error === 'string' && error.length <= 200)) &&
    (reminder === undefined ||
      (Number.isSafeInteger(reminder) &&
        reminder > 0 &&
        assignment?.approved === true &&
        needsPoints(score, assignment.seat))) &&
    (assignment === null ||
      (!!assignment &&
        typeof assignment === 'object' &&
        validSeat(assignment.seat) &&
        taken.includes(assignment.seat) &&
        typeof assignment.approved === 'boolean' &&
        Number.isSafeInteger(assignment.id) &&
        assignment.id > 0 &&
        typeof assignment.code === 'string' &&
        /^\d{4}$/.test(assignment.code)))
  )
}

type Response =
  | { kind: 'changed' }
  | { kind: 'error'; error: string }
  | { kind: 'save'; seat: number; entry: PlayerEntry }
const invalid: Response = { kind: 'error', error: 'Diese Eingabe ist nicht erlaubt.' }

function needsPoints(score: LiveScore, seat: number) {
  return (
    score.winner === null && score.rows.some((row) => row.index === seat && row.active && row.score === null)
  )
}

export class LiveSeats {
  private assignments = new Map<string, Assignment>()
  private versions = new Map<number, number>()
  private reminders = new Map<string, { id: number; received: boolean; push?: Delivery }>()
  private passes = new Map<string, PushPass | null>()
  private tests = new WeakMap<PushPass, { result: TestResult; until: number }>()
  private sequence = 0

  constructor(private score: LiveScore) {}

  update(next: LiveScore, historyChanged: boolean) {
    if (next.winner !== null) this.passes.clear()
    if (historyChanged || this.score.round !== next.round) this.reminders.clear()
    const previous = new Map(this.score.rows.map((row) => [row.index, row]))
    for (const row of next.rows) {
      const old = previous.get(row.index)
      if (
        historyChanged ||
        this.score.round !== next.round ||
        old?.score !== row.score ||
        old.done !== row.done ||
        old.active !== row.active ||
        row.name !== old.name
      ) {
        this.versions.set(row.index, ++this.sequence)
      }
    }
    this.score = next
    for (const [device, a] of this.assignments) {
      const row = next.rows.find((row) => row.index === a.seat)
      // Ein Wechsel der Person am selben Sitz erfordert eine neue Freigabe.
      if (
        !row ||
        row.name !== previous.get(a.seat)?.name ||
        (!a.approved && (next.winner !== null || !row.active))
      ) {
        this.release(device)
      } else if (!needsPoints(next, a.seat)) this.reminders.delete(device)
    }
  }

  list() {
    return [...this.assignments.values()]
  }
  hostSeats(): HostSeat[] {
    return Array.from(this.assignments, ([device, assignment]) => {
      const pass = this.pass(device)
      const test = pass && this.tests.get(pass)
      if (pass && test && test.until <= Date.now()) this.tests.delete(pass)
      return {
        ...assignment,
        push: pass ? (pass.canTest ? 'active' : 'legacy') : this.passes.has(device) ? 'expired' : 'off',
        test: pass ? this.tests.get(pass)?.result : undefined,
      }
    })
  }
  // Auch ohne neue Eingabe soll sich die Anzeige nach Ablauf aktualisieren.
  nextPushChange() {
    let next = Infinity
    for (const pass of this.passes.values()) {
      if (!pass) continue
      next = Math.min(next, pass.expires)
      const test = this.tests.get(pass)
      if (test) next = Math.min(next, test.until)
    }
    return next
  }
  expiringDevices() {
    const now = Date.now()
    return new Set(
      [...this.passes].filter(([, pass]) => pass && pass.expires <= now).map(([device]) => device),
    )
  }
  // An die konkrete Freigabe und das aktuelle Abo gebunden, unabhängig
  // von Platzierung, Rundeneintrag und offenen Punkte-Erinnerungen.
  startTest(id: number) {
    for (const [device, seat] of this.assignments) {
      if (seat.id !== id || !seat.approved) continue
      const pass = this.pass(device)
      if (!pass?.canTest || (this.tests.get(pass)?.until ?? 0) > Date.now()) return
      const test = { result: 'pending' as TestResult, until: Infinity }
      this.tests.set(pass, test)
      return {
        ticket: pass.ticket,
        finish: (status: number) => {
          if (this.pass(device) !== pass || this.tests.get(pass) !== test || test.result !== 'pending')
            return false
          if (status === 410) this.expirePass(device)
          test.result = status === 200 ? 'sent' : status === 429 ? 'limited' : 'failed'
          test.until = Date.now() + 5000
          return true
        },
      }
    }
  }
  reminderStatus(): ReminderStatus[] {
    const pending: ReminderStatus[] = []
    for (const [device, { seat, approved }] of this.assignments) {
      if (!approved || !needsPoints(this.score, seat)) continue
      const current = this.reminders.get(device)
      const pass = this.pass(device)
      const push = current?.push ?? (pass ? 'ready' : undefined)
      pending.push({ seat, id: current?.id ?? null, received: current?.received ?? false, push })
    }
    return pending
  }
  // Nur am Spieltisch auslösbar. Die Sitzversion bleibt erhalten, damit noch
  // nicht gesendete Eingaben auf dem Handy beim Erinnern nicht verloren gehen.
  remind() {
    for (const [device, { seat, approved }] of this.assignments) {
      if (approved && needsPoints(this.score, seat))
        this.reminders.set(device, { id: ++this.sequence, received: false })
    }
  }
  acknowledge(device: string, id: number) {
    const current = this.reminders.get(device)
    if (!current || current.id !== id || current.received) return false
    current.received = true
    return true
  }
  private expirePass(device: string) {
    this.passes.set(device, null)
    // Eine parallele Testnachricht oder der Ablauf kann den Versand
    // beenden, bevor die Antwort auf die Erinnerung eintrifft.
    const reminder = this.reminders.get(device)
    if (reminder?.push === 'pending') reminder.push = 'failed'
  }
  private pass(device: string) {
    const pass = this.passes.get(device)
    if (pass && pass.expires <= Date.now()) this.expirePass(device)
    return this.passes.get(device)
  }
  configurePush(device: string, value: unknown) {
    if (!this.assignments.get(device)?.approved || this.score.winner !== null) return false
    if (value === null) this.passes.delete(device)
    else if (isPushPass(value)) this.passes.set(device, value)
    else return false
    const reminder = this.reminders.get(device)
    if (reminder) delete reminder.push
    return true
  }
  // Nach der Wartezeit müssen Sitz, Eintrag und Abo noch zur selben
  // Erinnerung gehören. Ein Rundenwechsel macht laufende Aufträge ungültig.
  pushJobs() {
    return [...this.reminders].flatMap(([device, reminder]) => {
      const pass = this.pass(device)
      if (!pass || reminder.received || reminder.push) return []
      const current = () => this.reminders.get(device) === reminder && this.pass(device) === pass
      return [
        {
          start: () => {
            if (!current() || reminder.received || reminder.push) return
            reminder.push = 'pending'
            return pass.ticket
          },
          finish: (status: number) => {
            if (!current() || reminder.push !== 'pending') return false
            reminder.push = status === 200 ? 'sent' : 'failed'
            if (status === 410) this.expirePass(device)
            return true
          },
        },
      ]
    })
  }
  access(device: string): PlayerAccess {
    const assignment = this.assignments.get(device) ?? null
    return {
      assignment,
      pushId: this.pass(device)?.id ?? null,
      reminder: this.reminders.get(device)?.id,
      taken: this.list().map((a) => a.seat),
      version: assignment?.approved ? (this.versions.get(assignment.seat) ?? 0) : 0,
      saved: false,
      error: null,
    }
  }
  private release(device: string) {
    this.passes.delete(device)
    this.reminders.delete(device)
    return this.assignments.delete(device)
  }
  disconnect(device: string) {
    return !this.assignments.get(device)?.approved && this.release(device)
  }

  // Diese Funktion ist nur über den Spieltisch erreichbar.
  decide(id: number, allow: boolean) {
    for (const [device, a] of this.assignments) {
      if (a.id !== id) continue
      if (allow && !a.approved && this.score.winner === null) {
        this.assignments.set(device, { ...a, approved: true })
        this.versions.set(a.seat, ++this.sequence)
      } else if (!allow) {
        this.release(device)
      }
      return device
    }
  }

  receive(device: string, input: unknown): Response {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return invalid
    const keys = Object.keys(input).length
    const request = input as PlayerRequest
    const assigned = this.assignments.get(device)
    if (request.action === 'release' && keys === 1 && assigned) {
      this.release(device)
      return { kind: 'changed' }
    }
    if (request.action === 'request' && keys === 2 && !assigned) {
      const seat = request.seat
      if (this.score.winner !== null || !this.score.rows.some((row) => row.index === seat && row.active))
        return invalid
      if (this.list().some((a) => a.seat === seat))
        return { kind: 'error', error: 'Dieser Platz ist bereits vergeben.' }
      let number = crypto.getRandomValues(new Uint32Array(1))[0] % 9000
      while (this.list().some((a) => !a.approved && a.code === String(1000 + number)))
        number = (number + 1) % 9000
      const code = String(1000 + number)
      this.assignments.set(device, { id: ++this.sequence, seat, code, approved: false })
      return { kind: 'changed' }
    }
    // Ein Eintrag enthält keine Spieler-ID. Nur die bestätigte Verbindung bestimmt den Sitz.
    if (request.action !== 'entry' || keys !== 3 || !assigned?.approved) return invalid
    const { seat } = assigned
    if (!Number.isSafeInteger(request.version) || request.version !== this.versions.get(seat))
      return { kind: 'error', error: 'Der Spielstand hat sich geändert. Prüfe deinen Eintrag erneut.' }
    const error = entryError(this.score, seat, request.entry)
    if (error) return { kind: 'error', error }
    this.versions.set(seat, ++this.sequence)
    return { kind: 'save', seat, entry: request.entry }
  }
}
