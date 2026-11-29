import { useEffect, useState } from 'react'
import type { AntigravityRecordRef } from '../../types/session'
import { DeferredDetails } from './DeferredDetails'

export function AntigravitySourceRecord({ reference }: { reference: AntigravityRecordRef }) {
  return (
    <DeferredDetails className="ml-6 my-2 text-[11px] text-stone-500">
      <summary className="cursor-pointer">
        Original step {reference.step}{reference.clipped ? ' · preview shortened' : ''}
      </summary>
      {() => <OriginalBody reference={reference} />}
    </DeferredDetails>
  )
}

function OriginalBody({ reference: { sessionId, step, revision } }: { reference: AntigravityRecordRef }) {
  const [result, setResult] = useState<{ text: string; error: boolean }>()
  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ id: sessionId, step: String(step), revision })
    fetch(`/api/antigravity/original?${params}`, { signal: controller.signal })
      .then(async response => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error ?? 'Original step unavailable.')
        setResult({ text: JSON.stringify(data.record, null, 2), error: false })
      })
      .catch(error => {
        if (!controller.signal.aborted) setResult({ text: error.message, error: true })
      })
    return () => controller.abort()
  }, [revision, sessionId, step])

  if (!result) return <p role="status">Loading original step…</p>
  if (result.error) return <p role="alert">{result.text}</p>
  return <pre className="p-3 whitespace-pre-wrap break-words max-h-80 overflow-auto bg-stone-50">{result.text}</pre>
}
