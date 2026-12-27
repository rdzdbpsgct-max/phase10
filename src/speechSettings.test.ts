import { describe, expect, it } from 'vitest'
import {
  hasContent,
  localVoices,
  parseSettings,
  pauseFor,
  pauseOptions,
  voiceFor,
  type AnnouncementContent,
  type SpeechSettings,
} from './speechSettings'

const defaults: SpeechSettings = {
  voice: '',
  volume: 100,
  rate: 1,
  content: { winner: true, standings: 'leaders', points: false, phases: false, dealer: true, first: true },
  order: ['winner', 'standings', 'points', 'phases', 'dealer', 'first'],
  pause: 0,
  pauses: {},
}
const previous = { voice: 'stimme-blau', volume: 63, rate: 1.3 }
const custom: SpeechSettings = {
  ...previous,
  content: { winner: false, standings: 'all', points: true, phases: true, dealer: false, first: false },
  order: ['points', 'phases', 'dealer', 'first', 'standings', 'winner'],
  pause: 1.5,
  pauses: { standings: 0, phases: 5 },
}

describe('Gespeicherte Spracheinstellungen', () => {
  it('verwendet bei fehlenden oder unlesbaren Daten die Standardwerte', () => {
    for (const raw of [null, '', '{', 'null', '[]', '{}', 'false']) {
      expect(parseSettings(raw)).toEqual(defaults)
    }
  })

  it('behält gültige Werte einschließlich Stummschaltung und aller Tempostufen', () => {
    for (let step = 5; step <= 20; step++) {
      const settings = { ...custom, volume: step === 5 ? 0 : custom.volume, rate: step / 10 }
      expect(parseSettings(JSON.stringify(settings))).toEqual(settings)
    }
  })

  it('ersetzt nur die fehlende oder ungültige Einstellung', () => {
    expect(parseSettings('{"volume":0,"rate":0.8}')).toEqual({ ...defaults, volume: 0, rate: 0.8 })
    expect(parseSettings(JSON.stringify({ ...custom, voice: 1 }))).toEqual({ ...custom, voice: '' })
    for (const volume of [-1, 101, 42.5, '40', null]) {
      expect(parseSettings(JSON.stringify({ ...custom, volume }))).toEqual({ ...custom, volume: 100 })
    }
    for (const rate of [0.4, 2.1, 1.25, '1.2', null]) {
      expect(parseSettings(JSON.stringify({ ...custom, rate }))).toEqual({ ...custom, rate: 1 })
    }
  })
})

describe('Ansageinhalte', () => {
  const empty: AnnouncementContent = {
    winner: false,
    standings: 'off',
    points: false,
    phases: false,
    dealer: false,
    first: false,
  }

  it('übernimmt vorhandene Stimme, Lautstärke und Tempo aus Speicherständen ohne Inhalte', () => {
    expect(parseSettings(JSON.stringify(previous))).toEqual({ ...defaults, ...previous })
  })

  it('ergänzt fehlende und ungültige Inhaltsfelder einzeln', () => {
    const content = { winner: false, standings: 'top3', points: 1, phases: true, first: 'false' }
    expect(parseSettings(JSON.stringify({ ...previous, content }))).toEqual({
      ...defaults,
      ...previous,
      content: { ...defaults.content, winner: false, phases: true },
    })
  })

  it('setzt bei vollständig deaktivierten oder beschädigten Inhalten nur die Inhalte zurück', () => {
    expect(hasContent(empty)).toBe(false)
    for (const content of [empty, null, false, 'all', []]) {
      expect(parseSettings(JSON.stringify({ ...custom, content }))).toEqual({
        ...custom,
        content: defaults.content,
      })
    }
  })

  it('akzeptiert jede einzelne Ansageoption und beide Ranglistenvarianten', () => {
    const choices: Partial<AnnouncementContent>[] = [
      { winner: true },
      { standings: 'leaders' },
      { standings: 'all' },
      { points: true },
      { phases: true },
      { dealer: true },
      { first: true },
    ]
    for (const choice of choices) {
      const content = { ...empty, ...choice }
      expect(hasContent(content)).toBe(true)
      expect(parseSettings(JSON.stringify({ ...previous, content })).content).toEqual(content)
    }
  })
})

describe('Reihenfolge und Pausen', () => {
  it('ergänzt ältere Einstellungen ohne die bisherige Auswahl zu ändern', () => {
    const old = { ...previous, content: custom.content }
    expect(parseSettings(JSON.stringify(old))).toEqual({ ...defaults, ...old })
  })

  it('übernimmt nur vollständige Reihenfolgen mit jedem Eintrag genau einmal', () => {
    expect(parseSettings(JSON.stringify(custom))).toEqual(custom)
    const tail = custom.order.slice(1)
    const invalid = [null, 'winner', [], tail, [...custom.order, 'first'], ['first', ...tail], ['x', ...tail]]
    for (const order of invalid) {
      expect(parseSettings(JSON.stringify({ ...custom, order }))).toEqual({
        ...custom,
        order: defaults.order,
      })
    }
  })

  it('erlaubt für alle Pausen halbe Sekunden von 0 bis 5 einschließlich', () => {
    expect(pauseOptions).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5])
    for (const pause of pauseOptions) {
      const settings = { ...custom, pause, pauses: { first: pause } }
      expect(parseSettings(JSON.stringify(settings))).toEqual(settings)
    }
  })

  it('behält eine ausdrücklich gewählte Null und verwendet sonst die allgemeine Pause', () => {
    const settings = parseSettings(JSON.stringify(custom))
    expect(pauseFor(settings, 'standings')).toBe(0)
    expect(pauseFor(settings, 'phases')).toBe(5)
    expect(pauseFor(settings, 'points')).toBe(1.5)
  })

  it('verwirft ungültige Pausen einzeln und ignoriert fremde Felder', () => {
    for (const invalid of [-0.5, 5.5, 1.25, '1.5', false, null]) {
      const pauses = { ...custom.pauses, winner: invalid, unknown: 2, constructor: 1 }
      const settings = parseSettings(JSON.stringify({ ...custom, pause: invalid, pauses }))
      expect(settings).toEqual({ ...custom, pause: 0 })
    }
    for (const pauses of [null, 1, '2', [0, 1]]) {
      expect(parseSettings(JSON.stringify({ ...custom, pauses }))).toEqual({ ...custom, pauses: {} })
    }
  })
})

function voice(voiceURI: string, lang: string, name = voiceURI, localService = true): SpeechSynthesisVoice {
  return { voiceURI, lang, name, localService, default: false }
}

describe('Lokale deutsche Stimmen', () => {
  const blue = voice('stimme-blau', 'de_AT', 'Blau')
  const red = voice('stimme-rot', 'de', 'Rot')
  const green = voice('stimme-gruen', 'de-CH', 'Grün')

  it('filtert vor dem Entfernen doppelter URIs und erhält die Reihenfolge', () => {
    const voices = [
      { ...blue, localService: false },
      blue,
      voice('gelb', 'en-DE'),
      red,
      { ...blue, name: 'Blau 2' },
      voice('grau', 'den'),
      green,
    ]
    expect(localVoices(voices)).toEqual([blue, red, green])
  })

  it('unterscheidet Stimmen ohne URI nach Sprache und Namen', () => {
    const first = voice('', 'de-DE', 'Orange')
    const otherRegion = voice('', 'de-AT', 'Orange')
    const otherName = voice('', 'de-DE', 'Violett')
    expect(localVoices([first, otherRegion, { ...first }, otherName])).toEqual([
      first,
      otherRegion,
      otherName,
    ])
  })

  it('wählt die gespeicherte URI, ersatzweise die erste verfügbare Stimme', () => {
    const voices = [red, blue, green]
    expect(voiceFor(voices, custom.voice)).toBe(blue)
    expect(voiceFor(voices, '')).toBe(red)
    expect(voiceFor(voices, 'entfernt')).toBe(red)
    expect(voiceFor([], custom.voice)).toBeUndefined()
  })
})
