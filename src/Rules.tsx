import { useState } from 'react'
import { BookOpen, Calculator, ExternalLink, Layers, Minus, Plus } from 'lucide-react'
import { countPoints, type Rules } from './game'
import { Modal, Footer } from './ui'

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
    <div className="example">
      {phases[phase - 1].groups.map((group, g) => (
        <span key={g} className="row-cards">
          {group.map((value, i) => (
            <span key={i} className={'mini-card c' + (phase === 8 ? 2 : (i + g + phase) % 4)}>
              {value}
            </span>
          ))}
        </span>
      ))}
    </div>
  )
}

const cardTypes = (joker: Rules['joker']) =>
  [
    ['1–9', 'Zahlen 1 bis 9', 5],
    ['10+', 'Zahlen 10 bis 12', 10],
    ['↷', 'Aussetzen', 15],
    ['★', 'Joker', joker],
  ] as const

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
  const [values, setValues] = useState([0, 0, 0, 0])
  const total = countPoints(values, joker)
  const amount = values.reduce((a, b) => a + b, 0)
  function change(index: number, diff: number) {
    setValues(values.map((v, i) => (i === index ? v + diff : v)))
  }
  return (
    <Modal title="Punkterechner" close={close}>
      <p className="muted break-words">{name ? 'Restkarten von ' + name : 'Zähle die übrigen Handkarten.'}</p>
      {cardTypes(joker).map(([label, desc, n], i) => (
        <div className="count-row" key={label}>
          <span className={'mini-card c' + i}>{label}</span>
          <span className="grow">
            {desc}
            <small>je {n} Punkte</small>
          </span>
          <button
            className="icon-btn"
            disabled={!values[i]}
            onClick={() => change(i, -1)}
            aria-label={desc + ' weniger'}
          >
            <Minus size={19} />
          </button>
          <strong>{values[i]}</strong>
          <button
            className="icon-btn"
            disabled={amount >= 10}
            onClick={() => change(i, 1)}
            aria-label={desc + ' mehr'}
          >
            <Plus size={19} />
          </button>
        </div>
      ))}
      <div className="section-title my-5">
        <span>{amount} von 10 Karten</span>
        <h2 aria-live="polite">{total} Punkte</h2>
      </div>
      {apply ? (
        <button className="primary w-full" onClick={() => apply(total)}>
          {total} Punkte übernehmen
        </button>
      ) : (
        <button className="secondary w-full" onClick={() => setValues([0, 0, 0, 0])}>
          Zurücksetzen
        </button>
      )}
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
