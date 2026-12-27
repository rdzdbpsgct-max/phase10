import { useState, type CSSProperties } from 'react'
import { AudioLines, Check, Gauge, Play, RotateCcw, Square, Volume2, VolumeX } from 'lucide-react'
import type { HostAnnouncements } from './Announce'
import { defaults, voiceFor, voiceId, type SpeechSettings } from './speechSettings'
import { Modal } from './ui'

const sample =
  'Spieler drei gewinnt die Runde und liegt in Führung. Spieler zwei gibt die Karten. Spieler drei beginnt.'

const regions = new Intl.DisplayNames('de', { type: 'region' })

function voiceLabel(voice: SpeechSynthesisVoice) {
  const region = /^de[-_]([a-z]{2})$/i.exec(voice.lang)?.[1]
  return (voice.name || 'Deutsch') + ' · ' + (region ? regions.of(region.toUpperCase()) : voice.lang)
}

type SliderProps = {
  label: string
  icon: typeof Gauge
  min: number
  max: number
  step: number
  value: number
  display: string
  change: (value: number) => void
}

function Slider({ label, icon: Icon, min, max, step, value, display, change }: SliderProps) {
  return (
    <label className="speech-slider">
      <span>
        <Icon size={20} />
        {label}
        <b aria-hidden="true">{display}</b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={display}
        onChange={(event) => change(event.currentTarget.valueAsNumber)}
        style={{ '--progress': (100 * (value - min)) / (max - min) + '%' } as CSSProperties}
      />
    </label>
  )
}

export function SpeechDialog({ speech }: { speech: HostAnnouncements }) {
  const { available, voices, closeSettings, speaking, failed, stop } = speech
  const [draft, setDraft] = useState(speech.settings)
  const { voice, volume, rate } = draft
  const selected = voiceFor(voices, voice)
  const missing = voice && selected && voiceId(selected) !== voice

  function update(patch: Partial<SpeechSettings>) {
    stop()
    setDraft({ ...draft, ...patch })
  }

  return (
    <Modal title="Sprachansagen" close={() => closeSettings()}>
      <div className="speech-form">
        <label>
          <span>
            <AudioLines size={20} />
            Stimme
          </span>
          <select
            value={voice}
            disabled={!available}
            onChange={(event) => update({ voice: event.currentTarget.value })}
          >
            <option value="">
              {available ? 'Automatisch · ' + (voices[0].name || voices[0].lang) : 'Keine Stimme verfügbar'}
            </option>
            {missing && (
              <option value={voice} disabled>
                Gespeicherte Stimme fehlt
              </option>
            )}
            {voices.map((item) => (
              <option key={voiceId(item)} value={voiceId(item)}>
                {voiceLabel(item)}
              </option>
            ))}
          </select>
        </label>
        <small>
          {!available
            ? 'Installiere eine deutsche Stimme auf diesem Gerät und öffne die App erneut.'
            : missing
              ? 'Bis sie wieder verfügbar ist, hörst du ' + voiceLabel(selected) + '.'
              : 'Deutsche Stimmen auf diesem Gerät.'}
        </small>
        <Slider
          label="Lautstärke"
          icon={volume ? Volume2 : VolumeX}
          min={0}
          max={100}
          step={1}
          value={volume}
          display={volume + ' %'}
          change={(volume) => update({ volume })}
        />
        <Slider
          label="Sprechtempo"
          icon={Gauge}
          min={0.5}
          max={2}
          step={0.1}
          value={rate}
          display={rate.toFixed(1).replace('.', ',') + '×'}
          change={(rate) => update({ rate })}
        />
        <button
          type="button"
          className="secondary speech-preview"
          disabled={!speaking && (!available || !volume)}
          onClick={() => (speaking ? stop() : speech.play(sample, draft))}
        >
          {speaking ? <Square size={16} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
          {speaking ? 'Testansage stoppen' : 'Testansage abspielen'}
        </button>
        {!volume && <small role="status">Die Ansagen sind bei 0 % stumm.</small>}
        {failed && (
          <p className="error" role="alert">
            Testansage fehlgeschlagen. Probiere eine andere Stimme oder starte die Vorschau erneut.
          </p>
        )}
        <div className="speech-actions">
          <button type="button" className="text-btn" onClick={() => update(defaults)}>
            <RotateCcw size={17} /> Standardwerte
          </button>
          <button type="button" className="primary" onClick={() => closeSettings(draft)}>
            <Check size={19} /> Speichern
          </button>
        </div>
      </div>
    </Modal>
  )
}
