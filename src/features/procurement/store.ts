import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { CompanyScope, Order } from './model'

export type Activity = { id: string; date: string; message: string }
export type Theme = 'system' | 'light' | 'dark'
type Workspace = {
  authenticated: boolean
  company: CompanyScope
  imported: Order[]
  activity: Activity[]
  theme: Theme
  setTheme: (theme: Theme) => void
  compact: boolean
  setCompact: (compact: boolean) => void
  setCompany: (company: CompanyScope) => void
  setSession: (authenticated: boolean) => void
  importOrders: (orders: Order[]) => number
}
const entry = (message: string): Activity => ({ id: crypto.randomUUID(), date: new Date().toISOString(), message })
export const useWorkspace = create<Workspace>()(persist((set, get) => ({
  authenticated: false, company: 'all', imported: [], activity: [], compact: false, theme: 'system',
  setTheme: theme => set({ theme }),
  setCompact: compact => set({ compact }),
  setCompany: company => set({ company }),
  setSession: authenticated => set(state => ({ authenticated, activity: [entry(authenticated ? 'Signed in to the workspace' : 'Signed out of the workspace'), ...state.activity] })),
  importOrders: orders => {
    const state = get()
    const seen = new Set(state.imported.map(order => order.id))
    const accepted = orders.filter(order => {
      if (seen.has(order.id)) return false
      seen.add(order.id)
      return true
    })
    if (accepted.length) set({ imported: [...state.imported, ...accepted], activity: [entry('Imported ' + accepted.length + ' purchase orders'), ...state.activity] })
    return accepted.length
  },
}), { name: 'thm-procurement-v1' }))
