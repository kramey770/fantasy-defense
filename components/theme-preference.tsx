'use client'

import { useEffect, useRef, useState } from 'react'

export type ThemePreference = 'system' | 'light' | 'dark'

const STORAGE_KEY = 'famous-theme-preference'

function isThemePreference(value: string | null): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark'
}

function applyTheme(preference: ThemePreference) {
  const isDark = preference === 'dark'
    || (preference === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  const theme = isDark ? 'dark' : 'light'
  document.documentElement.dataset.theme = theme
  document.documentElement.style.colorScheme = theme
}

export function ThemePreferenceControl() {
  const [preference, setPreference] = useState<ThemePreference>('system')
  const [storageError, setStorageError] = useState(false)
  const preferenceRef = useRef(preference)

  useEffect(() => {
    let storedPreference: string | null = null
    try {
      storedPreference = window.localStorage.getItem(STORAGE_KEY)
    } catch {
      setStorageError(true)
    }

    const initialPreference = isThemePreference(storedPreference) ? storedPreference : 'system'
    preferenceRef.current = initialPreference
    setPreference(initialPreference)
    applyTheme(initialPreference)

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const handleSystemChange = () => {
      if (preferenceRef.current === 'system') applyTheme('system')
    }
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return
      const nextPreference = isThemePreference(event.newValue) ? event.newValue : 'system'
      preferenceRef.current = nextPreference
      setPreference(nextPreference)
      applyTheme(nextPreference)
    }

    mediaQuery.addEventListener('change', handleSystemChange)
    window.addEventListener('storage', handleStorageChange)
    return () => {
      mediaQuery.removeEventListener('change', handleSystemChange)
      window.removeEventListener('storage', handleStorageChange)
    }
  }, [])

  function updatePreference(value: string) {
    if (!isThemePreference(value)) return
    preferenceRef.current = value
    setPreference(value)
    applyTheme(value)
    setStorageError(false)
    try {
      window.localStorage.setItem(STORAGE_KEY, value)
    } catch {
      setStorageError(true)
    }
  }

  return (
    <div className="theme-control">
      <label htmlFor="famous-theme-select">Appearance</label>
      <select
        id="famous-theme-select"
        value={preference}
        onChange={(event) => updatePreference(event.target.value)}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
      {storageError && <span className="theme-storage-error" role="status">Preference could not be saved.</span>}
    </div>
  )
}
