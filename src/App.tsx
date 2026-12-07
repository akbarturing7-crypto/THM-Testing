import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { HashRouter, Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Activity, BarChart3, Building2, ChevronDown, ChevronRight, CircleHelp, ClipboardList, CreditCard, FileInput, HardHat, LayoutDashboard, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Receipt, Settings as SettingsIcon, Truck, Users, X } from 'lucide-react'
import { Empty, PageTitle, Panel } from './features/procurement/components'
import { ActivityLogs, Dashboard, EntityDetail, EntityList, Invoices, OrderDetail, Payments, PurchaseOrders, Reports, Settings } from './features/procurement/pages'
import { ImportPage } from './features/procurement/ImportPage'
import { SheetWorkspace } from './features/procurement/SheetWorkspace'
import { ApplyTheme, ThemeControl } from './features/procurement/ThemeControl'
import { useWorkspace } from './features/procurement/store'
import { companies } from './features/procurement/model'
import type { CompanyScope } from './features/procurement/model'

const navigation = [
  { path: '/', name: 'Dashboard', icon: LayoutDashboard },
  { path: '/purchase-orders', name: 'Purchase Orders', icon: ClipboardList },
  { path: '/jobs', name: 'Jobs & Projects', icon: HardHat },
  { path: '/employees', name: 'Employees', icon: Users },
  { path: '/suppliers', name: 'Suppliers', icon: Truck },
  { path: '/invoices', name: 'Invoices', icon: Receipt },
  { path: '/payments', name: 'Payments', icon: CreditCard },
  { path: '/import', name: 'Import Data', icon: FileInput },
  { path: '/reports', name: 'Reports', icon: BarChart3 },
  { path: '/activity', name: 'Activity Logs', icon: Activity },
  { path: '/settings', name: 'Settings', icon: SettingsIcon },
]
const client = new QueryClient()
function Brand({ compact = false }: { compact?: boolean }) {
  return <div className="brand"><div className="brand-icon"><HardHat size={23} strokeWidth={2.25} /></div>{!compact && <div><strong>THM Procurement</strong><span>THM & KLS Workspace</span></div>}</div>
}
function Login() {
  const authenticated = useWorkspace(state => state.authenticated)
  const setSession = useWorkspace(state => state.setSession)
  const navigate = useNavigate()
  const location = useLocation()
  const [error, setError] = useState('')
  const from: unknown = location.state?.from
  const destination = typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/'
  if (authenticated) return <Navigate to={destination} replace />
  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const credentials = new FormData(event.currentTarget)
    const username = String(credentials.get('username') ?? '').trim()
    const password = String(credentials.get('password') ?? '')
    if (!username || !password) { setError('Enter your username and password.'); return }
    if (username !== 'admin' || password !== 'admin') { setError('The username or password is incorrect.'); return }
    setSession(true)
    navigate(destination, { replace: true })
  }
  return <div className="login">
    <aside><Brand /><div><h1>Procurement Hub</h1><p>Total Highway Maintenance<br />Killaree Lighting Services</p></div><span>THM &amp; KLS</span></aside>
    <main><div className="login-appearance"><ThemeControl /></div><form className="panel" onSubmit={signIn} onChange={() => { if (error) setError('') }}>
      <h2>Sign in</h2><p>Access your procurement workspace.</p>
      <label className="field">Username<input name="username" autoComplete="username" required aria-invalid={Boolean(error)} /></label>
      <label className="field">Password<input name="password" type="password" autoComplete="current-password" required aria-invalid={Boolean(error)} /></label>
      {error && <p role="alert" className="error">{error}</p>}
      <button className="primary" type="submit">Sign in</button>
      <div className="login-hint"><CircleHelp size={16} /><span>Development sign-in. Use <strong>admin</strong> for both fields.</span></div>
    </form></main>
  </div>
}
function Protected() {
  const authenticated = useWorkspace(state => state.authenticated)
  const location = useLocation()
  return authenticated ? <Workspace /> : <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />
}
function Workspace() {
  const { pathname } = useLocation()
  const company = useWorkspace(state => state.company)
  const setCompany = useWorkspace(state => state.setCompany)
  const setSession = useWorkspace(state => state.setSession)
  const compact = useWorkspace(state => state.compact)
  const [collapsed, setCollapsed] = useState(false)
  const [mobile, setMobile] = useState(false)
  const menu = useRef<HTMLDetailsElement>(null)
  const locationParts = pathname.split('/').filter(Boolean)
  const module = navigation.find(item => item.path === '/' + (locationParts[0] ?? ''))
  useEffect(() => {
    function close(event: KeyboardEvent) {
      if (event.key === 'Escape') { setMobile(false); menu.current?.removeAttribute('open') }
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [])
  return <div className={'workspace' + (collapsed ? ' collapsed' : '') + (mobile ? ' mobile-open' : '') + (compact ? ' compact' : '')}>
    <button className="skip" type="button" onClick={() => document.getElementById('content')?.focus()}>Skip to content</button>
    {mobile && <button className="scrim" aria-label="Close navigation" onClick={() => setMobile(false)} />}
    <aside className="sidebar" id="workspace-navigation">
      <Link to="/" aria-label="THM Procurement dashboard" onClick={() => setMobile(false)}><Brand /></Link>
      <nav aria-label="Main navigation">{navigation.map(({ path, name, icon: Icon }) =>
        <NavLink key={path} to={path} end={path === '/'} title={name} onClick={() => setMobile(false)}><Icon size={18} /><span>{name}</span></NavLink>)}</nav>
      <button className="sidebar-toggle" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}<span>Collapse sidebar</span></button>
    </aside>
    <div className="workspace-body">
      <header className="topbar">
        <button className="mobile-toggle icon-button" aria-label={mobile ? 'Close navigation' : 'Open navigation'} aria-expanded={mobile} aria-controls="workspace-navigation" onClick={() => setMobile(!mobile)}>{mobile ? <X size={20} /> : <Menu size={20} />}</button>
        <nav className="breadcrumbs" aria-label="Breadcrumb"><Link to="/">Workspace</Link><ChevronRight size={14} />{locationParts.length > 1 && module ? <><Link to={module.path}>{module.name}</Link><ChevronRight size={14} /><span aria-current="page">Details</span></> : <span aria-current="page">{module?.name ?? 'Page'}</span>}</nav>
        <div className="top-actions">
          <label className="company-control" title="Company scope"><Building2 size={16} /><select aria-label="Workspace company" value={company} onChange={event => setCompany(event.target.value as CompanyScope)}>{companies.map(([key, title]) => <option value={key} key={key}>{title}</option>)}</select></label>
          <ThemeControl />
          <details className="profile" ref={menu}><summary aria-label="Account options"><span className="avatar">A</span><span className="profile-name">Administrator</span><ChevronDown size={14} /></summary><div><Link to="/settings" onClick={() => menu.current?.removeAttribute('open')}><SettingsIcon size={15} /> Settings</Link><button onClick={() => setSession(false)}><LogOut size={15} /> Sign out</button></div></details>
        </div>
      </header>
      <main className="content" id="content" tabIndex={-1}><SheetWorkspace><div className="route-content" key={pathname}><Outlet /></div></SheetWorkspace></main>
    </div>
  </div>
}
export default function App() {
  return <QueryClientProvider client={client}><ApplyTheme /><HashRouter><Routes>
    <Route path="/login" element={<Login />} />
    <Route element={<Protected />}>
      <Route index element={<Dashboard />} />
      <Route path="purchase-orders" element={<PurchaseOrders />} /><Route path="purchase-orders/:id" element={<OrderDetail />} />
      {(['jobs', 'employees', 'suppliers'] as const).map(entity => <Route key={entity} path={entity}><Route index element={<EntityList key={entity} entity={entity} />} /><Route path=":id" element={<EntityDetail key={entity} entity={entity} />} /></Route>)}
      <Route path="invoices" element={<Invoices />} /><Route path="payments" element={<Payments />} /><Route path="import" element={<ImportPage />} /><Route path="reports" element={<Reports />} />
      <Route path="activity" element={<ActivityLogs />} /><Route path="settings" element={<Settings />} />
      <Route path="*" element={<><PageTitle title="Page unavailable" /><Panel><Empty><Link className="record-link" to="/">Return to the dashboard</Link></Empty></Panel></>} />
    </Route>
  </Routes></HashRouter></QueryClientProvider>
}
