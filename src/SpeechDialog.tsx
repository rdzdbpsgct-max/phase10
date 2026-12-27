import { useState, type CSSProperties } from 'react'
import {
  AudioLines,
  Check,
  Gauge,
  Play,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
  ListChecks,
  ArrowDownUp,
  Timer,
} from 'lucide-react'
import type { HostAnnouncements } from './Announce'
import { SpeechContents, sampleAnnouncement } from './SpeechContents'
import { SpeechOrder, seconds } from './SpeechOrder'
import { defaults, hasContent, voiceFor, voiceId, type SpeechSettings } from './speechSettings'
import { Modal } from './ui'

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
  const [tab, setTab] = useState<'voice' | 'contents' | 'order'>('voice')
  const { voice, volume, rate, content } = draft
  const valid = hasContent(content)
  const sample = sampleAnnouncement(draft)
  const selected = voiceFor(voices, voice)
  const missing = voice && selected && voiceId(selected) !== voice

  function update(patch: Partial<SpeechSettings>) {
    stop()
    setDraft({ ...draft, ...patch })
  }

  function reset() {
    const { voice, volume, rate, order, pause, pauses, content } = defaults
    if (tab === 'order') update({ order, pause, pauses })
    else if (tab === 'contents') update({ content })
    else update({ voice, volume, rate })
  }

  return (
    <Modal title="Sprachansagen" close={() => closeSettings()}>
      <div className="speech-form">
        <div className="segmented speech-tabs" role="group" aria-label="Ansage einstellen">
          <button type="button" aria-pressed={tab === 'voice'} onClick={() => setTab('voice')}>
            <AudioLines size={18} /> Stimme
          </button>
          <button type="button" aria-pressed={tab === 'contents'} onClick={() => setTab('contents')}>
            <ListChecks size={19} /> Inhalte
          </button>
          <button type="button" aria-pressed={tab === 'order'} onClick={() => setTab('order')}>
            <ArrowDownUp size={18} /> Reihenfolge
          </button>
        </div>
        {tab === 'order' ? (
          <div className="speech-sequence">
            <Slider
              label="Pause zwischen Ansagen"
              icon={Timer}
              min={0}
              max={5}
              step={0.5}
              value={draft.pause}
              display={seconds(draft.pause)}
              change={(pause) => update({ pause })}
            />
            <SpeechOrder settings={draft} change={update} stop={stop} />
          </div>
        ) : tab === 'contents' ? (
          <SpeechContents
            content={content}
            change={(content) => update({ content })}
            sample={sample.map((part) => part.text).join(' ')}
          />
        ) : (
          <>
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
                  {available
                    ? 'Automatisch · ' + (voices[0].name || voices[0].lang)
                    : 'Keine Stimme verfügbar'}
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
          </>
        )}
        {!valid && (
          <p className="error" role="alert">
            Wähle unter „Inhalte“ mindestens eine Angabe aus.
          </p>
        )}
        {tab !== 'voice' && !available && (
          <small>Für die Wiedergabe fehlt eine lokale deutsche Stimme.</small>
        )}
        <button
          type="button"
          className="secondary speech-preview"
          disabled={!speaking && (!valid || !available || !volume)}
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
          <button type="button" className="text-btn" onClick={reset}>
            <RotateCcw size={17} /> Standardwerte
          </button>
          <button type="button" className="primary" disabled={!valid} onClick={() => closeSettings(draft)}>
            <Check size={19} /> Speichern
          </button>
        </div>
      </div>
    </Modal>
  )
}
