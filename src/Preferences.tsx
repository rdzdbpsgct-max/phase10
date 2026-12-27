import { useEffect, useRef, useState } from 'react'
import { ChevronRight, Download, Plus, Upload, Volume2 } from 'lucide-react'
import { decode, download, maxBackupBytes, type Data } from './store'
import { JoinLink } from './JoinLink'
import { Footer, Modal } from './ui'

export function Preferences({
  data,
  configureSpeech,
  close,
  change,
  restore,
  canAdd,
}: {
  data: Data
  configureSpeech: () => void
  close: () => void
  change: (data: Data) => void
  restore: (data: Data, mode: 'add' | 'replace') => string | null
  canAdd: boolean
}) {
  const [backup, setBackup] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  const request = useRef(0)
  const input = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (backup) heading.current?.focus()
  }, [backup])

  async function read(file: File) {
    const id = ++request.current
    setError('')
    if (file.size > maxBackupBytes) {
      setReading(false)
      setError('Die Datei ist größer als 16 MiB. Deine Partien sind unverändert.')
      return
    }
    setReading(true)
    try {
      const raw = await file.text()
      if (id === request.current) setBackup(decode(raw))
    } catch {
      if (id === request.current) setError('Keine gültige Sicherung. Deine Partien sind unverändert.')
    } finally {
      if (id === request.current) setReading(false)
    }
  }

  const known = new Set(data.games.map((game) => game.id))
  const additions = backup?.games.filter((game) => !known.has(game.id)) ?? []
  const duplicates = (backup?.games.length ?? 0) - additions.length
  function apply(next: Data, mode: 'add' | 'replace') {
    const message = restore(next, mode)
    if (message) setError(message)
  }

  return (
    <Modal title={backup ? 'Sicherung importieren' : 'Einstellungen'} close={close}>
      {backup ? (
        <>
          <h3 className="import-summary" ref={heading} tabIndex={-1}>
            {additions.length === 1 ? '1 neue Partie' : additions.length + ' neue Partien'} · {duplicates}{' '}
            bereits vorhanden
          </h3>
          {canAdd && additions.length > 0 && (
            <div className="import-add">
              <p>Deine bisherigen Partien, der Spieltisch und deine Einstellungen bleiben erhalten.</p>
              <button
                className="primary w-full mt-3"
                onClick={() => apply({ ...data, games: [...data.games, ...additions] }, 'add')}
              >
                <Plus size={19} />
                {additions.length === 1 ? 'Partie hinzufügen' : 'Partien hinzufügen'}
              </button>
            </div>
          )}
          {duplicates > 0 && (
            <p className="hint">
              {additions.length
                ? 'Beim Hinzufügen zählt bei gleicher Partie immer dein lokaler Punktestand.'
                : 'Diese Partien sind schon im Archiv. Die Punktestände können abweichen.'}
            </p>
          )}
          <h3 className="mt-5">Alles ersetzen</h3>
          <p className="muted mt-2">
            Du überschreibst{' '}
            {data.games.length === 1
              ? 'deine lokale Partie'
              : 'alle ' + data.games.length + ' lokalen Partien'}
            , die Spielvorbereitung und die Darstellung. Eine laufende Freigabe endet.
          </p>
          <button className="text-btn mt-2" onClick={() => download(data)}>
            <Download size={18} />
            Bisherige Daten sichern
          </button>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="split mt-4">
            <button
              className="secondary"
              onClick={() => {
                setBackup(null)
                setError('')
              }}
            >
              Abbrechen
            </button>
            <button className="danger" onClick={() => apply(backup, 'replace')}>
              Ersetzen
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="option">
            <span>Darstellung</span>
            <div className="segmented">
              <button aria-pressed={!data.light} onClick={() => change({ ...data, light: false })}>
                Dunkel
              </button>
              <button aria-pressed={data.light} onClick={() => change({ ...data, light: true })}>
                Hell
              </button>
            </div>
          </div>
          <button className="speech-link" onClick={configureSpeech} aria-haspopup="dialog">
            <Volume2 size={21} />
            <span>
              Sprachansagen<small>Stimme, Inhalte, Reihenfolge und Pausen</small>
            </span>
            <ChevronRight size={20} />
          </button>
          {data.current !== null && <JoinLink current />}
          <h3 className="mt-5">Spielstände sichern</h3>
          <p className="muted mt-2 mb-4">
            Sichere deine Partien vor einem Gerätewechsel. Die Datei enthält alle Spielernamen im Klartext. Du
            kannst Sicherungen bis 16 MiB importieren.
          </p>
          <div className="split">
            <button className="secondary" onClick={() => download(data)}>
              <Download size={18} />
              Exportieren
            </button>
            <button className="secondary" disabled={reading} onClick={() => input.current?.click()}>
              <Upload size={18} />
              {reading ? 'Prüfe Datei …' : 'Importieren'}
            </button>
          </div>
          <input
            hidden
            ref={input}
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void read(file)
              e.target.value = ''
            }}
          />
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <h3 className="mt-6">Offline spielen</h3>
          <p className="muted mt-2">
            Öffne die App einmal online. Auf iPhone und iPad kannst du sie in Safari über „Teilen“ und „Zum
            Home-Bildschirm“ installieren.
          </p>
          <h3 className="mt-6">Live teilen</h3>
          <p className="muted mt-2">
            Alle mit dem QR-Link sehen den Spielstand. Für eigene Eingaben wählen sie „Mitspielen“ und ihren
            Namen. Vergleiche die Nummer auf beiden Geräten und bestätige mit „Zulassen“. Nur du kannst die
            Runde abschließen. Unter „Live“ kannst du einzelne Freigaben entziehen.
          </p>
          <p className="muted mt-2">
            Die Live-Verbindung benötigt Internet. PeerJS vermittelt die Geräte, WebRTC überträgt den
            Spielstand und die Eingaben. Das Archiv bleibt auf deinem Gerät. Beim Wechsel der Partie endet die
            Freigabe.
          </p>
          <a className="mt-4" href="/lizenzen.txt" target="_blank" rel="noreferrer">
            Lizenzen der verwendeten Software
          </a>
          <Footer />
        </>
      )}
    </Modal>
  )
}
