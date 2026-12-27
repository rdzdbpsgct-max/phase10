import { evaluate, type Game } from './game'

const list = new Intl.ListFormat('de')

export function recap(game: Game) {
  const { players, rounds, rules } = game
  if (!rounds.length) return null

  // Dieselbe Wertung wie am Spieltisch, auch nach Korrekturen und im Stechen.
  const boards = rounds.map((_, i) => evaluate({ ...game, rounds: rounds.slice(0, i + 1) }))
  const final = boards.at(-1)!
  const tie = boards.find((board) => board.tiebreak)
  const playedTie = !!tie && final.winner !== null
  const regular = playedTie ? rounds.slice(0, -1) : rounds
  const runners = final.standings
    .map(({ index, rank, wins }) => {
      let streak = 0
      let longest = 0
      for (const round of regular) {
        streak = round[index].done ? streak + 1 : 0
        longest = Math.max(longest, streak)
      }
      return {
        index,
        rank,
        name: players[index],
        wins,
        longest,
        ranks: boards.map((board) => board.standings[index].rank),
      }
    })
    .sort((a, b) => a.rank - b.rank)

  const leaders = runners.filter((runner) => runner.rank === 1)
  const lead = final.standings[runners[0].index]
  const second = final.standings[runners[1].index]
  const phases = lead.completed - second.completed
  const margin =
    rules.mode === 'classic' && phases > 0
      ? phases === 1
        ? 'einer Phase'
        : phases + ' Phasen'
      : second.points - lead.points + ' Punkten'

  let headline: string
  let detail = regular.length === 1 ? 'Eine Runde gespielt' : regular.length + ' Runden gespielt'
  if (tie) {
    const names = list.format(tie.active.map((seat) => players[seat]))
    headline = playedTie ? players[final.winner!] + ' gewinnt im Stechen.' : 'Das Stechen entscheidet.'
    detail =
      names +
      ' ' +
      (playedTie ? 'lagen' : 'liegen') +
      ' mit je ' +
      tie.standings[tie.active[0]].points +
      ' Punkten gleichauf.'
  } else if (leaders.length > 1) {
    headline = list.format(leaders.map((p) => p.name)) + ' teilen sich Platz 1.'
    detail += ' · Je ' + lead.points + ' Punkte'
  } else {
    const verb = final.winner === null ? ' führt' : ' gewinnt'
    headline = players[lead.index] + verb + ' mit ' + margin + ' Vorsprung.'
  }

  let jump = 0
  let climb = ''
  for (let i = 1; i < regular.length; i++) {
    for (const { name, ranks } of runners) {
      const gain = ranks[i - 1] - ranks[i]
      if (gain <= jump) continue
      jump = gain
      climb =
        name +
        ' kletterte in Runde ' +
        (i + 1) +
        ' von Platz ' +
        ranks[i - 1] +
        ' auf Platz ' +
        ranks[i] +
        '.'
    }
  }
  const longest = runners.reduce((best, runner) => Math.max(best, runner.longest), 0)
  const record = runners.filter((runner) => runner.longest === longest)
  const streak =
    longest < 2
      ? ''
      : list.format(record.map((p) => p.name)) +
        (record.length === 1 ? ' schaffte ' : ' schafften je ') +
        longest +
        ' Phasen in Folge.'

  const peak = regular.map((round) => round.filter((entry) => entry.done).length)
  const count = peak.reduce((best, n) => Math.max(best, n), 0)
  const bestRound = peak.indexOf(count)
  const together =
    count === 1
      ? players[regular[bestRound].findIndex((entry) => entry.done)] +
        ' war in Runde ' +
        (bestRound + 1) +
        ' zuerst alle Karten los.'
      : 'In Runde ' +
        (bestRound + 1) +
        ' haben ' +
        (count === players.length ? 'alle' : count + ' von ' + players.length) +
        ' ihre Phase ausgelegt.'

  return { headline, detail, runners, playedTie, climb, streak, together }
}

export type Race = NonNullable<ReturnType<typeof recap>>
