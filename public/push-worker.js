// Von Workbox im bestehenden Offline-Worker geladen. Keine freien Texte oder
// Zieladressen übernehmen. Die ID verweist ausschließlich auf das eigene Gerät.
const validPushId = (id) => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id)

self.addEventListener('message', (event) => {
  if (event.data === 'phase10-push-ready') event.ports[0]?.postMessage('ready-test')
})

self.addEventListener('push', (event) => {
  let payload
  try {
    payload = event.data?.json()
  } catch {
    return
  }
  const test = payload?.type === 'test'
  if ((!test && payload?.type !== 'remind') || !validPushId(payload.id)) return
  event.waitUntil(
    self.registration.showNotification(test ? 'Phase 10 · Testnachricht' : 'Phase 10', {
      body: test
        ? 'Push funktioniert auf diesem Gerät. Du musst keine Punkte eintragen.'
        : 'Bitte trage deine Punkte ein. Tippe hier, um zum Spieltisch zurückzukehren.',
      icon: '/icon-192.png',
      lang: 'de',
      tag: (test ? 'phase10-test-' : 'phase10-') + payload.id,
      data: { id: payload.id },
    }),
  )
})

// Einen offenen Tab mit genau diesem Platz weiterverwenden. So gehen beim
// Antippen weder Entwürfe verloren noch wechseln fremde Partien die Ansicht.
function hasSeat(client, id) {
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    const finish = (found) => {
      clearTimeout(timer)
      channel.port1.close()
      resolve(found)
    }
    const timer = setTimeout(() => finish(false), 350)
    channel.port1.onmessage = (reply) => finish(reply.data === true)
    client.postMessage({ type: 'phase10-seat', id }, [channel.port2])
  })
}

async function returnToSeat(id) {
  const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  const found = await Promise.all(tabs.map((tab) => hasSeat(tab, id).catch(() => false)))
  const open = tabs[found.indexOf(true)]
  if (open && (await open.focus().catch(() => null))) return
  await self.clients.openWindow('/#push=' + id)
}

self.addEventListener('notificationclick', (event) => {
  const id = event.notification.data?.id
  event.notification.close()
  if (validPushId(id)) event.waitUntil(returnToSeat(id))
})
