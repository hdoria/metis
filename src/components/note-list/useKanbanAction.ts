import { useLayoutEffect, useRef, useState } from 'react'

interface Feedback {
  message: string
  failed: boolean
}

export function useKanbanAction() {
  const owner = useRef<{ pending: boolean } | null>(null)
  const [pending, setPending] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)

  useLayoutEffect(() => {
    owner.current = { pending: false }
    return () => { owner.current = null }
  }, [])

  async function run(action: () => Promise<string | undefined>, failure: string) {
    const current = owner.current
    if (!current || current.pending) return
    current.pending = true
    setPending(true)
    setFeedback(null)

    try {
      const message = await action()
      if (owner.current === current && message) setFeedback({ message, failed: false })
    } catch {
      if (owner.current === current) setFeedback({ message: failure, failed: true })
    } finally {
      if (owner.current === current) {
        current.pending = false
        setPending(false)
      }
    }
  }

  return { pending, feedback, run }
}
