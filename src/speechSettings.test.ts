import { describe, expect, it } from 'vitest'
import { localVoices, parseSettings, voiceFor } from './speechSettings'

const defaults = { voice: '', volume: 100, rate: 1 }
const custom = { voice: 'stimme-blau', volume: 63, rate: 1.3 }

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
    expect(parseSettings('{"volume":0,"rate":0.8}')).toEqual({ voice: '', volume: 0, rate: 0.8 })
    expect(parseSettings(JSON.stringify({ ...custom, voice: 1 }))).toEqual({ ...custom, voice: '' })
    for (const volume of [-1, 101, 42.5, '40', null]) {
      expect(parseSettings(JSON.stringify({ ...custom, volume }))).toEqual({ ...custom, volume: 100 })
    }
    for (const rate of [0.4, 2.1, 1.25, '1.2', null]) {
      expect(parseSettings(JSON.stringify({ ...custom, rate }))).toEqual({ ...custom, rate: 1 })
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
