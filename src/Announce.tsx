import { useEffect, useRef, useState } from 'react'
import { Volume2, Square } from 'lucide-react'
import type { LiveScore } from './liveScore'
import { deal } from './tableOrder'

// Nur auf ausdrücklichen Wunsch und nur mit einer installierten deutschen Stimme.
export function Announce({ score, lastWinner }: { score: LiveScore; lastWinner?: string }) {
  const [voice, setVoice] = useState<SpeechSynthesisVoice>()
  const [speaking, setSpeaking] = useState(false)
  const [failed, setFailed] = useState(false)
  const current = useRef<SpeechSynthesisUtterance | null>(null)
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
  if (!voice) return null

  function speak() {
    if (current.current) {
      current.current = null
      speechSynthesis.cancel()
      setSpeaking(false)
      return
    }
    const { dealer, first } = deal(score.rows)
    const round = score.tiebreak ? 'Es geht ins Stechen' : 'Runde ' + score.round
    const intro = lastWinner ? lastWinner + ' gewinnt die letzte Runde. ' : ''
    const line = new SpeechSynthesisUtterance(
      intro + round + '. ' + dealer.name + ' gibt jedem zehn Karten. ' + first.name + ' beginnt.',
    )
    line.voice = voice!
    line.lang = voice!.lang
    function finish(error: boolean) {
      if (current.current !== line) return
      current.current = null
      setSpeaking(false)
      setFailed(error)
    }
    line.onend = () => finish(false)
    line.onerror = () => finish(true)
    current.current = line
    setSpeaking(true)
    setFailed(false)
    try {
      speechSynthesis.speak(line)
    } catch {
      finish(true)
    }
  }
  return (
    <>
      <button
        className="icon-btn"
        aria-label={speaking ? 'Ansage stoppen' : 'Runde ansagen'}
        title="Runde ansagen"
        onClick={speak}
      >
        {speaking ? <Square size={18} /> : <Volume2 size={21} />}
        <span>{speaking ? 'Stopp' : 'Ansage'}</span>
      </button>
      {failed && (
        <small className="voice-failed" role="alert">
          Keine Ansage möglich
        </small>
      )}
    </>
  )
}
