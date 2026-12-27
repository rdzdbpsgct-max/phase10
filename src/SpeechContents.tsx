import { Calculator, Check, CirclePlay, GalleryVerticalEnd, Layers, ListOrdered, Trophy } from 'lucide-react'
import { liveScore } from './liveScore'
import { roundAnnouncement } from './roundAnnouncement'
import type { AnnouncementContent } from './speechSettings'
import { emptyDraft } from './store'

// Die Vorschau verwendet auch vor Spielbeginn eine vollständig gewertete Beispielrunde.
const players = ['Rot', 'Blau', 'Gelb']
const example = liveScore({
  id: 'vorschau',
  created: 0,
  updated: 0,
  firstDealer: 0,
  players,
  faces: [0, 1, 2],
  rules: { mode: 'classic', target: 10, joker: 25 },
  draft: emptyDraft(players),
  rounds: [
    [
      { points: 15, done: true },
      { points: 5, done: false },
      { points: 0, done: true },
    ],
  ],
})

export function sampleAnnouncement(content: AnnouncementContent) {
  return roundAnnouncement(example, players[2], content)
}

const choices = [
  ['winner', 'Rundensieger', Trophy],
  ['points', 'Punkte', Calculator],
  ['phases', 'Phasen', Layers],
  ['dealer', 'Wer gibt', GalleryVerticalEnd],
  ['first', 'Wer anfängt', CirclePlay],
] as const

const ranks = [
  ['off', 'Aus'],
  ['leaders', 'Nur Führung'],
  ['all', 'Alle Plätze'],
] as const

type Props = {
  content: AnnouncementContent
  change: (content: AnnouncementContent) => void
  sample: string
}

export function SpeechContents({ content, change, sample }: Props) {
  return (
    <div className="speech-contents">
      <fieldset>
        <legend>
          <ListOrdered size={20} /> Platzierungen
        </legend>
        <div className="segmented">
          {ranks.map(([id, name]) => (
            <button
              key={id}
              type="button"
              aria-pressed={content.standings === id}
              onClick={() => change({ ...content, standings: id })}
            >
              {name}
            </button>
          ))}
        </div>
      </fieldset>
      {choices.map(([id, name, Icon]) => (
        <label key={id} className="speech-choice">
          <Icon size={19} />
          {name}
          {id === 'points' && <small>Summe je Spieler</small>}
          {id === 'phases' && <small>Aktueller Stand</small>}
          <input
            type="checkbox"
            aria-label={name}
            checked={content[id]}
            onChange={(event) => change({ ...content, [id]: event.target.checked })}
          />
          <Check size={16} aria-hidden="true" strokeWidth={3} />
        </label>
      ))}
      {sample && (
        <div className="speech-example">
          <strong>Beispiel nach Runde 1</strong>
          <p>{sample}</p>
        </div>
      )}
    </div>
  )
}
