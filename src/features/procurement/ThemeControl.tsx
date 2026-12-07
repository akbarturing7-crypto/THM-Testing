import { useLayoutEffect } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { useWorkspace } from './store'
import type { Theme } from './store'

export function ThemeControl({ labelled = false }: { labelled?: boolean }) {
  const theme = useWorkspace(state => state.theme)
  const setTheme = useWorkspace(state => state.setTheme)
  const Icon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor

  return <label className={labelled ? 'field theme-field' : 'theme-control'} title={labelled ? undefined : 'Appearance'}>
    {labelled ? 'Appearance' : <Icon size={17} aria-hidden="true" />}
    <select aria-label={labelled ? undefined : 'Appearance'} value={theme} onChange={event => setTheme(event.target.value as Theme)}>
      <option value="system">System</option>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
    </select>
  </label>
}

export function ApplyTheme() {
  const theme = useWorkspace(state => state.theme)
  useLayoutEffect(() => {
    const preference = window.matchMedia('(prefers-color-scheme: dark)')
    const update = () => {
      const current = theme === 'system' ? preference.matches ? 'dark' : 'light' : theme
      document.documentElement.dataset.theme = current
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', current === 'dark' ? '#141e31' : '#f7f9fc')
    }
    update()
    if (theme === 'system') {
      preference.addEventListener('change', update)
      return () => preference.removeEventListener('change', update)
    }
  }, [theme])
  return null
}
