import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'
import { MessageChannel, type MessagePort } from 'node:worker_threads'
import { describe, expect, it, vi } from 'vitest'

const script = new Script(readFileSync(new URL('../public/push-worker.js', import.meta.url), 'utf8'))
const id = 'ab12'.repeat(8)
const extra = { title: 'Fremdtitel', body: 'Fremdtext', url: 'https://example.invalid/' }

function tab(seat: string) {
  return {
    focus: vi.fn(async () => true),
    postMessage(message: { type: string; id: string }, [port]: MessagePort[]) {
      port.postMessage(message.type === 'phase10-seat' && message.id === seat)
      port.close()
    },
  }
}

// Der unveränderte Worker läuft ohne Netzwerk, Push-Dienst oder Browserfenster.
function worker(...tabs: ReturnType<typeof tab>[]) {
  const handlers: Record<string, (event: unknown) => void> = {}
  const showNotification = vi
    .fn<(title: string, options: NotificationOptions) => Promise<void>>()
    .mockResolvedValue(undefined)
  const openWindow = vi.fn()
  const self = {
    registration: { showNotification },
    clients: { matchAll: async () => tabs, openWindow },
    addEventListener(type: string, handler: (event: unknown) => void) {
      handlers[type] = handler
    },
  }
  script.runInNewContext({ self, MessageChannel, setTimeout, clearTimeout })

  async function dispatch(type: string, props: object) {
    const tasks: Promise<unknown>[] = []
    handlers[type]({ ...props, waitUntil: (task: Promise<unknown>) => tasks.push(task) })
    await Promise.all(tasks)
  }
  return {
    showNotification,
    openWindow,
    push: (payload: unknown) => dispatch('push', { data: { json: () => payload } }),
    click: (data: unknown) => dispatch('notificationclick', { notification: { data, close: vi.fn() } }),
    dispatch,
  }
}

describe('Push-Worker', () => {
  it('trennt Testnachricht und Erinnerung und verwendet nur eigene Texte und Ziele', async () => {
    const sw = worker()
    await sw.push({ type: 'test', id, ...extra })
    await sw.push({ type: 'remind', id, ...extra })
    expect(sw.showNotification).toHaveBeenCalledTimes(2)
    const [[testTitle, test], [title, reminder]] = sw.showNotification.mock.calls
    expect(testTitle).toBe('Phase 10 · Testnachricht')
    expect(test.body).toContain('keine Punkte')
    expect(title).toBe('Phase 10')
    expect(reminder.body).toContain('Bitte trage deine Punkte ein.')
    expect(test.tag).not.toBe(reminder.tag)
    for (const options of [test, reminder]) {
      expect(options.tag).toContain(id)
      expect(options.data).toEqual({ id })
      expect(JSON.stringify(options)).not.toMatch(/Fremd|example\.invalid/)
    }
  })

  it('ignoriert unbekannte Typen, ungültige Kennungen und unlesbare Daten', async () => {
    const sw = worker()
    for (const type of ['test', 'remind']) {
      for (const bad of [null, 123, [id], id.slice(1), id + '0', 'z'.repeat(32)]) {
        await sw.push({ type, id: bad })
      }
    }
    for (const payload of [null, {}, { id }, { type: 'other', id }]) await sw.push(payload)
    await sw.dispatch('push', { data: { json: () => JSON.parse('{') } })
    expect(sw.showNotification).not.toHaveBeenCalled()
  })

  it('fokussiert nur den Tab, der den eigenen Platz bestätigt', async () => {
    const other = tab('f'.repeat(32))
    const own = tab(id)
    const sw = worker(other, own)
    await sw.click({ id, ...extra })
    expect(own.focus).toHaveBeenCalledOnce()
    expect(other.focus).not.toHaveBeenCalled()
    expect(sw.openWindow).not.toHaveBeenCalled()
  })

  it('öffnet ohne passenden Tab nur die lokale Rückkehradresse einer gültigen Kennung', async () => {
    const sw = worker()
    await sw.click({ id: extra.url })
    expect(sw.openWindow).not.toHaveBeenCalled()
    await sw.click({ id, ...extra })
    expect(sw.openWindow).toHaveBeenCalledExactlyOnceWith('/#push=' + id)
  })
})
