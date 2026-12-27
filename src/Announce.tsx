import { useCallback, useEffect, useRef, useState } from 'react'
import { SlidersHorizontal, Volume2, Square } from 'lucide-react'
import type { LiveScore } from './liveScore'
import { announcementPlan, type SpeechPart } from './roundAnnouncement'
import {
  defaults,
  localVoices,
  readSettings,
  storeSettings,
  voiceFor,
  type SpeechSettings,
} from './speechSettings'
import './announce.css'

const preference = 'spielblock-auto-ansagen'

function readPreference() {
  try {
    return localStorage.getItem(preference) === 'an'
  } catch {
    return false
  }
}

type PlaybackSession = { line?: SpeechSynthesisUtterance; timer?: number }

// Der Spieltisch behält eine Stimme über Runden- und Ansichtswechsel hinweg.
// Im QR-Fenster gibt es nur die manuelle Wiedergabe.
function useSpeech(settings: SpeechSettings = defaults) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [speaking, setSpeaking] = useState(false)
  const [failed, setFailed] = useState(false)
  const current = useRef<PlaybackSession | null>(null)

  const cancel = useCallback(() => {
    const active = current.current
    current.current = null
    if (active?.timer !== undefined) window.clearTimeout(active.timer)
    if (active?.line) window.speechSynthesis.cancel()
  }, [])

  const stop = useCallback(() => {
    cancel()
    setSpeaking(false)
    setFailed(false)
  }, [cancel])

  useEffect(() => {
    const synth = window.speechSynthesis
    if (!synth || !window.SpeechSynthesisUtterance) return
    const update = () => setVoices(localVoices(synth.getVoices()))
    update()
    synth.addEventListener('voiceschanged', update)
    return () => {
      synth.removeEventListener('voiceschanged', update)
      cancel()
    }
  }, [cancel])

  function play(plan: SpeechPart[], options = settings) {
    stop()
    const voice = voiceFor(voices, options.voice)
    if (!plan.length || !voice || !options.volume) return
    const session: PlaybackSession = {}
    current.current = session
    setSpeaking(true)

    function finish(error: boolean) {
      if (current.current !== session) return
      current.current = null
      setSpeaking(false)
      setFailed(error)
    }

    function speak(index: number) {
      if (current.current !== session) return
      session.timer = undefined
      const { text, pause } = plan[index]
      try {
        const line = new SpeechSynthesisUtterance(text)
        line.voice = voice
        line.lang = voice.lang
        line.volume = options.volume / 100
        line.rate = options.rate
        session.line = line
        line.onend = () => {
          if (current.current !== session || session.line !== line) return
          session.line = undefined
          if (index + 1 === plan.length) return finish(false)
          // Erst nach dem tatsächlichen Sprachende warten, unabhängig vom Sprechtempo.
          session.timer = window.setTimeout(() => speak(index + 1), pause * 1000)
        }
        line.onerror = () => {
          if (session.line === line) finish(true)
        }
        window.speechSynthesis.speak(line)
      } catch {
        finish(true)
      }
    }
    speak(0)
  }

  function announcement(score: LiveScore, lastWinner?: string) {
    return announcementPlan(score, lastWinner, settings)
  }
  return {
    voices,
    available: voices.length > 0,
    muted: settings.volume === 0,
    speaking,
    failed,
    play,
    announcement,
    stop,
  }
}

export function useHostAnnouncements(activeGame?: string) {
  const [settings, setSettings] = useState(readSettings)
  const [configuring, setConfiguring] = useState(false)
  const speech = useSpeech(settings)
  const { stop } = speech
  const [automatic, setAutomatic] = useState(readPreference)
  // Bei Seiten- oder Partiewechsel endet die laufende Ansage.
  useEffect(() => stop, [activeGame, stop])

  function configure() {
    stop()
    setConfiguring(true)
  }

  function closeSettings(next?: SpeechSettings) {
    stop()
    if (next) {
      setSettings(next)
      storeSettings(next)
    }
    setConfiguring(false)
  }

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
  return { ...speech, automatic, toggle, settings, configuring, configure, closeSettings }
}

type Speech = ReturnType<typeof useSpeech>
export type HostAnnouncements = ReturnType<typeof useHostAnnouncements>
type Props = { score: LiveScore; lastWinner?: string }

function Playback({ speech, score, lastWinner }: Props & { speech: Speech }) {
  const { speaking, stop, play } = speech
  const plan = speech.announcement(score, lastWinner)
  if ((!speech.available || speech.muted || !plan.length) && !speaking) return null
  const title = speaking ? 'Ansage stoppen' : score.winner !== null ? 'Endstand ansagen' : 'Runde ansagen'
  return (
    <button
      type="button"
      className="icon-btn voice-play"
      aria-label={title}
      title={title}
      onClick={() => (speaking ? stop() : play(plan))}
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
          title="Gewählte Inhalte nach jeder Runde ansagen"
          onClick={toggle}
        >
          <i aria-hidden="true" />
          <span>Automatische Ansagen</span>
          <b aria-hidden="true">Auto</b>
        </button>
      )}
      <Playback speech={speech} score={score} lastWinner={lastWinner} />
      <button
        type="button"
        className="icon-btn voice-settings"
        aria-label="Sprachansagen einstellen"
        title="Sprachansagen einstellen"
        aria-haspopup="dialog"
        onClick={speech.configure}
      >
        <SlidersHorizontal size={20} />
      </button>
    </div>
  )
}

export function VoiceNotice({ speech }: { speech: Speech }) {
  if (!speech.available) return <small className="voice-hint">Keine lokale deutsche Stimme verfügbar.</small>
  if (speech.muted) return <small className="voice-hint">Ansagen stumm · Lautstärke 0 %</small>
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
