export type SpeechSettings = { voice: string; volume: number; rate: number }

export const defaults: SpeechSettings = { voice: '', volume: 100, rate: 1 }
const key = 'spielblock-stimme-v1'

export function parseSettings(raw: string | null): SpeechSettings {
  if (!raw) return defaults
  try {
    const { voice, volume, rate } = JSON.parse(raw)
    return {
      voice: typeof voice === 'string' ? voice : defaults.voice,
      volume: Number.isInteger(volume) && volume >= 0 && volume <= 100 ? volume : defaults.volume,
      rate:
        typeof rate === 'number' && rate >= 0.5 && rate <= 2 && Number.isInteger(rate * 10)
          ? rate
          : defaults.rate,
    }
  } catch {
    return defaults
  }
}

export function readSettings() {
  try {
    return parseSettings(localStorage.getItem(key))
  } catch {
    return defaults
  }
}

export function storeSettings(settings: SpeechSettings) {
  try {
    localStorage.setItem(key, JSON.stringify(settings))
  } catch {
    // Auch ohne lokalen Speicher bleibt die Wahl im geöffneten Fenster wirksam.
  }
}

export function voiceId(voice: SpeechSynthesisVoice) {
  return voice.voiceURI || [voice.lang, voice.name].join(':')
}

export function localVoices(voices: SpeechSynthesisVoice[]) {
  const ids = new Set<string>()
  return voices.filter((voice) => {
    if (!voice.localService || !/^de(-|_|$)/i.test(voice.lang)) return false
    const id = voiceId(voice)
    if (ids.has(id)) return false
    ids.add(id)
    return true
  })
}

export function voiceFor(voices: SpeechSynthesisVoice[], id: string) {
  return voices.find((voice) => voiceId(voice) === id) ?? voices[0]
}
