import { useLayoutEffect, useRef, useState } from 'react'

interface Feedback {
  message: string
  failed: boolean
}

interface ActionState {
  scope: number
  pending: boolean
  feedback: Feedback | null
}

export function useKanbanAction(scope = 0) {
  const owner = useRef<{ pending: boolean } | null>(null)
  const [state, setState] = useState<ActionState>({ scope, pending: false, feedback: null })
  if (state.scope !== scope) setState({ scope, pending: false, feedback: null })

  useLayoutEffect(() => {
    owner.current = { pending: false }
    return () => { owner.current = null }
  }, [scope])

  async function run(action: () => Promise<string | undefined>, failure: string) {
    const current = owner.current
    if (!current || current.pending) return
    current.pending = true
    setState({ scope, pending: true, feedback: null })

    try {
      const message = await action()
      const feedback = message ? { message, failed: false } : null
      if (owner.current === current) setState({ scope, pending: false, feedback })
    } catch {
      if (owner.current === current) setState({ scope, pending: false, feedback: { message: failure, failed: true } })
    } finally {
      current.pending = false
    }
  }

  return { pending: state.pending, feedback: state.feedback, run }
}
