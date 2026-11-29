import { useEffect, useState } from 'react'

export function AntigravityAvailability() {
  const [message, setMessage] = useState('Checking Antigravity history…')
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/antigravity/status', { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error()
        const status = await response.json() as { message: string }
        setMessage(status.message || 'Reload the Viewer to refresh the Antigravity conversation list.')
      })
      .catch(() => {
        if (!controller.signal.aborted) setMessage('Use the local Viewer server to read Antigravity history.')
      })
    return () => controller.abort()
  }, [])
  return <p className="px-3 py-2 text-xs text-stone-600" role="status">{message}</p>
}
