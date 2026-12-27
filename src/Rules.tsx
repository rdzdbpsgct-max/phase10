import { useState } from 'react'
import { BookOpen, Calculator, ExternalLink, Layers, Minus, Plus, Undo2, X } from 'lucide-react'
import { countPoints, type Rules } from './game'
import { Modal, Footer } from './ui'
import './counter.css'

const run = (n: number, start = 2) => Array.from({ length: n }, (_, i) => start + i)
const set = (n: number, value: number) => Array<number>(n).fill(value)
export const phases = [
  { title: '2 Drillinge', groups: [set(3, 3), set(3, 8)] },
  { title: 'Drilling + Viererfolge', groups: [set(3, 5), run(4, 7)] },
  { title: 'Vierling + Viererfolge', groups: [set(4, 1), run(4, 4)] },
  { title: 'Siebenerfolge', groups: [run(7, 5)] },
  { title: 'Achterfolge', groups: [run(8, 3)] },
  { title: 'Neunerfolge', groups: [run(9, 4)] },
  { title: '2 Vierlinge', groups: [set(4, 7), set(4, 9)] },
  { title: '7 Karten einer Farbe', groups: [[1, 2, 4, 4, 7, 9, 12]] },
  { title: 'Fünfling + Zwilling', groups: [set(5, 6), set(2, 11)] },
  { title: 'Fünfling + Drilling', groups: [set(5, 8), set(3, 12)] },
]

export function Example({ phase }: { phase: number }) {
  return (
    <span className="example">
      {phases[phase - 1].groups.map((group, g) => (
        <span key={g} className="row-cards">
          {group.map((value, i) => (
            <span key={i} className={'mini-card c' + (phase === 8 ? 2 : (i + g + phase) % 4)}>
              {value}
            </span>
          ))}
        </span>
      ))}
    </span>
  )
}

const combinations = [
  'Bilde zwei Gruppen aus je drei gleichen Zahlen. Beide Gruppen dürfen sogar die gleiche Zahl zeigen.',
  'Sammle dreimal die gleiche Zahl und dazu vier Zahlen, die direkt aufeinanderfolgen.',
  'Sammle viermal die gleiche Zahl und dazu vier Zahlen, die direkt aufeinanderfolgen.',
  'Lege sieben aufeinanderfolgende Zahlen aus. Zwischen zwei Karten darf keine Zahl fehlen.',
  'Lege acht aufeinanderfolgende Zahlen aus. Zwischen zwei Karten darf keine Zahl fehlen.',
  'Lege neun aufeinanderfolgende Zahlen aus. Zwischen zwei Karten darf keine Zahl fehlen.',
  'Bilde zwei Gruppen aus je vier gleichen Zahlen. Beide Gruppen dürfen die gleiche Zahl zeigen.',
  'Sammle sieben Karten in derselben Farbe. Die Zahlen dürfen sich wiederholen und brauchen keine Reihenfolge.',
  'Bilde eine Gruppe aus fünf gleichen Zahlen und ein Paar aus zwei gleichen Zahlen.',
  'Bilde eine Gruppe aus fünf gleichen Zahlen und eine zweite aus drei gleichen Zahlen.',
]

export function PhaseGuide({ phase, target, close }: { phase: number; target: number; close: () => void }) {
  const [step, setStep] = useState(phase)
  return (
    <Modal title={'Phase ' + step} close={close}>
      <div className="phase-guide" aria-live="polite">
        <h3>{phases[step - 1].title}</h3>
        <Example phase={step} />
        <p>
          {combinations[step - 1]} {step !== 8 && 'Die Farben sind egal.'}
        </p>
        <small>
          Lege die ganze Phase auf einmal aus. Joker dürfen fehlende Karten ersetzen. Eine Zahlenkarte muss
          dabei sein.
        </small>
      </div>
      {target > 1 && (
        <div className="phase-jump" role="group" aria-label="Phasen nachschlagen">
          {phases.slice(0, target).map(({ title }, i) => (
            <button
              key={title}
              aria-label={'Phase ' + (i + 1) + ' nachschlagen'}
              aria-pressed={i + 1 === step}
              className={i + 1 === phase ? 'own-phase' : ''}
              onClick={() => setStep(i + 1)}
            >
              {i + 1}
            </button>
          ))}
        </div>
      )}
    </Modal>
  )
}

const cardTypes = (joker: Rules['joker']) =>
  [
    ['1–9', 'Zahlen 1 bis 9', 5],
    ['10+', 'Zahlen 10 bis 12', 10],
    ['↷', 'Aussetzen', 15],
    ['★', 'Joker', joker],
  ] as const

function CardMark({ kind }: { kind: number }) {
  return (
    <svg className="counter-mark" viewBox="0 0 100 60" aria-hidden="true">
      {kind < 2 ? (
        <text
          x="51"
          y="46"
          textAnchor="middle"
          transform="rotate(-6 50 30)"
          fontWeight="900"
          fontSize={kind === 0 ? 49 : 35}
          letterSpacing="-1.5"
          fill="white"
        >
          {kind === 0 ? '1–9' : '10–12'}
        </text>
      ) : kind === 2 ? (
        <g fill="none" stroke="white" strokeWidth="8">
          <circle cx="50" cy="30" r="23" />
          <path d="M34 46 66 14" />
        </g>
      ) : (
        <g transform="rotate(10 50 30)">
          <path
            d="M50 4 58 20 76 23 63 36 66 54 50 46 34 54 37 36 24 23 42 20Z"
            stroke="white"
            strokeWidth="4"
            strokeLinejoin="round"
            fill="#fffbe7"
          />
          <path d="M50 10 55 24 69 25 58 34 61 48 50 40 39 48 42 34 31 25 45 24Z" fill="#ffd13d" />
          <path d="M50 10 50 30 31 25 45 24Z" fill="#fff78c" />
          <path d="M50 30 58 34 61 48 50 40 39 48Z" fill="#f19200" />
          <path
            d="M16 4Q17 13 24 13 17 13 16 22 15 13 8 13 15 13 16 4M85 34Q86 41 92 41 86 41 85 48 84 41 78 41 84 41 85 34"
            fill="white"
          />
        </g>
      )}
    </svg>
  )
}

const handLimit = 10

export function Counter({
  joker,
  close,
  apply,
  name,
}: {
  joker: Rules['joker']
  close: () => void
  apply?: (value: number) => void
  name?: string
}) {
  // Die Reihenfolge erlaubt, auch eine einzelne Karte aus der Mitte zu entfernen.
  const [history, setHistory] = useState<number[][]>([[]])
  const hand = history[history.length - 1]
  const types = cardTypes(joker)
  const counts = types.map((_, kind) => hand.filter((card) => card === kind).length)
  const total = countPoints(counts, joker)
  const full = hand.length === handLimit

  function update(next: number[]) {
    setHistory((previous) => [...previous, next])
  }

  function remove(position: number) {
    update(hand.filter((_, index) => index !== position))
  }

  return (
    <Modal title="Punkterechner" close={close}>
      <div className="card-counter">
        {name && (
          <p className="counter-name">
            Restkarten von <strong>{name}</strong>
          </p>
        )}
        <p className="counter-tip">Tippe pro Restkarte auf den passenden Stapel.</p>
        <div className="counter-deck">
          {types.map(([, desc, value], kind) => (
            <div className={'counter-kind-' + kind} key={kind}>
              <button
                type="button"
                className="counter-add"
                aria-label={desc + ' mehr'}
                aria-description={value + ' Punkte pro Karte, bisher ' + counts[kind] + ' gezählt'}
                disabled={full}
                onClick={() => update([...hand, kind])}
              >
                <span>{kind < 2 ? 'Zahlen' : desc}</span>
                <CardMark kind={kind} />
                <b>
                  <Plus size={15} strokeWidth={3} />
                  {value} Pkt.
                </b>
              </button>
              <button
                type="button"
                className="counter-minus"
                aria-label={desc + ' weniger'}
                disabled={!counts[kind]}
                onClick={() => remove(hand.lastIndexOf(kind))}
              >
                <Minus size={18} />
                <strong>{counts[kind]}×</strong>
              </button>
            </div>
          ))}
        </div>
        <div className="counter-toolbar">
          <strong>
            {hand.length} von {handLimit} Karten
          </strong>
          <button
            type="button"
            className="text-btn"
            disabled={history.length === 1}
            onClick={() => setHistory((previous) => previous.slice(0, -1))}
          >
            <Undo2 size={17} /> Rückgängig
          </button>
        </div>
        <div className="counter-hand" role="group" aria-label="Gezählte Karten">
          {hand.map((kind, position) => (
            <button
              type="button"
              className={'counter-kind-' + kind}
              key={position}
              aria-label={'Karte ' + (position + 1) + ' – ' + types[kind][1] + ' entfernen'}
              onClick={() => remove(position)}
            >
              <CardMark kind={kind} />
              <X size={12} strokeWidth={3} aria-hidden="true" />
            </button>
          ))}
          {Array.from({ length: handLimit - hand.length }, (_, i) => (
            <span key={i + hand.length} aria-hidden="true" />
          ))}
        </div>
        <div className="counter-total">
          <small>{hand.length ? 'Zum Entfernen Karte antippen' : 'Noch keine Karte gezählt'}</small>
          <h2 aria-live="polite" aria-atomic="true">
            {total} Punkte
          </h2>
        </div>
        {apply ? (
          <button type="button" className="primary w-full" onClick={() => apply(total)}>
            {total} Punkte übernehmen
          </button>
        ) : (
          <button
            type="button"
            className="secondary w-full"
            disabled={!hand.length}
            onClick={() => update([])}
          >
            Zurücksetzen
          </button>
        )}
      </div>
    </Modal>
  )
}

export default function Handbook({ joker }: { joker: Rules['joker'] }) {
  const [count, setCount] = useState(false)
  return (
    <>
      <div className="page-title">
        <h1>Spielregeln</h1>
        <button className="secondary" onClick={() => setCount(true)}>
          <Calculator />
          Punkterechner
        </button>
      </div>
      <div className="rules-grid">
        <section className="panel">
          <h2>
            <Layers />
            Die 10 Phasen
          </h2>
          {phases.map(({ title }, i) => (
            <div className="example-row" key={title}>
              <div className="phase-label">
                <span>{i + 1}</span>
                {title}
              </div>
              <Example phase={i + 1} />
            </div>
          ))}
        </section>
        <div className="grid gap-5">
          <section className="panel">
            <h2>
              <Calculator />
              Restpunkte
            </h2>
            {cardTypes(joker).map(([label, desc, n], i) => (
              <div className="count-row" key={label}>
                <span className={'mini-card c' + i}>{label}</span>
                <span className="grow">{desc}</span>
                <b>{n} Punkte</b>
              </div>
            ))}
            <p className="hint">
              Nur Handkarten zählen.{' '}
              {joker === 25
                ? 'Ihr spielt mit der Mattel-Wertung.'
                : 'Ihr nutzt die Hausregel mit 20 Punkten für Joker.'}
            </p>
          </section>
          <section className="panel rule-text">
            <h2>
              <BookOpen />
              So spielt ihr
            </h2>
            <details open>
              <summary>Der Spielzug</summary>
              <p>
                Alle erhalten zehn Karten. Deckt eine Karte vom Stapel auf. Links vom Geber geht es los, dann
                im Uhrzeigersinn.
              </p>
              <ol>
                <li>Ziehe eine Karte vom verdeckten Stapel oder nimm die oberste offene Karte.</li>
                <li>
                  Du darfst deine aktuelle Phase vollständig auslegen. Pro Runde ist eine Phase möglich.
                </li>
                <li>Sobald du ausgelegt hast, darfst du bei allen passende Karten anlegen.</li>
                <li>Wirf zum Schluss eine Karte ab.</li>
              </ol>
            </details>
            <details>
              <summary>Kombinationen und Sonderkarten</summary>
              <p>
                Drilling, Vierling und Fünfling bestehen aus gleichwertigen Karten. Bei einer Folge müssen die
                Zahlen lückenlos aufsteigen. Für beides ist die Farbe egal. In Phase 8 zählt nur die Farbe.
              </p>
              <p>
                Ein Joker ersetzt eine Zahl oder Farbe und bleibt liegen. Mindestens eine echte Zahlenkarte
                muss dabei sein.
              </p>
              <p>
                Mit „Aussetzen“ bestimmst du, wer einmal pausiert. Dieselbe Person muss vor dem nächsten
                Aussetzen wieder am Zug gewesen sein. Aussetzen-Karten darfst du weder aufnehmen noch anlegen.
              </p>
            </details>
            <details>
              <summary>Rundenende und Wertung</summary>
              <p>
                Sobald eine Hand leer ist, endet die Runde. Diese Person bekommt 0 Punkte. Alle anderen zählen
                ihre restlichen Handkarten. Wenige Punkte sind gut.
              </p>
              <p>
                Wer ausgelegt hat, steigt eine Phase auf. Alle anderen versuchen es erneut. Die nächste Person
                im Uhrzeigersinn gibt.
              </p>
              <p>
                Wer zuerst die letzte Phase abschließt, gewinnt. Schaffen das mehrere zugleich, entscheidet
                ihre niedrigste Gesamtpunktzahl. Bei Gleichstand spielen nur die punktgleichen Besten die
                letzte Phase erneut. Die erste leere Hand gewinnt.
              </p>
            </details>
            <details>
              <summary>Kurzspiel und 10 Runden</summary>
              <p>Im Kurzspiel bestimmt ihr zu Beginn eine frühere Zielphase. Die Wertung bleibt gleich.</p>
              <p>
                Bei „10 Runden“ wechseln alle gemeinsam zur nächsten Phase, auch ohne auszulegen. Nach Runde
                10 gewinnt, wer die wenigsten Punkte hat. Bei Gleichstand nutzt der Spielblock ebenfalls ein
                Stechen.
              </p>
            </details>
            <a
              href="https://service.mattel.com/instruction-sheets/files/FFY05%20Phase%2010%20%5BEnglish_French_German_Italian_Dutch%5D%20%5B5LD%5D.PDF"
              target="_blank"
              rel="noreferrer"
            >
              Mattel-Anleitung (PDF, Deutsch) <ExternalLink size={16} />
            </a>
          </section>
        </div>
      </div>
      <Footer />
      {count && <Counter joker={joker} close={() => setCount(false)} />}
    </>
  )
}
