'use client'

import { useEffect, useState } from 'react'
import { MAINTENANCE_MESSAGE, submitFailureMessage } from './submit-failure'

/** Para las páginas de error: pregunta una vez si la caída es la ventana de actualización. */
export function useMaintenance(): boolean {
  const [on, setOn] = useState(false)
  useEffect(() => {
    void submitFailureMessage().then((m) => setOn(m === MAINTENANCE_MESSAGE))
  }, [])
  return on
}
