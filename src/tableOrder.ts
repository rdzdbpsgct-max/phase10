import type { LiveRow } from './liveScore'

// LiveRow[] ist nach Platzierung sortiert. Die Sitznummern bleiben auch im Stechen stabil.
export function clockwise(rows: LiveRow[], after: number) {
  const seats = rows.filter((row) => row.active).sort((a, b) => a.index - b.index)
  const next = seats.findIndex((row) => row.index > after)
  return next < 0 ? seats : [...seats.slice(next), ...seats.slice(0, next)]
}

export function deal(rows: LiveRow[]) {
  const dealer = rows.find((row) => row.dealer)!
  return { dealer, first: clockwise(rows, dealer.index)[0] }
}

export function nextMissing(rows: LiveRow[], after: number, unresolved: Set<number>) {
  return clockwise(rows, after).find((row) => row.index !== after && unresolved.has(row.index))
}
