export type AnnouncementContent = {
  winner: boolean
  standings: 'off' | 'leaders' | 'all'
  points: boolean
  phases: boolean
  dealer: boolean
  first: boolean
}

export type SpeechSettings = { voice: string; volume: number; rate: number; content: AnnouncementContent }

export const defaults: SpeechSettings = {
  voice: '',
  volume: 100,
  rate: 1,
  content: { winner: true, standings: 'leaders', points: false, phases: false, dealer: true, first: true },
}
const key = 'spielblock-stimme-v1'

export function hasContent(content: AnnouncementContent): boolean {
  const { winner, standings, points, phases, dealer, first } = content
  return winner || standings !== 'off' || points || phases || dealer || first
}

function parseContent(value: unknown): AnnouncementContent {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return defaults.content
  const fields = value as Record<string, unknown>
  const flag = (key: Exclude<keyof AnnouncementContent, 'standings'>) =>
    typeof fields[key] === 'boolean' ? fields[key] : defaults.content[key]
  const { standings } = fields
  const content: AnnouncementContent = {
    winner: flag('winner'),
    standings:
      standings === 'off' || standings === 'leaders' || standings === 'all'
        ? standings
        : defaults.content.standings,
    points: flag('points'),
    phases: flag('phases'),
    dealer: flag('dealer'),
    first: flag('first'),
  }
  return hasContent(content) ? content : defaults.content
}

export function parseSettings(raw: string | null): SpeechSettings {
  if (!raw) return defaults
  try {
    const { voice, volume, rate, content } = JSON.parse(raw)
    return {
      voice: typeof voice === 'string' ? voice : defaults.voice,
      volume: Number.isInteger(volume) && volume >= 0 && volume <= 100 ? volume : defaults.volume,
      rate:
        typeof rate === 'number' && rate >= 0.5 && rate <= 2 && Number.isInteger(rate * 10)
          ? rate
          : defaults.rate,
      content: parseContent(content),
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
