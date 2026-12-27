import type { LiveScore } from './liveScore'

export type PlayerEntry = { score: number | null; done: boolean }

export function entryError(board: LiveScore, seat: number, entry: unknown): string | null {
  if (board.winner !== null) return 'Die Partie ist bereits beendet.'

  // Die Rangfolge kann sich ändern. Der zugewiesene Sitz bleibt derselbe.
  const player = board.rows.find((row) => row.index === seat)
  if (!player) return 'Dein Platz gehört nicht zu dieser Partie.'
  if (!player.active) {
    return board.tiebreak ? 'Du spielst im Stechen nicht mit.' : 'Du spielst in dieser Runde nicht mit.'
  }

  if (
    !entry ||
    typeof entry !== 'object' ||
    Array.isArray(entry) ||
    Reflect.ownKeys(entry).length !== 2 ||
    !Object.hasOwn(entry, 'score') ||
    !Object.hasOwn(entry, 'done')
  ) {
    return 'Die Eingabe muss genau die Restpunkte und den Phasenstatus enthalten.'
  }
  const { score, done } = entry as Record<string, unknown>
  if (typeof done !== 'boolean') return 'Der Phasenstatus ist ungültig.'
  if (score === null) return null
  if (typeof score !== 'number' || !Number.isInteger(score) || score < 0 || score > 250 || score % 5 !== 0) {
    return 'Gib 0 bis 250 Punkte in 5er-Schritten ein.'
  }
  if (score === 0) {
    if (!done) return 'Für 0 Punkte musst du deine Phase ausgelegt haben.'
    if (board.rows.some((row) => row.active && row.index !== seat && row.score === 0)) {
      return 'Ein anderer Spieler hat bereits 0 Punkte. Nur eine Person kann die Runde gewinnen.'
    }
  }
  return null
}
