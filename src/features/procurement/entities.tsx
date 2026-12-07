import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ChevronRight, Search } from 'lucide-react'
import { DateFields, Empty, Exports, FilterBar, OrdersTable, PaidAmountsFilter, PageTitle, Panel, SelectField, Trend } from './components'
import { emptyFilters, euro, filterOrders, headers, periodRange, spendingGroups, summarisePaid, total, unique } from './model'
import type { Filters, Order, Period } from './model'

const entities = {
  jobs: { title: 'Jobs & Projects', field: 'Job No', heading: 'Job number', search: 'Search job numbers', filter: 'job' },
  employees: { title: 'Employees', field: 'Employee', heading: 'Employee', search: 'Search employees', filter: 'employee' },
  suppliers: { title: 'Suppliers', field: headers[2], heading: 'Supplier', search: 'Search suppliers', filter: 'supplier' },
} as const
export type Entity = keyof typeof entities

const relationships: Entity[] = ['jobs', 'employees', 'suppliers']
const labels = { jobs: 'Jobs', employees: 'Employees', suppliers: 'Suppliers' }
const pageSize = 15
const entityPath = (entity: Entity, name: string) => '/' + entity + '/' + encodeURIComponent(name)
const periodSpend = (orders: Order[], period: Period) => euro(total(filterOrders(orders, periodRange(period))))

export function EntityList({ entity, orders }: { entity: Entity; orders: Order[] }) {
  const [search, setSearch] = useState('')
  const [paidOnly, setPaidOnly] = useState(false)
  const [page, setPage] = useState(1)
  const config = entities[entity]
  const related = relationships.filter(kind => kind !== entity)
  const groups = useMemo(() => spendingGroups(filterOrders(orders, { paidOnly }), config.field), [orders, config.field, paidOnly])
  const query = search.trim().toLowerCase()
  const matching = groups.filter(group => group.name.toLowerCase().includes(query))
  const pages = Math.ceil(matching.length / pageSize)
  const currentPage = Math.min(page, Math.max(1, pages))
  const current = matching.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  return <>
    <PageTitle title={config.title} />
    <Panel>
      <div className="directory-toolbar">
        <label className="field directory-search">
          <span className="sr-only">{config.search}</span>
          <div className="search"><Search size={16} aria-hidden="true" /><input type="search" placeholder={config.search} value={search} onChange={event => {
            setSearch(event.target.value)
            setPage(1)
          }} /></div>
        </label>
        <PaidAmountsFilter checked={paidOnly} onChange={checked => { setPaidOnly(checked); setPage(1) }} />
        <span className="muted" role="status">{matching.length} {query ? 'matching records' : 'records'}</span>
      </div>
      {current.length ? <div className="table-scroll"><table className="directory-table">
        <thead><tr><th scope="col">{config.heading}</th>{['Paid excl. VAT', 'Purchase orders', ...related.map(kind => labels[kind])].map(label =>
          <th key={label} scope="col" className="numeric">{label}</th>)}</tr></thead>
        <tbody>{current.map(({ name, rows, amount }) => <tr key={name}>
          <td><Link className="directory-link record-link" to={entityPath(entity, name) + (paidOnly ? '?paid=1' : '')}>{name}<ChevronRight size={14} aria-hidden="true" /></Link></td>
          <td className="numeric table-amount">{euro(amount)}</td><td className="numeric">{rows.length}</td>
          {related.map(kind => <td className="numeric" key={kind}>{unique(rows, entities[kind].field).length}</td>)}
        </tr>)}</tbody>
      </table></div> : <Empty>No matching records.</Empty>}
      {pages > 1 && <div className="pagination">
        <span>Page {currentPage} of {pages}</span>
        <button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
        <button disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>Next</button>
      </div>}
    </Panel>
  </>
}

function SpendBreakdown({ entity, orders, routeParams }: { entity: Entity; orders: Order[]; routeParams: URLSearchParams }) {
  const groups = spendingGroups(orders, entities[entity].field)
  return groups.length ? <div className="table-scroll spend-breakdown"><table className="spend-table">
    <thead><tr><th scope="col">{entities[entity].heading}</th><th scope="col">Paid excl. VAT</th></tr></thead>
    <tbody>{groups.map(({ name, amount }) => <tr key={name}>
      <td><Link className="record-link" to={entityPath(entity, name) + '?' + routeParams}>{name}</Link></td>
      <td>{euro(amount)}</td>
    </tr>)}</tbody>
  </table></div> : <Empty>No purchase orders in this date range.</Empty>
}

export function EntityDetail({ entity, orders }: { entity: Entity; orders: Order[] }) {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const [filters, setFilters] = useState<Filters>(() => ({
    ...emptyFilters, from: params.get('from') ?? '', to: params.get('to') ?? '', paidOnly: params.get('paid') === '1',
  }))
  const related = relationships.filter(kind => kind !== entity)
  const [breakdown, setBreakdown] = useState<Entity>(related[0])
  const config = entities[entity]
  const source = useMemo(() => orders.filter(order => (order.source[config.field] || 'Unassigned') === id), [orders, config.field, id])
  const scoped = filterOrders(source, { from: filters.from, to: filters.to })
  const rows = useMemo(() => filterOrders(source, filters), [source, filters])
  const ordersView = params.get('view') === 'orders'
  const spend = summarisePaid(scoped)
  const routeParams = new URLSearchParams({ from: filters.from, to: filters.to })
  const invoiceLink = id === 'Unassigned' ? null : '/invoices?' + new URLSearchParams({
    from: filters.from, to: filters.to, [config.filter]: id,
  })
  function changeView(next: boolean) {
    const nextParams = new URLSearchParams(routeParams)
    if (filters.paidOnly) nextParams.set('paid', '1')
    if (next) nextParams.set('view', 'orders')
    setParams(nextParams)
  }

  return <>
    <div><Link className="record-link" to={'/' + entity}>← {config.title}</Link><PageTitle title={entity === 'jobs' ? 'Job ' + id : id} /></div>
    {!source.length ? <Panel><Empty>No purchase orders for this record in the selected company.</Empty></Panel> : <>
      <nav className="entity-views" aria-label="Record views">
        <button aria-pressed={!ordersView} onClick={() => changeView(false)}>Overview</button>
        <button aria-pressed={ordersView} onClick={() => changeView(true)}>Purchase orders</button>
      </nav>
      {ordersView ? <Panel actions={<Exports orders={rows} name={entity + '-' + id} />}>
        <FilterBar orders={source} filters={filters} onChange={setFilters} hide={[config.filter]} />
        <OrdersTable orders={rows} initiallyHidden={[config.filter]} />
      </Panel> : <>
        <Panel title="Spending summary" actions={<div className="controls"><DateFields range={filters} onChange={range => setFilters({ ...filters, ...range })} /></div>}>
          <dl className="details-grid spend-summary">
            <div className="spend-primary"><dt>Confirmed paid excl. VAT</dt><dd>{euro(spend.amount)}</dd><span>{spend.paidOrders} paid orders</span></div>
            <div><dt>Paid without invoice references</dt><dd>{euro(spend.withoutReferenceAmount)}</dd>
              {invoiceLink ? <Link className="record-link" to={invoiceLink + '&invoice=missing&paid=1'}>{spend.paidWithoutReference} paid orders without references</Link> : <span>{spend.paidWithoutReference} paid orders without references</span>}
            </div>
            <div><dt>POs without a recorded payment</dt><dd>{spend.unconfirmedOrders}</dd></div>
            {entity === 'employees' && (['This week', 'This month', 'This year'] as const).map(period =>
              <div key={period}><dt>{period}</dt><dd>{periodSpend(scoped, period)}</dd></div>)}
          </dl>
        </Panel>
        <div className="entity-overview">
          <Panel title="Spending breakdown" actions={<SelectField label="Group by" value={breakdown} options={related.map(kind => [kind, labels[kind]])} onChange={value => setBreakdown(value as Entity)} />}>
            <SpendBreakdown entity={breakdown} orders={scoped} routeParams={routeParams} />
          </Panel>
          <Panel title="Monthly spend"><Trend orders={scoped} monthly={true} /></Panel>
        </div>
      </>}
    </>}
  </>
}
