import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { BriefcaseBusiness, CircleAlert, Receipt, TrendingUp } from 'lucide-react'
import { DatePeriod, Empty, Exports, FilterBar, OrdersTable, PaidAmountsFilter, PageTitle, Panel, SelectField, SpendChart, Trend } from './components'
import { emptyFilters, euro, filterOrders, groupOrders, headers, irishDate, paidAmountLabel, periodRange, isPaid, spendingGroups, summarisePaid, total, unique, workspaceHeaders } from './model'
import type { Filters, Order, Period, Range } from './model'
import { useWorkspace } from './store'
import { useSheetSource } from './sheet-context'
import { EntityDetail as Detail, EntityList as Directory } from './entities'
import type { Entity } from './entities'
import { ThemeControl } from './ThemeControl'

function useOrders() {
  const imported = useWorkspace(state => state.imported)
  const company = useWorkspace(state => state.company)
  const { live, orders } = useSheetSource()
  return useMemo(() => filterOrders(live ? orders : imported, { company }), [live, orders, imported, company])
}
function useFilters(source: Order[], initial = emptyFilters) {
  const [filters, setFilters] = useState(initial)
  const rows = useMemo(() => filterOrders(source, filters), [source, filters])
  return { filters, setFilters, rows }
}
export function Dashboard() {
  const orders = useOrders()
  const [period, setPeriod] = useState<Period>('All dates')
  const [range, setRange] = useState<Range>(periodRange('All dates'))
  const [monthly, setMonthly] = useState(false)
  const [recentPaidOnly, setRecentPaidOnly] = useState(false)
  const rows = filterOrders(orders, range)
  const spend = summarisePaid(rows)
  const missingInvoiceUrl = '/invoices?' + new URLSearchParams({ ...range, invoice: 'missing', paid: '1' })
  const highestJobs = spendingGroups(rows, 'Job No').filter(group => group.amount !== null).slice(0, 7)
  const metrics = [
    { label: 'Confirmed paid excl. VAT', value: euro(spend.amount), detail: spend.paidOrders + ' paid orders', icon: TrendingUp, tone: 'blue' },
    { label: 'Paid without invoice references', value: euro(spend.withoutReferenceAmount), detail: spend.paidWithoutReference + ' paid orders', icon: Receipt, tone: 'amber', link: missingInvoiceUrl },
    { label: 'Jobs with confirmed spend', value: unique(rows.filter(isPaid), 'Job No').length, detail: 'View job spending', icon: BriefcaseBusiness, tone: 'blue', link: '/jobs' },
    { label: 'No payment recorded', value: spend.unconfirmedOrders, detail: 'purchase orders', icon: CircleAlert, tone: 'amber' },
  ]
  return <>
    <PageTitle title="Dashboard" description="Confirmed payments by job, employee and supplier. Date filters use the PO date.">
      <DatePeriod period={period} range={range} onChange={(next, dates) => { setPeriod(next); setRange(dates) }} />
    </PageTitle>
    <div className="metrics">{metrics.map(({ label, value, detail, icon: Icon, tone, link }) => <div className="metric" key={label}>
      <span className={'metric-icon ' + tone}><Icon size={18} aria-hidden="true" /></span><span>{label}</span><strong>{value}</strong>
      {link ? <Link className="record-link" to={link}>{detail}</Link> : <span>{detail}</span>}
    </div>)}</div>
    <div className="dashboard-grid">
      <Panel title="Highest-spending jobs" actions={<Link className="record-link" to="/jobs">All jobs</Link>}>
        {highestJobs.length ? <div className="table-scroll"><table className="spend-table">
          <thead><tr><th scope="col">Job number</th><th scope="col">Paid excl. VAT</th></tr></thead>
          <tbody>{highestJobs.map(job => <tr key={job.name}>
            <td><Link className="record-link" to={'/jobs/' + encodeURIComponent(job.name) + '?' + new URLSearchParams(range)}>{job.name}</Link></td>
            <td>{euro(job.amount)}</td>
          </tr>)}</tbody>
        </table></div> : <Empty>No confirmed job payments for this selection.</Empty>}
      </Panel>
      <Panel title="Expenditure over time" actions={<div className="segmented" aria-label="Trend interval"><button aria-pressed={!monthly} onClick={() => setMonthly(false)}>Weekly</button><button aria-pressed={monthly} onClick={() => setMonthly(true)}>Monthly</button></div>}><Trend orders={rows} monthly={monthly} /></Panel>
      <Panel title="Expenditure by supplier"><SpendChart orders={rows} column={headers[2]} /></Panel>
      <Panel title="Highest-spending employees"><SpendChart orders={rows} column="Employee" /></Panel>
    </div>
    <Panel title="Recent purchase orders" actions={<div className="controls"><PaidAmountsFilter checked={recentPaidOnly} onChange={setRecentPaidOnly} /><Link className="record-link" to="/purchase-orders">View all purchase orders</Link></div>}>
      <OrdersTable simple orders={filterOrders(rows, { paidOnly: recentPaidOnly }).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8)} />
    </Panel>
  </>
}
export function PurchaseOrders() {
  const orders = useOrders()
  const { filters, setFilters, rows } = useFilters(orders)
  return <><PageTitle title="Purchase Orders" description="Search, review and export purchase orders." /><Panel><FilterBar orders={orders} filters={filters} onChange={setFilters} /></Panel>
    <Panel title="Purchase order register" actions={<Exports orders={rows} name="purchase-orders" />}><OrdersTable orders={rows} /></Panel></>
}
export function OrderDetail() {
  const orders = useOrders()
  const { id } = useParams()
  const order = orders.find(item => item.id === id)
  if (!order) return <><PageTitle title="Purchase order unavailable" /><Panel><Empty>This purchase order is outside the current company selection or could not be found.</Empty></Panel></>
  return <><PageTitle title={'PO ' + order.source['THM PO']} description={order.company + ' · ' + irishDate(order.date)}><Exports orders={[order]} name={'po-' + order.source['THM PO']} /></PageTitle>
    <Panel title="Purchase order details"><dl className="details-grid">{workspaceHeaders.map(header => <div key={header}><dt>{header}</dt><dd>{header === headers[9] ? paidAmountLabel(order) : header === 'Date' ? irishDate(order.date) : order.source[header] || '—'}</dd></div>)}
      <div><dt>Data source</dt><dd>{order.origin === 'sheet' ? 'Google Sheets' : 'Local import'}</dd></div></dl></Panel></>
}
export function EntityList({ entity }: { entity: Entity }) {
  return <Directory entity={entity} orders={useOrders()} />
}
export function EntityDetail({ entity }: { entity: Entity }) {
  const { id } = useParams()
  return <Detail key={id} entity={entity} orders={useOrders()} />
}
export function Invoices() {
  const [params] = useSearchParams()
  const filters = { ...emptyFilters, paidOnly: params.get('paid') === '1' }
  for (const key of ['job', 'employee', 'supplier', 'invoice', 'from', 'to'] as const) {
    filters[key] = params.get(key) ?? ''
  }
  return <InvoiceRegister key={params.toString()} initial={filters} />
}
function InvoiceRegister({ initial }: { initial: Filters }) {
  const orders = useOrders()
  const { filters, setFilters, rows } = useFilters(orders, initial)
  const spend = summarisePaid(rows)
  return <><PageTitle title="Invoices" description={filters.paidOnly ? 'Confirmed paid purchase orders' : undefined}>
    {initial.paidOnly && <Link className="record-link" to="/invoices">View all invoices</Link>}
  </PageTitle><Panel><FilterBar orders={orders} filters={filters} onChange={setFilters} /></Panel>
    <Panel title="Invoice references">
      <p className="report-total"><strong>{euro(spend.withoutReferenceAmount)}</strong> paid excl. VAT across {spend.paidWithoutReference} orders without invoice references</p>
      <OrdersTable orders={rows} invoiceView showTotals={false} />
    </Panel></>
}
const reports = ['Daily purchasing', 'Weekly purchasing', 'Monthly purchasing', 'Annual purchasing', 'Employee expenditure', 'Job expenditure', 'Supplier expenditure', 'Invoice references', 'Custom report'] as const
type Report = typeof reports[number]
const reportPeriods: Partial<Record<Report, Period>> = { 'Daily purchasing': 'Today', 'Weekly purchasing': 'This week', 'Monthly purchasing': 'This month', 'Annual purchasing': 'This year' }
export function Reports() {
  const orders = useOrders()
  const [report, setReport] = useState<Report>('Daily purchasing')
  const [period, setPeriod] = useState<Period>('Today')
  const [range, setRange] = useState(periodRange('Today'))
  const [filters, setFilters] = useState<Filters>(emptyFilters)
  const rows = filterOrders(orders, { ...filters, ...range })
  const groupColumn = report === 'Employee expenditure' || report === 'Daily purchasing' ? 'Employee' : report === 'Job expenditure' ? 'Job No' : report === 'Supplier expenditure' ? headers[2] : null
  const groups = groupColumn ? groupOrders(rows, order => order.source[groupColumn]).sort((a, b) => a.name.localeCompare(b.name)) : []
  return <><PageTitle title="Reports" description="Filter, preview and download purchasing reports." />
    <Panel><div className="controls report-options"><SelectField label="Report type" value={report} options={[...reports]} onChange={value => {
      const next = value as Report
      const nextPeriod = reportPeriods[next] ?? 'All dates'
      setReport(next); setPeriod(nextPeriod); setRange(periodRange(nextPeriod))
    }} /><DatePeriod period={period} range={range} onChange={(next, dates) => { setPeriod(next); setRange(dates) }} /></div>
      <FilterBar dates={false} orders={orders} filters={filters} onChange={setFilters} /></Panel>
    <Panel title={report + ' preview'} actions={<Exports view={report === 'Daily purchasing' ? 'daily' : report === 'Invoice references' ? 'invoices' : 'orders'} orders={groups.length ? groups.flatMap(group => group.rows) : rows} name={report.toLowerCase().replaceAll(' ', '-')} />}>
      {(report === 'Invoice references' || groups.length > 0) && <p className="report-total">{rows.length} purchase orders · {euro(total(rows))} paid excl. VAT</p>}
      {report === 'Invoice references' ? <OrdersTable orders={rows} invoiceView showTotals={false} /> : groups.length ? <div className={report === 'Daily purchasing' ? 'daily-report' : 'grouped-report'}>
        {groups.map(group => <section key={group.name}><h3>{group.name}<span>{group.rows.length} POs · {euro(group.amount)}</span></h3><OrdersTable orders={group.rows} showTotals={false} /></section>)}
      </div> : <OrdersTable orders={rows} />}
    </Panel></>
}
export function Payments() {
  const orders = useOrders()
  const paid = useMemo(() => orders.filter(isPaid), [orders])
  const { filters, setFilters, rows } = useFilters(paid)
  return <>
    <PageTitle title="Payments" description="Confirmed from the amount on each purchase order. Date filters use the PO date." />
    <Panel><FilterBar orders={paid} filters={filters} onChange={setFilters} hide={['paidOnly']} /></Panel>
    <Panel title="Confirmed payments" actions={<Exports orders={rows} name="confirmed-payments" />}>
      <OrdersTable orders={rows} emptyMessage="No confirmed payments match this selection." />
    </Panel>
  </>
}
export function ActivityLogs() {
  const activity = useWorkspace(state => state.activity)
  return <><PageTitle title="Activity Logs" description="Workspace sign-ins, sign-outs and spreadsheet imports." /><Panel title="Recent activity">{activity.length ? <ul className="rankings">{activity.map(item => <li key={item.id}><span>{item.message}</span><time dateTime={item.date}>{new Date(item.date).toLocaleString('en-IE')}</time></li>)}</ul> : <Empty>No local activity recorded yet.</Empty>}</Panel></>
}
export function Settings() {
  const compact = useWorkspace(state => state.compact)
  const setCompact = useWorkspace(state => state.setCompact)
  return <><PageTitle title="Settings" description="Manage local workspace preferences." /><Panel title="Display"><div className="display-settings"><ThemeControl labelled /><label className="setting"><input type="checkbox" checked={compact} onChange={event => setCompact(event.target.checked)} /> Use compact table rows</label></div></Panel><Panel title="Environment"><p>Development workspace · Mock sign-in · Local data storage</p></Panel></>
}
