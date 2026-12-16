import React, { useRef, useState } from 'react'

// For legacy actions without a component-level pending state. Handlers must
// return their promise so rejection, cancellation and success all unlock.
export function usePendingAction() {
  const running = useRef(false)
  const [pending, setPending] = useState(false)
  async function run(action, event) {
    event.preventDefault()
    if (running.current) return
    running.current = true
    setPending(true)
    try { await action(event) }
    catch (error) { window.alert(error?.message || 'Åtgärden misslyckades. Försök igen.') }
    finally { running.current = false; setPending(false) }
  }
  return { pending, run }
}

export function AsyncButton({ onClick, disabled, children, pendingLabel = 'Sparar…', ...props }) {
  const { pending, run } = usePendingAction()
  return <button type="button" {...props} aria-busy={pending} disabled={disabled || pending}
    onClick={event => run(onClick, event)}>{pending ? pendingLabel : children}</button>
}
