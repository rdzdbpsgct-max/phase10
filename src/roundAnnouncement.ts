import type { LiveScore } from './liveScore'
import { deal } from './tableOrder'

const names = new Intl.ListFormat('de')

export function roundAnnouncement(score: LiveScore, lastWinner?: string): string {
  const { rows, round, tiebreak, winner } = score
  // Am Spielende bezeichnet round die letzte gewertete Runde, sonst die nächste.
  if (winner !== null) {
    const champion = rows.find((row) => row.index === winner)!.name
    if (lastWinner === champion) return champion + ' gewinnt Runde ' + round + ' und damit die Partie.'
    const result = lastWinner ? lastWinner + ' gewinnt Runde ' + round + '. ' : ''
    return result + champion + ' gewinnt die Partie.'
  }

  const { dealer, first } = deal(rows)
  const lines: string[] = []
  if (round > 1) {
    const leaders = rows.filter((row) => row.active && row.rank === 1).map((row) => row.name)
    if (lastWinner && leaders.length === 1 && leaders[0] === lastWinner) {
      lines.push(lastWinner + ' gewinnt Runde ' + (round - 1) + ' und liegt in Führung.')
    } else {
      if (lastWinner) lines.push(lastWinner + ' gewinnt Runde ' + (round - 1) + '.')
      lines.push(
        leaders.length === 1
          ? leaders[0] + ' liegt in Führung.'
          : names.format(leaders) + ' teilen sich Platz eins.',
      )
    }
  }
  lines.push('Runde ' + round + (tiebreak ? ' ist das Stechen.' : '.'))
  lines.push(dealer.name + ' gibt jedem zehn Karten.', first.name + ' beginnt.')
  return lines.join(' ')
}
