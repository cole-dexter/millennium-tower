import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { parseArchive } from './domain'
import type { Archive } from './domain'
import App from './App'
import './style.css'
import './comparisons.css'

function Loader() {
  const [archive, setArchive] = useState<Archive | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 18000)
    let active = true
    async function start() {
      try {
        const result = await fetch('/data/observations.json', {
          signal: controller.signal,
          credentials: 'omit',
        })
        if (!result.ok) throw new Error('The archive is unavailable.')
        const data = parseArchive(await result.json())
        if (active) setArchive(data)
      } catch (error) {
        if (active)
          setError(
            error instanceof Error && error.message === 'The archive contains no readings.'
              ? error.message
              : 'The survey archive could not be loaded or verified.',
          )
      } finally {
        clearTimeout(timer)
      }
    }
    void start()
    return () => {
      active = false
      clearTimeout(timer)
      controller.abort()
    }
  }, [attempt])
  if (archive) return <App data={archive} />
  return (
    <main className="loading" aria-live="polite">
      <img src="/tower.svg" width="46" height="46" alt="" />
      <h1>Millennium Tower Tracker</h1>
      {error ? (
        <>
          <p role="alert">{error}</p>
          <button
            onClick={() => {
              setError('')
              setAttempt(attempt + 1)
            }}
          >
            Try again
          </button>
          <a href="/data/observations.csv">Download CSV</a>
        </>
      ) : (
        <p>Loading survey history…</p>
      )}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<Loader />)
