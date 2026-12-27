import type { LiveRow, LiveScore } from './liveScore'
import {
  defaults,
  pauseFor,
  type AnnouncementContent,
  type AnnouncementKey,
  type SpeechSettings,
} from './speechSettings'
import { deal } from './tableOrder'

const names = new Intl.ListFormat('de')

function result(score: LiveScore, lastWinner: string | undefined, content: AnnouncementContent) {
  const { rows, round, winner } = score
  const lines: string[] = []
  const roundWinner = content.winner ? lastWinner : undefined
  const completed = winner === null ? round - 1 : round
  if (roundWinner) lines.push(roundWinner + ' gewinnt Runde ' + completed + '.')

  if (winner !== null && content.standings !== 'off') {
    const champion = rows.find((row) => row.index === winner)!.name
    if (roundWinner === champion) return [champion + ' gewinnt Runde ' + round + ' und damit die Partie.']
    lines.push(champion + ' gewinnt die Partie.')
  } else if (content.standings === 'leaders') {
    const leaders = rows.filter((row) => row.active && row.rank === 1).map((row) => row.name)
    if (leaders.length === 1 && roundWinner === leaders[0]) {
      return [roundWinner + ' gewinnt Runde ' + completed + ' und liegt in Führung.']
    }
    lines.push(
      leaders.length === 1
        ? leaders[0] + ' liegt in Führung.'
        : names.format(leaders) + ' teilen sich Platz eins.',
    )
  }
  return lines
}

function phaseText(row: LiveRow, finished: boolean) {
  if (!finished && row.active) return 'Phase ' + row.phase
  if (row.completed === 0) return 'keine Phase geschafft'
  return row.completed === 1 ? 'eine Phase geschafft' : row.completed + ' Phasen geschafft'
}

export function roundAnnouncement(
  score: LiveScore,
  lastWinner?: string,
  content: AnnouncementContent = defaults.content,
  introduceTurn = true,
): string {
  const { rows, round, tiebreak, winner } = score
  const finished = winner !== null
  const lines: string[] = []
  if (round > 1 || finished) {
    lines.push(...result(score, lastWinner, content))
    if (content.standings === 'all' || content.points || content.phases) {
      // Die Reihenfolge und geteilte Plätze kommen aus der bestätigten Wertung.
      for (const [index, row] of rows.entries()) {
        const parts = []
        if (content.standings === 'all') {
          const tied = row.rank === rows[index - 1]?.rank
          parts.push((tied ? 'Ebenfalls auf Platz ' : 'Platz ') + row.rank)
        }
        parts.push(row.name)
        if (content.points) parts.push(row.points + ' Punkte')
        if (content.phases) parts.push(phaseText(row, finished))
        lines.push(parts.join(', ') + '.')
      }
    }
  }

  if (!finished && (content.dealer || content.first)) {
    const { dealer, first } = deal(rows)
    if (introduceTurn) lines.push('Runde ' + round + (tiebreak ? ' ist das Stechen.' : '.'))
    if (content.dealer) lines.push(dealer.name + ' gibt jedem zehn Karten.')
    if (content.first) lines.push(first.name + ' beginnt.')
  }
  return lines.join(' ')
}

export type SpeechPart = { text: string; pause: number }

function applicable(key: AnnouncementKey, score: LiveScore, lastWinner: string | undefined) {
  if (key === 'dealer' || key === 'first') return score.winner === null
  if (score.round === 1 && score.winner === null) return false
  return key !== 'winner' || !!lastWinner
}

export function announcementPlan(
  score: LiveScore,
  lastWinner: string | undefined,
  settings: SpeechSettings,
): SpeechPart[] {
  const { content, order } = settings
  const keys = order.filter(
    (key) => content[key] && content[key] !== 'off' && applicable(key, score, lastWinner),
  )
  const plan: SpeechPart[] = []
  let introduceTurn = true
  const empty: AnnouncementContent = {
    winner: false,
    standings: 'off',
    points: false,
    phases: false,
    dealer: false,
    first: false,
  }
  let group = { ...empty }
  for (const [i, key] of keys.entries()) {
    if (key === 'standings') group.standings = content.standings
    else group[key] = true
    const next = keys[i + 1]
    const pause = next ? pauseFor(settings, key) : 0
    // Nur benachbarte Inhalte in der üblichen Reihenfolge lassen sich zu einem Satz verbinden.
    if (next && !pause && defaults.order.indexOf(key) < defaults.order.indexOf(next)) continue
    const text = roundAnnouncement(score, lastWinner, group, introduceTurn)
    if (group.dealer || group.first) introduceTurn = false
    group = { ...empty }
    // Auch nach einer Umsortierung ohne Pause bleibt die Wiedergabe flüssig.
    const previous = plan.at(-1)
    if (previous?.pause === 0) {
      previous.text += ' ' + text
      previous.pause = pause
    } else plan.push({ text, pause })
  }
  return plan
}
