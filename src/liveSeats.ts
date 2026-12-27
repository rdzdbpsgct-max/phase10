import { entryError, type PlayerEntry } from './liveEntry'
import type { LiveScore } from './liveScore'

// Die Gerätekennung bleibt im Transport. Nur die Vergleichsnummer ist sichtbar.
export type Assignment = { id: number; seat: number; code: string; approved: boolean }
export type ReminderStatus = { seat: number; id: number | null; received: boolean }
export type PlayerAccess = {
  assignment: Assignment | null
  reminder?: number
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
  const { assignment, taken, version, saved, error, reminder } = value as PlayerAccess
  const validSeat = (s: number) => Number.isInteger(s) && s >= 0 && s < score.rows.length
  return (
    Array.isArray(taken) &&
    taken.every(validSeat) &&
    Number.isSafeInteger(version) &&
    version >= 0 &&
    typeof saved === 'boolean' &&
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
  private reminders = new Map<string, { id: number; received: boolean }>()
  private sequence = 0

  constructor(private score: LiveScore) {}

  update(next: LiveScore, historyChanged: boolean) {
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
      if (!needsPoints(next, a.seat)) this.reminders.delete(device)
      if (
        !a.approved &&
        (next.winner !== null || !next.rows.some((row) => row.index === a.seat && row.active))
      )
        this.assignments.delete(device)
    }
  }

  list() {
    return [...this.assignments.values()]
  }
  reminderStatus(): ReminderStatus[] {
    const pending: ReminderStatus[] = []
    for (const [device, { seat, approved }] of this.assignments) {
      if (!approved || !needsPoints(this.score, seat)) continue
      const current = this.reminders.get(device)
      pending.push({ seat, id: current?.id ?? null, received: current?.received ?? false })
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
  access(device: string): PlayerAccess {
    const assignment = this.assignments.get(device) ?? null
    return {
      assignment,
      reminder: this.reminders.get(device)?.id,
      taken: this.list().map((a) => a.seat),
      version: assignment?.approved ? (this.versions.get(assignment.seat) ?? 0) : 0,
      saved: false,
      error: null,
    }
  }
  disconnect(device: string) {
    if (!this.assignments.get(device)?.approved) this.assignments.delete(device)
  }

  // Diese Funktion ist nur über den Spieltisch erreichbar.
  decide(id: number, allow: boolean) {
    for (const [device, a] of this.assignments) {
      if (a.id !== id) continue
      if (allow && !a.approved && this.score.winner === null) {
        this.assignments.set(device, { ...a, approved: true })
        this.versions.set(a.seat, ++this.sequence)
      } else if (!allow) {
        this.reminders.delete(device)
        this.assignments.delete(device)
      }
      return device
    }
  }

  receive(device: string, input: unknown): Response {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return invalid
    const keys = Object.keys(input).length
    const request = input as PlayerRequest
    const assigned = this.assignments.get(device)
    if (request.action === 'release' && keys === 1) {
      this.reminders.delete(device)
      this.assignments.delete(device)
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
