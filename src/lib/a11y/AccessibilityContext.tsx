'use client'
import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react'

const CONTRAST_KEY = 'gs_high_contrast'
const MOTION_KEY = 'gs_reduced_motion'

interface AccessibilityContextValue {
  highContrast: boolean
  setHighContrast: (on: boolean) => void
  reducedMotion: boolean
  setReducedMotion: (on: boolean) => void
}

const AccessibilityContext = createContext<AccessibilityContextValue | null>(null)

// Mounted once in layout.tsx, same pattern as LanguageProvider -- reads
// a stored choice (falling back to the OS's own reduced-motion
// preference the first time there isn't one) and reflects it onto
// <html> as a data attribute for globals.css to key off.
export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const [highContrast, setHighContrastState] = useState(false)
  const [reducedMotion, setReducedMotionState] = useState(false)

  useEffect(() => {
    const storedContrast = window.localStorage.getItem(CONTRAST_KEY)
    setHighContrastState(storedContrast === '1')

    const storedMotion = window.localStorage.getItem(MOTION_KEY)
    setReducedMotionState(storedMotion === '1' || (storedMotion === null && window.matchMedia('(prefers-reduced-motion: reduce)').matches))
  }, [])

  useEffect(() => {
    document.documentElement.dataset.contrast = highContrast ? 'high' : ''
  }, [highContrast])

  useEffect(() => {
    document.documentElement.dataset.motion = reducedMotion ? 'reduced' : ''
  }, [reducedMotion])

  const setHighContrast = useCallback((on: boolean) => {
    setHighContrastState(on)
    window.localStorage.setItem(CONTRAST_KEY, on ? '1' : '0')
  }, [])

  const setReducedMotion = useCallback((on: boolean) => {
    setReducedMotionState(on)
    window.localStorage.setItem(MOTION_KEY, on ? '1' : '0')
  }, [])

  return (
    <AccessibilityContext.Provider value={{ highContrast, setHighContrast, reducedMotion, setReducedMotion }}>
      {children}
    </AccessibilityContext.Provider>
  )
}

export function useAccessibility(): AccessibilityContextValue {
  const ctx = useContext(AccessibilityContext)
  if (!ctx) throw new Error('useAccessibility must be used within AccessibilityProvider')
  return ctx
}
