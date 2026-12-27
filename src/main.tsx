import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/outfit'
import './styles.css'
import App from './App'
import { Spectator } from './Live'
import { resolvePush } from './pushPhone'

function Root() {
  const [hash, setHash] = useState(() => resolvePush(location.hash))
  useEffect(() => {
    const change = () => setHash(resolvePush(location.hash))
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  return hash.startsWith('#live') ? <Spectator key={hash} hash={hash} /> : <App />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
