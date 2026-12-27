import { useEffect, useState } from 'react'
import { Bell, BellRing, ChevronDown, LoaderCircle } from 'lucide-react'
import type { watch } from './liveConnection'
import { IPhonePushHelp, isAppleMobile, isStandalone } from './JoinLink'
import { forgetPush, registerPhone } from './pushPhone'
import './phonePush.css'

type Props = {
  viewer: ReturnType<typeof watch>
  assignment: number
  pushId: string | null
}

function reason(error: unknown) {
  switch (error instanceof Error ? error.message : '') {
    case 'permission':
      return 'Mitteilungen sind nicht erlaubt. Du kannst sie in den Geräteeinstellungen freigeben.'
    case 'storage':
      return 'Zum Wiederöffnen des Platzes braucht die App Zugriff auf den Gerätespeicher.'
    case 'update':
      return 'Schließe alle Fenster dieser App und öffne sie erneut, um das Update zu laden.'
    case 'connection':
      return 'Der Spieltisch ist nicht verbunden. Versuche es nach dem Wiederverbinden erneut.'
    case 'registration':
      return 'Der Push-Dienst hat das Abo abgelehnt. Aktiviere Push erneut oder verwende einen anderen Browser.'
    default:
      return 'Push ist gerade nicht verfügbar. Die Erinnerung in der Live-Ansicht funktioniert weiterhin.'
  }
}

export function PhonePush({ viewer, assignment, pushId }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [expected, setExpected] = useState<string | null | undefined>()
  const { hash, device } = viewer
  const supported =
    window.isSecureContext && 'Notification' in window && 'PushManager' in window && !!navigator.serviceWorker
  const enabled = !!pushId
  useEffect(() => {
    if (!pushId || !supported) return
    // Nach einer Änderung in den Systemeinstellungen die Freigabe am
    // Spieltisch aktualisieren, sobald das Handy in die App zurückkehrt.
    const checkPermission = () => {
      if (!document.hidden && Notification.permission !== 'granted') viewer.setPush(assignment, null)
    }
    checkPermission()
    document.addEventListener('visibilitychange', checkPermission)
    window.addEventListener('focus', checkPermission)
    return () => {
      document.removeEventListener('visibilitychange', checkPermission)
      window.removeEventListener('focus', checkPermission)
    }
  }, [assignment, pushId, supported, viewer])
  useEffect(() => {
    if (!pushId || !navigator.serviceWorker) return
    const respond = (event: MessageEvent) => {
      if (event.data?.type === 'phase10-seat') event.ports[0]?.postMessage(event.data.id === pushId)
    }
    navigator.serviceWorker.addEventListener('message', respond)
    return () => navigator.serviceWorker.removeEventListener('message', respond)
  }, [pushId])
  useEffect(() => {
    if (expected === undefined) return
    if (expected === pushId) {
      setExpected(undefined)
      setBusy(false)
      return
    }
    const timer = window.setTimeout(() => {
      setBusy(false)
      setExpected(undefined)
      setError('Der Spieltisch hat die Änderung noch nicht bestätigt. Bitte versuche es erneut.')
    }, 8000)
    return () => window.clearTimeout(timer)
  }, [pushId, expected])

  async function toggle() {
    setBusy(true)
    setError('')
    try {
      if (pushId) {
        if (!viewer.setPush(assignment, null)) throw new Error('connection')
        forgetPush(hash, device)
        setExpected(null)
      } else {
        const pass = await registerPhone(hash, device)
        if (!viewer.setPush(assignment, pass)) {
          forgetPush(hash, device)
          throw new Error('connection')
        }
        setExpected(pass.id)
      }
    } catch (problem) {
      setBusy(false)
      setError(reason(problem))
    }
  }

  if (isAppleMobile() && !isStandalone()) return <IPhonePushHelp approved />
  if (!supported && !enabled)
    return (
      <p className="push-info">
        Dieser Browser unterstützt keine Push-Mitteilungen. Lass die Live-Ansicht für Erinnerungen geöffnet.
      </p>
    )
  const blocked = supported && Notification.permission === 'denied'
  return (
    <section className={'phone-push' + (enabled && !blocked ? ' active' : '')} aria-label="Push-Erinnerungen">
      <div>
        {enabled && !blocked ? <BellRing size={20} /> : <Bell size={20} />}
        <div>
          <strong>{enabled && !blocked ? 'Push ist aktiv' : 'Sperrbildschirm'}</strong>
          <small>
            {blocked
              ? 'Erlaube Mitteilungen in den Einstellungen deines Geräts.'
              : enabled
                ? 'Für diesen Spieltisch, auch bei geschlossener App.'
                : 'Punkte-Erinnerungen auch bei geschlossener App.'}
          </small>
        </div>
        <button type="button" className="secondary" disabled={busy || (blocked && !enabled)} onClick={toggle}>
          {busy && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}
          {enabled ? 'Push ausschalten' : 'Push aktivieren'}
        </button>
      </div>
      {error && !blocked && (
        <small className="error" role="alert">
          {error}
        </small>
      )}
      <details>
        <summary>
          Wie funktioniert Push? <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <small>
          Der Spielleiter kann dir Punkte-Erinnerungen und Testnachrichten schicken. Die Nachricht enthält
          keine Namen oder Punkte. Ein Tipp führt zu deinem Platz. Dafür speichert dieses Gerät den Zugang bis
          zu 12 Stunden. Dein Browser meldet sich beim Push-Dienst an. Der Spieltisch erhält über die App eine
          verschlüsselte Versandberechtigung für diese Zeit. Die Anzeige auf dem Sperrbildschirm steuerst du
          in den Geräteeinstellungen.
        </small>
      </details>
    </section>
  )
}
