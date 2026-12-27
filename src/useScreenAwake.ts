import { useEffect } from 'react'

export type ScreenMode = 'on' | 'off' | 'blocked'

// Beim Tabwechsel gibt der Browser den Wake Lock automatisch frei.
export function useScreenAwake(enabled: boolean, setMode: (value: ScreenMode) => void) {
  useEffect(() => {
    if (!enabled) return
    let active = true
    let lock: WakeLockSentinel | undefined
    async function request() {
      if (document.hidden || (lock && !lock.released)) return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (!active) {
          void next.release()
          return
        }
        lock = next
        next.addEventListener(
          'release',
          () => {
            if (active && !document.hidden && lock === next) setMode('blocked')
          },
          { once: true },
        )
      } catch {
        if (active && !document.hidden) setMode('blocked')
      }
    }
    void request()
    document.addEventListener('visibilitychange', request)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [enabled, setMode])
}
