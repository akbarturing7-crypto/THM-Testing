export const headers = ['THM PO', 'Date', 'Supplier / 012708', 'Description', 'Reg Number', 'Job No', 'Employee', 'Status', 'Delivery Docket', '€€ exc VAT', 'INVOICE Ref'] as const
export const workspaceHeaders = headers.filter(header => header !== 'Status')
export type Header = typeof headers[number]
export type SourceRow = Record<Header, string>
export type Company = 'THM' | 'KLS'
export type CompanyScope = Company | 'all'
export type Order = {
  id: string
  company: Company
  origin: 'import' | 'sheet'
  source: SourceRow
  date: string
  amount: number | null
  invoices: string[]
}
export const orderId = (company: Company, po: string) => company + ':' + po.trim().toUpperCase()
export const dateKey = (date: Date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
export const irishDate = (date: string) => date ? date.split('-').reverse().join('/') : '—'
export const euro = (amount: number | null) => amount === null ? 'No payment recorded' : new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' }).format(amount)
export const paidAmountLabel = (order: Order) =>
  order.amount === null && order.source[headers[9]].trim() ? 'Amount needs review' : euro(order.amount)
export class InvalidPurchaseAmount extends Error {}
export function normalise(source: SourceRow, company: Company, origin: Order['origin']): Order {
  const rawDate = source.Date.trim()
  const irish = rawDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  const date = irish ? [irish[3], irish[2].padStart(2, '0'), irish[1].padStart(2, '0')].join('-') : rawDate
  const parsedDate = new Date(date + 'T12:00:00')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsedDate.getTime()) || dateKey(parsedDate) !== date) throw new Error('Enter a valid date (DD/MM/YYYY).')
  if (!source['THM PO'].trim()) throw new Error('A purchase order number is required.')
  const cost = source['€€ exc VAT'].trim().replace(/^€\s*/, '').replaceAll(',', '')
  if (cost && (!/^-?\d+(\.\d{1,2})?$/.test(cost) || !Number.isFinite(Number(cost)))) throw new InvalidPurchaseAmount('Enter a monetary amount or leave it blank.')
  return { id: orderId(company, source['THM PO']), company, origin, source, date, amount: cost ? Number(cost) : null,
    invoices: [...new Set(source['INVOICE Ref'].split(/[\n\r,;]+/).map(ref => ref.trim()).filter(Boolean))] }
}
export type Range = { from: string; to: string }
export const periods = ['All dates', 'Today', 'This week', 'Last week', 'This month', 'Last month', 'This year', 'Custom date range'] as const
export type Period = typeof periods[number]
export function periodRange(period: Period, now = new Date()): Range {
  const year = now.getFullYear()
  const month = now.getMonth()
  const day = now.getDate()
  const week = day - (now.getDay() + 6) % 7
  const bounds: Partial<Record<Period, [Date, Date]>> = {
    Today: [now, now],
    'This week': [new Date(year, month, week), new Date(year, month, week + 6)],
    'Last week': [new Date(year, month, week - 7), new Date(year, month, week - 1)],
    'This month': [new Date(year, month, 1), new Date(year, month + 1, 0)],
    'Last month': [new Date(year, month - 1, 1), new Date(year, month, 0)],
    'This year': [new Date(year, 0, 1), new Date(year, 11, 31)],
  }
  const range = bounds[period]
  return range ? { from: dateKey(range[0]), to: dateKey(range[1]) } : { from: '', to: '' }
}
export type Filters = Range & { search: string; company: CompanyScope; employee: string; supplier: string; job: string; invoice: string; paidOnly: boolean }
export const emptyFilters: Filters = { from: '', to: '', search: '', company: 'all', employee: '', supplier: '', job: '', invoice: '', paidOnly: false }
export function filterOrders(orders: Order[], filters: Partial<Filters>) {
  const search = filters.search?.trim().toLowerCase()
  return orders.filter(order => {
    const row = order.source
    return (!filters.company || filters.company === 'all' || order.company === filters.company)
      && (!filters.from || order.date >= filters.from) && (!filters.to || order.date <= filters.to)
      && (!filters.employee || row.Employee === filters.employee) && (!filters.supplier || row[headers[2]] === filters.supplier)
      && (!filters.job || row['Job No'] === filters.job)
      && (!filters.paidOnly || isPaid(order))
      && (!filters.invoice || (filters.invoice === 'present') === Boolean(order.invoices.length))
      && (!search || [order.company, ...workspaceHeaders.map(header => row[header])].some(value => value.toLowerCase().includes(search)))
  })
}
export const total = (orders: Order[]) => orders.some(order => order.amount !== null)
  ? orders.reduce((cents, order) => cents + Math.round((order.amount ?? 0) * 100), 0) / 100 : null
export const isPaid = (order: Order) => order.amount !== null

export function summarisePaid(orders: Order[]) {
  const paid = orders.filter(isPaid)
  const paidWithoutReference = paid.filter(order => order.invoices.length === 0)
  return {
    amount: total(paid),
    paidOrders: paid.length,
    unconfirmedOrders: orders.length - paid.length,
    withoutReferenceAmount: total(paidWithoutReference),
    paidWithoutReference: paidWithoutReference.length,
  }
}
export const unique = (orders: Order[], key: Header) => [...new Set(orders.map(order => order.source[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'en-IE', { numeric: true }))
export function groupOrders(orders: Order[], getKey: (order: Order) => string) {
  const groups = new Map<string, Order[]>()
  for (const order of orders) {
    const key = getKey(order) || 'Unassigned'
    const group = groups.get(key)
    if (group) group.push(order)
    else groups.set(key, [order])
  }
  return [...groups].map(([name, rows]) => ({ name, rows, amount: total(rows) }))
}

export const spendingGroups = (orders: Order[], column: typeof headers[number]) => groupOrders(orders, order => order.source[column]).sort((a, b) => (b.amount ?? -Infinity) - (a.amount ?? -Infinity))
export const companies: [string, string][] = [['all', 'All Companies'], ['THM', 'THM'], ['KLS', 'KLS']]
