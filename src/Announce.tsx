import { useCallback, useEffect, useRef, useState } from 'react'
import { Volume2, Square } from 'lucide-react'
import type { LiveScore } from './liveScore'
import { roundAnnouncement } from './roundAnnouncement'
import './announce.css'

const preference = 'spielblock-auto-ansagen'

function readPreference() {
  try {
    return localStorage.getItem(preference) === 'an'
  } catch {
    return false
  }
}

// Der Spieltisch behält eine Stimme über Runden- und Ansichtswechsel hinweg.
// Im QR-Fenster gibt es nur die manuelle Wiedergabe.
function useSpeech() {
  const [voice, setVoice] = useState<SpeechSynthesisVoice>()
  const [speaking, setSpeaking] = useState(false)
  const [failed, setFailed] = useState(false)
  const current = useRef<SpeechSynthesisUtterance | null>(null)

  const stop = useCallback(() => {
    if (current.current) {
      current.current = null
      window.speechSynthesis.cancel()
      setSpeaking(false)
    }
    setFailed(false)
  }, [])

  useEffect(() => {
    const synth = window.speechSynthesis
    if (!synth || !window.SpeechSynthesisUtterance) return
    const update = () => setVoice(synth.getVoices().find((v) => v.localService && /^de(-|_|$)/i.test(v.lang)))
    update()
    synth.addEventListener('voiceschanged', update)
    return () => {
      synth.removeEventListener('voiceschanged', update)
      if (current.current) {
        current.current = null
        synth.cancel()
      }
    }
  }, [])

  function speak(score: LiveScore, lastWinner?: string) {
    stop()
    if (!voice) return
    try {
      const line = new SpeechSynthesisUtterance(roundAnnouncement(score, lastWinner))
      line.voice = voice
      line.lang = voice.lang
      function finish(error: boolean) {
        // Ein spätes Ende der alten Ansage darf die neue nicht unterbrechen.
        if (current.current !== line) return
        current.current = null
        setSpeaking(false)
        setFailed(error)
      }
      line.onend = () => finish(false)
      line.onerror = () => finish(true)
      current.current = line
      setSpeaking(true)
      window.speechSynthesis.speak(line)
    } catch {
      current.current = null
      setSpeaking(false)
      setFailed(true)
    }
  }
  return { available: !!voice, speaking, failed, speak, stop }
}

export function useHostAnnouncements(visible: boolean) {
  const speech = useSpeech()
  const { stop } = speech
  const [automatic, setAutomatic] = useState(readPreference)
  useEffect(() => {
    if (!visible) stop()
  }, [visible, stop])

  function toggle() {
    if (automatic) stop()
    setAutomatic(!automatic)
    try {
      if (automatic) localStorage.removeItem(preference)
      else localStorage.setItem(preference, 'an')
    } catch {
      // Bei gesperrtem Speicher gilt die Wahl für diese Partie.
    }
  }
  return { ...speech, automatic, toggle }
}

type Speech = ReturnType<typeof useSpeech>
export type HostAnnouncements = ReturnType<typeof useHostAnnouncements>
type Props = { score: LiveScore; lastWinner?: string }

function Playback({ speech, score, lastWinner }: Props & { speech: Speech }) {
  const { speaking, stop, speak } = speech
  if (!speech.available && !speaking) return null
  const title = speaking ? 'Ansage stoppen' : score.winner !== null ? 'Endstand ansagen' : 'Runde ansagen'
  return (
    <button
      type="button"
      className="icon-btn voice-play"
      aria-label={title}
      title={title}
      onClick={() => (speaking ? stop() : speak(score, lastWinner))}
    >
      {speaking ? <Square size={18} /> : <Volume2 size={21} />}
      <span>{speaking ? 'Stopp' : 'Ansage'}</span>
    </button>
  )
}

export function HostVoice({ speech, score, lastWinner }: Props & { speech: HostAnnouncements }) {
  const { automatic, available, toggle } = speech
  return (
    <div className="host-voice">
      {score.winner === null && (
        <button
          type="button"
          role="switch"
          className="auto-voice"
          aria-label="Automatische Ansagen"
          aria-checked={automatic}
          disabled={!available && !automatic}
          title="Ergebnis und nächste Runde automatisch ansagen"
          onClick={toggle}
        >
          <i aria-hidden="true" />
          <span>Automatische Ansagen</span>
          <b aria-hidden="true">Auto</b>
        </button>
      )}
      <Playback speech={speech} score={score} lastWinner={lastWinner} />
    </div>
  )
}

export function VoiceNotice({ speech }: { speech: Speech }) {
  if (!speech.available) return <small className="voice-hint">Keine lokale deutsche Stimme verfügbar.</small>
  if (!speech.failed) return null
  return (
    <small className="voice-hint failed" role="alert">
      Ansage fehlgeschlagen. Tippe auf den Lautsprecher, um sie zu wiederholen.
    </small>
  )
}

export function GuestVoice({ score }: Props) {
  const speech = useSpeech()
  return (
    <>
      <Playback speech={speech} score={score} />
      {speech.failed && (
        <small className="voice-failed" role="alert">
          Keine Ansage möglich
        </small>
      )}
    </>
  )
}
