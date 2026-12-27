import { Bell, BellOff, Check, LoaderCircle, Send, UserRound } from 'lucide-react'
import type { HostSeat } from './liveSeats'
import './seatPush.css'

export type HostPhones = {
  bySeat: Map<number, HostSeat>
  test: (id: number) => void
}

const feedback = {
  pending: 'Wird gesendet …',
  sent: 'Test versendet',
  failed: 'Test fehlgeschlagen',
  limited: 'Bitte kurz warten',
}

export function SeatPush({
  phones,
  seat,
  name,
  compact = false,
}: {
  phones: HostPhones
  seat: number
  name: string
  compact?: boolean
}) {
  const phone = phones.bySeat.get(seat)
  const enabled = phone?.push === 'active' || phone?.push === 'legacy'
  const Icon = !phone ? UserRound : enabled ? Bell : BellOff
  const result = phone?.test
  return (
    <div className="seat-push">
      <div className="push-state" aria-live="polite" aria-atomic="true">
        <span className={enabled ? 'push-enabled' : undefined}>
          <Icon size={15} aria-hidden="true" />
          {!phone ? 'Am Tisch' : enabled ? 'Push aktiv' : 'Push aus'}
        </span>
        {phone?.push === 'expired' && <small className="push-failed">Neu aktivieren</small>}
        {phone?.push === 'legacy' && <small>Update für Test nötig</small>}
        {result && (
          <small className={result === 'failed' || result === 'limited' ? 'push-failed' : undefined}>
            {feedback[result]}
          </small>
        )}
      </div>
      {phone?.push === 'active' && (
        <button
          type="button"
          className="test-push"
          disabled={!!result}
          aria-label={'Testnachricht an ' + name + ' senden'}
          title={'Testnachricht an ' + name + ' senden'}
          onClick={() => phones.test(phone.id)}
        >
          {result === 'pending' ? (
            <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />
          ) : result === 'sent' ? (
            <Check size={16} aria-hidden="true" />
          ) : (
            <Send size={15} aria-hidden="true" />
          )}
          {compact ? 'Test' : 'Test senden'}
        </button>
      )}
    </div>
  )
}
