import { useEffect, useRef, useState } from 'react'
import { key, load, type Data } from './store'

type Problem = 'unreadable' | 'unsaved' | 'conflict'
type Write = 'edit' | 'add' | 'replace'

export const storageMessages: Record<Problem, string> = {
  unreadable:
    'Der lokale Spielstand lässt sich nicht lesen. Neue Eingaben bleiben bis zum Schließen in diesem Fenster. Sichere sie als Datei.',
  unsaved:
    'Der Browser konnte deine Änderungen nicht speichern. Sichere sie vor dem Schließen als Datei oder versuche es erneut.',
  conflict:
    'Ein anderer Tab hat den Spielstand geändert. Deine Eingaben bleiben nur hier. Exportiere sie vor dem Neuladen.',
}

export function useArchive() {
  const [snapshot, setSnapshot] = useState<{ data: Data; raw?: string | null }>(load)
  const [problem, setProblem] = useState<Problem | null>(snapshot.raw === undefined ? 'unreadable' : null)
  const [stamp, setStamp] = useState(0)
  const saved = useRef(snapshot.raw)
  const dirty = useRef(false)

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key !== key && event.key !== null) return
      const next = load()
      if (next.problem) {
        saved.current = undefined
        setProblem('unreadable')
      } else if (next.raw !== saved.current) {
        if (dirty.current) {
          setProblem('conflict')
          return
        }
        saved.current = next.raw
        setSnapshot(next)
        setProblem(null)
        setStamp((v) => v + 1)
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  // Entwürfe dürfen im Arbeitsspeicher weiterlaufen. Einen Import erst nach dem Schreiben anzeigen.
  function change(next: Data, mode: Write = 'edit'): string | null {
    if (mode === 'edit') {
      dirty.current = true
      setSnapshot((previous) => ({ ...previous, data: next }))
    }
    try {
      if (saved.current === undefined && mode !== 'replace')
        return 'Der vorhandene Spielstand lässt sich nicht lesen.'
      if (
        problem === 'conflict' ||
        (saved.current !== undefined && localStorage.getItem(key) !== saved.current)
      ) {
        setProblem('conflict')
        return 'Der Spielstand hat sich geändert. Sichere deine Eingaben und lade die Seite neu.'
      }
      const raw = JSON.stringify(next)
      localStorage.setItem(key, raw)
      saved.current = raw
      dirty.current = false
      setSnapshot({ data: next, raw })
      setProblem(null)
      if (mode === 'replace') setStamp((v) => v + 1)
      return null
    } catch {
      if (mode === 'edit') setProblem('unsaved')
      return 'Speichern fehlgeschlagen. Prüfe den freien Speicher und die Browser-Einstellungen. Deine Partien sind unverändert.'
    }
  }

  return { data: snapshot.data, problem, change, stamp }
}
