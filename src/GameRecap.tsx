import { useEffect, useMemo, useRef, useState } from 'react'
import { Crown, Flame, Layers, TrendingUp } from 'lucide-react'
import type { Game } from './game'
import { recap, type Race } from './recap'
import './recap.css'

const rowHeight = 48
const y = (rank: number) => rowHeight * (rank - 0.5)

function RaceChart({ race, game }: { race: Race; game: Game }) {
  const { runners, playedTie } = race
  const [picked, pick] = useState<number | null>(null)
  const selected = runners.find((runner) => runner.index === picked)
  const plot = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(200)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(plot.current!)
    return () => observer.disconnect()
  }, [])

  const height = runners.length * rowHeight
  const rounds = game.rounds.length
  const steps = Math.max(2, rounds)
  const start = 25 + String(runners.length).length * 5
  const span = Math.max(1, width - start - 22)
  const x = (step: number) => start + (span * step) / (steps - 1)
  const labels = Math.min(steps, Math.max(2, Math.floor(span / 28) + 1))
  const ticks = Array.from({ length: labels }, (_, i) => Math.round((i * (steps - 1)) / (labels - 1)))
  const faces = 'faces' in game && Array.isArray(game.faces) ? game.faces : []
  const colors = new Map<number, number>()
  for (const { index } of runners) {
    let color = faces[index] ?? index % 8
    while (colors.size < 8 && [...colors.values()].includes(color)) color = (color + 1) % 8
    colors.set(index, color)
  }

  function line(runner: Race['runners'][number]) {
    const { ranks, index } = runner
    const points = ranks.map((rank, i) => ({ x: x(rounds === 1 ? 1 : i), y: y(rank) }))
    const path = rounds === 1 ? [{ x: start, y: height / 2 }, ...points] : [...points]
    // Bei geteilten Plätzen treffen sich die Linien. Erst danach zu den Namen auffächern.
    path.push({ x: width, y: y(runners.indexOf(runner) + 1) })
    let d = 'M' + path[0].x + ' ' + path[0].y
    for (let i = 1; i < path.length; i++) {
      const prev = path[i - 1]
      const next = path[i]
      const mid = (prev.x + next.x) / 2
      d += ' C' + mid + ' ' + prev.y + ' ' + mid + ' ' + next.y + ' ' + next.x + ' ' + next.y
    }
    return (
      <g key={index} data-color={colors.get(index)} opacity={!selected || selected === runner ? 1 : 0.2}>
        <path d={d} stroke="var(--panel)" strokeWidth="7" />
        <path d={d} stroke="var(--track)" strokeWidth={selected === runner ? 4 : 3} />
        {points.map((point, i) =>
          span / (steps - 1) > 13 || ticks.includes(i) ? (
            <circle
              key={i}
              cx={point.x}
              cy={point.y}
              r="4.6"
              stroke="var(--panel)"
              strokeWidth="1.8"
              fill="var(--track)"
            />
          ) : null,
        )}
      </g>
    )
  }

  const best = selected?.ranks.reduce((a, b) => Math.min(a, b))
  const firstBest = selected && best ? selected.ranks.indexOf(best) + 1 : 0
  return (
    <figure className="recap-race">
      <figcaption>Platz nach jeder Runde</figcaption>
      <div className="recap-chart">
        <div ref={plot}>
          <svg width="100%" height={height} fill="none" aria-hidden="true">
            {runners.map((_, pos) => (
              <g key={pos}>
                <text x="0" y={y(pos + 1) + 5}>
                  {pos + 1}.
                </text>
                <line
                  x1={start}
                  y1={y(pos + 1)}
                  x2={width}
                  y2={y(pos + 1)}
                  stroke="var(--line)"
                  strokeDasharray="3 4"
                />
              </g>
            ))}
            {runners.filter((runner) => runner !== selected).map(line)}
            {selected && line(selected)}
            {rounds === 1 && <circle cx={start} cy={height / 2} r="5" fill="var(--text)" />}
          </svg>
        </div>
        <div className="recap-names">
          {runners.map(({ index, name, rank, ranks }) => (
            <button
              type="button"
              key={index}
              data-color={colors.get(index)}
              aria-pressed={picked === index}
              onClick={() => pick(picked === index ? null : index)}
              title={name}
            >
              <b>{rank}.</b>
              <span>{name}</span>
              <span className="sr-only">Plätze nach jeder Runde, {ranks.join(', ')}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="recap-axis" aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick} style={{ left: x(tick) }}>
            {rounds === 1 && tick === 0
              ? 'Start'
              : playedTie && tick === steps - 1
                ? 'S'
                : rounds === 1
                  ? 1
                  : tick + 1}
          </span>
        ))}
        {playedTie && <span className="recap-tie">S = Stechen</span>}
      </div>
      <small aria-live="polite">
        {selected ? (
          <>
            <strong>{selected.name}</strong> · Bestes Ergebnis auf Platz {best}{' '}
            {playedTie && firstBest === rounds ? 'im Stechen' : 'nach Runde ' + firstBest}
          </>
        ) : (
          'Tippe auf einen Namen, um die Linie hervorzuheben.'
        )}
      </small>
    </figure>
  )
}

export function GameRecap({ game }: { game: Game }) {
  const race = useMemo(() => recap(game), [game])
  if (!race) return null
  return (
    <div className="game-recap">
      <div className="recap-lead">
        <Crown aria-hidden="true" size={26} />
        <div>
          <strong>{race.headline}</strong>
          <small>{race.detail}</small>
        </div>
      </div>
      <RaceChart race={race} game={game} />
      <ul className="recap-highlights">
        {race.climb && (
          <li>
            <TrendingUp aria-hidden="true" />
            {race.climb}
          </li>
        )}
        {race.streak && (
          <li>
            <Flame aria-hidden="true" />
            {race.streak}
          </li>
        )}
        <li>
          <Layers aria-hidden="true" />
          {race.together}
        </li>
      </ul>
    </div>
  )
}
