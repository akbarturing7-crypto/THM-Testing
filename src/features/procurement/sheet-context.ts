import { createContext, useContext } from 'react'
import type { Order } from './model'

export const SheetSource = createContext<{ live: boolean; orders: Order[] }>({ live: false, orders: [] })
export const useSheetSource = () => useContext(SheetSource)
