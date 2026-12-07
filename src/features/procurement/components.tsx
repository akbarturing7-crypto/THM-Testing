import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, ChevronsUpDown, ChevronLeft, ChevronRight, Columns3, SlidersHorizontal, Download, Search } from 'lucide-react'
import { getPaginationRowModel, getSortedRowModel, useLegacyTable } from '@tanstack/react-table/legacy'
import type { LegacyColumnDef } from '@tanstack/react-table/legacy'
import { flexRender } from '@tanstack/react-table/flex-render'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { companies, spendingGroups, dateKey, emptyFilters, euro, groupOrders, headers, irishDate, isPaid, paidAmountLabel, periodRange, periods, total, unique } from './model'
import { useWorkspace } from './store'
import type { Filters, Order, Period, Range } from './model'
import { exportOrders } from './files'
import type { ExportView } from './files'

export function PageTitle({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return <div className="page-title"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{children}</div>
}
export function Panel({ title, children, actions }: { title?: string; children: ReactNode; actions?: ReactNode }) {
  return <section className="panel">{(title || actions) && <div className="panel-title">{title && <h2>{title}</h2>}{actions && <div className="panel-actions">{actions}</div>}</div>}{children}</section>
}
export function Empty({ children = 'No purchase orders match these filters.' }: { children?: ReactNode }) {
  return <p className="empty" role="status">{children}</p>
}
export function SelectField({ label, value, options, onChange }: { label: string; value: string; options: (string | [string, string])[]; onChange: (value: string) => void }) {
  return <label className="field">{label}<select value={value} onChange={event => onChange(event.target.value)}>{options.map(option => {
    const [key, text] = typeof option === 'string' ? [option, option] : option
    return <option key={key} value={key}>{text}</option>
  })}</select></label>
}

export function DateFields({ range, onChange }: { range: Range; onChange: (range: Range) => void }) {
  return <><label className="field">From<input type="date" value={range.from} max={range.to || undefined} onChange={event => onChange({ ...range, from: event.target.value })} /></label>
    <label className="field">To<input type="date" value={range.to} min={range.from || undefined} onChange={event => onChange({ ...range, to: event.target.value })} /></label></>
}
export function DatePeriod({ period, range, onChange }: { period: Period; range: Range; onChange: (period: Period, range: Range) => void }) {
  return <div className="controls"><SelectField label="Date range" value={period} options={[...periods]} onChange={value => onChange(value as Period, periodRange(value as Period))} />
    {period === 'Custom date range' && <DateFields range={range} onChange={value => onChange(period, value)} />}</div>
}
export function PaidAmountsFilter({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className="setting paid-filter"><input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} /> Paid amounts only</label>
}
export function FilterBar({ orders, filters, onChange, hide = [], dates = true }: { orders: Order[]; filters: Filters; onChange: (filters: Filters) => void; hide?: (keyof Filters)[]; dates?: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const filterOptionsId = useId()
  const activeOptions = [filters.from || filters.to, filters.employee, filters.supplier, filters.job, filters.invoice].filter(Boolean).length
  const company = useWorkspace(state => state.company)
  const setCompany = useWorkspace(state => state.setCompany)
  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => onChange({ ...filters, [key]: value })
  const select = (key: 'employee' | 'supplier' | 'job' | 'invoice', label: string, values: (string | [string, string])[]) =>
    !hide.includes(key) && <SelectField label={label} value={filters[key]} options={[[ '', 'All' ], ...values]} onChange={value => set(key, value)} />
  return <div className="controls filters">
    {!hide.includes('company') && <SelectField label="Company" value={company} options={companies} onChange={value => {
      setCompany(value as Filters['company'])
      onChange({ ...filters, employee: '', supplier: '', job: '' })
    }} />}
    <label className="field">Search<div className="search"><Search size={16} /><input type="search" placeholder="Search purchase orders" value={filters.search} onChange={event => set('search', event.target.value)} /></div></label>
    {!hide.includes('paidOnly') && <PaidAmountsFilter checked={filters.paidOnly} onChange={value => set('paidOnly', value)} />}
    <button className="quiet mobile-filter-toggle" aria-expanded={expanded} aria-controls={filterOptionsId} onClick={() => setExpanded(!expanded)}>
      <SlidersHorizontal size={15} aria-hidden="true" /> {expanded ? 'Hide filters' : 'More filters'}{activeOptions > 0 && ' (' + activeOptions + ' active)'}
    </button>
    <div id={filterOptionsId} className={'filter-options' + (expanded ? ' is-expanded' : '')}>
    {dates && <DateFields range={filters} onChange={range => onChange({ ...filters, ...range })} />}
    {select('employee', 'Employee', unique(orders, 'Employee'))}
    {select('supplier', 'Supplier', unique(orders, headers[2]))}
    {select('job', 'Job number', unique(orders, 'Job No'))}
    {select('invoice', 'Invoice references', [['present', 'With references'], ['missing', 'Reference not recorded']])}
    <button className="quiet" onClick={() => onChange(emptyFilters)}>Clear filters</button>
    </div>
  </div>
}
export function OrderLink({ order }: { order: Order }) {
  return <Link className="record-link" to={'/purchase-orders/' + encodeURIComponent(order.id)}>{order.source['THM PO']}</Link>
}
export function Exports({ orders, name, view }: { orders: Order[]; name: string; view?: ExportView }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(format: 'csv' | 'xlsx') {
    setBusy(true)
    setError('')
    try { await exportOrders(orders, format, name, view) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Export failed.') }
    finally { setBusy(false) }
  }
  return <div className="exports"><button disabled={busy || !orders.length} onClick={() => void run('csv')}><Download size={15} /> CSV</button><button disabled={busy || !orders.length} onClick={() => void run('xlsx')}><Download size={15} /> Excel</button>{busy && <span role="status">Preparing export…</span>}{error && <span role="alert">{error}</span>}</div>
}
const columns: LegacyColumnDef<Order>[] = [
  { id: 'po', header: 'PO number', accessorFn: order => order.source['THM PO'], cell: ({ row }) => <OrderLink order={row.original} />, enableHiding: false },
  { id: 'cost', header: 'Paid excl. VAT', accessorFn: order => order.amount ?? undefined, sortUndefined: 'last',
    cell: ({ row }) => <span className={isPaid(row.original) ? 'amount-value' : 'amount-note'}>{paidAmountLabel(row.original)}</span> },
  { id: 'date', header: 'Date', accessorFn: order => order.date, cell: ({ row }) => irishDate(row.original.date), sortFn: 'text' },
  { id: 'company', header: 'Company', accessorFn: order => order.company },
  { id: 'supplier', header: 'Supplier', accessorFn: order => order.source[headers[2]] },
  { id: 'employee', header: 'Employee', accessorFn: order => order.source.Employee },
  { id: 'job', header: 'Job number', accessorFn: order => order.source['Job No'] },
  { id: 'invoices', header: 'Invoice references', accessorFn: order => order.invoices.join(', '), cell: ({ row }) => {
    const order = row.original
    return order.invoices.length ? order.invoices.join(', ')
      : <span className={isPaid(order) ? 'status amber' : 'status neutral'}>Reference not recorded</span>
  } },
  { id: 'description', header: 'Description', accessorFn: order => order.source.Description },
  { id: 'reg', header: 'Registration', accessorFn: order => order.source['Reg Number'] },
  { id: 'docket', header: 'Delivery docket', accessorFn: order => order.source['Delivery Docket'] },
]
const invoiceColumns = columns
  .filter(column => column.id && !['description', 'reg', 'docket'].includes(column.id))
  .map(column => column.id === 'cost' ? { ...column, header: 'Paid PO amount excl. VAT' } : column)

export function OrdersTable({ orders, simple = false, initiallyHidden = [], showTotals = true, emptyMessage, invoiceView = false }: {
  orders: Order[]; simple?: boolean; initiallyHidden?: string[]; showTotals?: boolean; emptyMessage?: string; invoiceView?: boolean
}) {
  const name = invoiceView ? 'Invoice references' : 'Purchase orders'
  const table = useLegacyTable({
    data: orders, columns: invoiceView ? invoiceColumns : columns, getRowId: order => order.id,
    getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      sorting: [{ id: 'date', desc: true }], pagination: { pageIndex: 0, pageSize: invoiceView ? 25 : 10 },
      columnVisibility: { description: false, reg: false, docket: false, invoices: invoiceView, ...Object.fromEntries(initiallyHidden.map(id => [id, false])) },
    },
  })
  const { pageIndex, pageSize } = table.getState().pagination

  return <>
    {!simple && <div className="table-tools">
      {showTotals && <span><strong>{orders.length}</strong> purchase orders · <strong>{euro(total(orders))}</strong> paid excl. VAT</span>}
      <details className="columns-menu"><summary><Columns3 size={15} /> Columns</summary><div>
        {table.getAllLeafColumns().filter(column => column.getCanHide()).map(column =>
          <label key={column.id}><input type="checkbox" checked={column.getIsVisible()} onChange={column.getToggleVisibilityHandler()} /> {String(column.columnDef.header)}</label>)}
      </div></details>
    </div>}
    {!orders.length ? <Empty>{emptyMessage}</Empty> : <>
      <div className="table-scroll order-table-scroll" role="region" aria-label={name} tabIndex={0}>
        <table className="order-table">
          <thead>{table.getHeaderGroups().map(group => <tr key={group.id}>{group.headers.map(header => {
            const direction = header.column.getIsSorted()
            return <th key={header.id} data-column={header.column.id} scope="col" aria-sort={direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : undefined}>
              <button className="sort" onClick={header.column.getToggleSortingHandler()}>
                {flexRender(header.column.columnDef.header, header.getContext())}
                {direction === 'asc' ? <ArrowUp size={13} aria-hidden="true" /> : direction === 'desc' ? <ArrowDown size={13} aria-hidden="true" /> : <ChevronsUpDown className="unsorted" size={12} aria-hidden="true" />}
              </button>
            </th>
          })}</tr>)}</thead>
          <tbody>{table.getRowModel().rows.map(row => <tr key={row.id}>{row.getVisibleCells().map(cell =>
            <td key={cell.id} data-column={cell.column.id}>{typeof cell.column.columnDef.cell === 'function'
              ? flexRender(cell.column.columnDef.cell, cell.getContext())
              : String(cell.getValue() || '—')}</td>)}</tr>)}</tbody>
        </table>
      </div>
      {!simple && <div className="pagination">
        <span className="result-range">Showing {pageIndex * pageSize + 1}–{Math.min((pageIndex + 1) * pageSize, orders.length)} of {orders.length}</span>
        <label>Rows <select value={pageSize} onChange={event => table.setPageSize(Number(event.target.value))}>{[10, 25, 50].map(size => <option key={size}>{size}</option>)}</select></label>
        <button aria-label="Previous page" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}><ChevronLeft size={16} aria-hidden="true" /></button>
        <span>Page {pageIndex + 1} of {table.getPageCount()}</span>
        <button aria-label="Next page" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}><ChevronRight size={16} aria-hidden="true" /></button>
      </div>}
    </>}
  </>
}
const chartTick = { fontSize: 11, fill: 'var(--muted)' }
const chartTooltip = { color: 'var(--text)', backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: 8 }
const shortEuro = (amount: number) => new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', notation: 'compact', maximumFractionDigits: 1 }).format(amount)
export function SpendChart({ orders, column }: { orders: Order[]; column: typeof headers[number] }) {
  const data = spendingGroups(orders, column).filter(item => item.amount !== null).slice(0, 7)
  if (!data.length) return <Empty>No confirmed payments for this selection.</Empty>
  return <div className="chart" role="group" aria-label="Confirmed payments by category"><ResponsiveContainer><BarChart data={data} layout="vertical" margin={{ left: 3, right: 12 }}>
    <CartesianGrid stroke="var(--chart-grid)" horizontal={false} /><XAxis type="number" tickFormatter={shortEuro} tick={chartTick} /><YAxis type="category" dataKey="name" width={104} tick={chartTick} /><Tooltip contentStyle={chartTooltip} labelStyle={{ color: 'var(--text)' }} cursor={{ fill: 'var(--subtle)' }} formatter={value => euro(Number(value))} /><Bar name="Expenditure excl. VAT" dataKey="amount" fill="var(--chart-series)" radius={[0, 4, 4, 0]} maxBarSize={20} />
  </BarChart></ResponsiveContainer></div>
}
const weekStart = (key: string) => {
  const date = new Date(key + 'T12:00:00')
  date.setDate(date.getDate() - (date.getDay() + 6) % 7)
  return dateKey(date)
}
export function Trend({ orders, monthly }: { orders: Order[]; monthly: boolean }) {
  const buckets = groupOrders(orders, order => monthly ? order.date.slice(0, 7) + '-01' : weekStart(order.date)).sort((a, b) => a.name.localeCompare(b.name))
  if (!buckets.some(item => item.amount !== null)) return <Empty>No confirmed payments for this selection.</Empty>
  const data = buckets.map(item => ({ date: item.name, amount: item.amount }))
  return <div className="chart" role="group" aria-label={monthly ? 'Monthly expenditure trend' : 'Weekly expenditure trend'}><ResponsiveContainer><LineChart data={data} margin={{ left: 2, right: 16, top: 12 }}>
    <CartesianGrid stroke="var(--chart-grid)" vertical={false} /><XAxis dataKey="date" tickFormatter={value => irishDate(String(value)).slice(0, 5)} tick={chartTick} /><YAxis tickFormatter={shortEuro} tick={chartTick} /><Tooltip contentStyle={chartTooltip} labelStyle={{ color: 'var(--text)' }} cursor={{ stroke: 'var(--chart-grid)' }} labelFormatter={value => irishDate(String(value))} formatter={value => euro(Number(value))} /><Line name="Expenditure excl. VAT" dataKey="amount" type="monotone" stroke="var(--chart-series)" strokeWidth={2} dot={{ r: 3 }} />
  </LineChart></ResponsiveContainer></div>
}
