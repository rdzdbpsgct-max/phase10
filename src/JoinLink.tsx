import { useRef, useState } from 'react'
import { Bell, ChevronDown, ClipboardPaste, Copy, Link2 } from 'lucide-react'
import { parseInvitation } from './liveConnection'
import { Modal } from './ui'
import './joinLink.css'

export function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    ('standalone' in navigator && navigator.standalone === true)
  )
}

export function isAppleMobile() {
  // iPadOS meldet sich in der Desktopansicht von Safari als Mac.
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  )
}

export function IPhonePushHelp({ approved = false }: { approved?: boolean }) {
  const [notice, setNotice] = useState('')
  if (isStandalone() || !isAppleMobile()) return null

  async function copy() {
    try {
      await navigator.clipboard.writeText(location.origin + location.pathname + location.hash)
      setNotice('Link kopiert.')
    } catch {
      setNotice('Kopiere den Link direkt aus der Adressleiste deines Browsers.')
    }
  }

  return (
    <details className="iphone-push-help">
      <summary>
        <Bell size={17} aria-hidden="true" />
        Push auf dem iPhone
        <ChevronDown size={17} aria-hidden="true" />
      </summary>
      <p>Push-Erinnerungen funktionieren ab iOS und iPadOS 16.4 in der App vom Home-Bildschirm.</p>
      {approved && (
        <p>
          Gib zuerst mit „Nur zuschauen“ deinen Platz frei. So kannst du ihn in der installierten App erneut
          wählen.
        </p>
      )}
      <button type="button" className="secondary" onClick={copy}>
        <Copy size={17} aria-hidden="true" />
        Link kopieren
      </button>
      {notice && <small role="status">{notice}</small>}
      <ol>
        <li>
          Wähle in Safari „Teilen“ und „Zum Home-Bildschirm“. Aktiviere „Als Web-App öffnen“, falls angezeigt.
          Tippe auf „Hinzufügen“.
        </li>
        <li>
          Starte die App über das Symbol, wähle „Mit Link beitreten“ und füge den Link ein. Ist eine Partie
          offen, findest du den Beitritt in den Einstellungen.
        </li>
        <li>
          Tippe dort auf „Mitspielen“, wähle deinen Namen und aktiviere nach der Freigabe die Erinnerungen.
        </li>
      </ol>
    </details>
  )
}

function invitationHash(value: string) {
  try {
    const url = new URL(value.trim())
    if (url.protocol !== location.protocol || url.origin !== location.origin || url.username || url.password)
      return null
    return parseInvitation(url.hash) ? url.hash : null
  } catch {
    return null
  }
}

const invalidLink = 'Bitte füge einen vollständigen Einladungslink für diese App ein.'

function JoinDialog({ close, current }: { close: () => void; current: boolean }) {
  const field = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState<string>()
  const canPaste = typeof navigator.clipboard?.readText === 'function'

  async function paste() {
    try {
      const link = await navigator.clipboard.readText()
      if (!field.current) return
      if (!invitationHash(link)) {
        field.current.value = ''
        setError(invalidLink)
        return
      }
      field.current.value = link.trim()
      setError('')
    } catch {
      setError('Halte das Eingabefeld gedrückt und wähle „Einfügen“.')
      field.current?.focus()
    }
  }

  return (
    <Modal title={pending ? 'Spieltisch verlassen?' : 'Mit Link beitreten'} close={close}>
      {pending ? (
        <>
          <p>
            Eine laufende Live-Freigabe endet für alle verbundenen Geräte. Gespeicherte Partien bleiben
            erhalten.
          </p>
          <div className="split mt-5">
            <button type="button" className="secondary" onClick={close}>
              Abbrechen
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                location.hash = pending
              }}
            >
              Tisch wechseln
            </button>
          </div>
        </>
      ) : (
        <form
          autoComplete="off"
          onSubmit={(event) => {
            event.preventDefault()
            const hash = invitationHash(field.current?.value ?? '')
            if (!hash) {
              setError(invalidLink)
              field.current?.select()
            } else if (current) setPending(hash)
            else location.hash = hash
          }}
        >
          <p className="muted">Füge den Link aus der Einladung oder aus Safari ein.</p>
          <div className="join-url">
            <input
              ref={field}
              aria-label="Einladungslink"
              placeholder="Einladungslink"
              inputMode="url"
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="none"
              onChange={() => setError('')}
              onFocus={(event) => event.target.select()}
            />
            {canPaste && (
              <button type="button" className="text-btn" onClick={paste}>
                <ClipboardPaste size={17} aria-hidden="true" />
                Einfügen
              </button>
            )}
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="primary w-full mt-4">
            Beitreten
          </button>
        </form>
      )}
    </Modal>
  )
}

export function JoinLink({ current = false }: { current?: boolean }) {
  const [open, setOpen] = useState(false)
  if (!isStandalone()) return null
  return (
    <>
      <button type="button" className="secondary join-link" onClick={() => setOpen(true)}>
        <Link2 size={19} aria-hidden="true" />
        Mit Link beitreten
      </button>
      {open && <JoinDialog current={current} close={() => setOpen(false)} />}
    </>
  )
}
