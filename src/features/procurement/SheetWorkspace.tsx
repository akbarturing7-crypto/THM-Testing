import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { RefreshCw, Sheet } from 'lucide-react'
import { fetchPurchaseSheet, fetchSharedSheet, loadGoogleOAuth, requestSheetAccess, SheetAccessExpired, sheetClientId, sheetUrl } from './sheet'
import type { SheetResult } from './sheet'
import { SheetSource } from './sheet-context'

const noOrders: SheetResult['orders'] = []
export function SheetWorkspace({ children }: { children: ReactNode }) {
  const [live, setLive] = useState(true)
  const [token, setToken] = useState('')
  const [oauth, setOAuth] = useState<Awaited<ReturnType<typeof loadGoogleOAuth>>>()
  const [result, setResult] = useState<SheetResult>()
  const [loading, setLoading] = useState(!sheetClientId)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [authorizing, setAuthorizing] = useState(false)
  const [setupError, setSetupError] = useState('')
  const [updated, setUpdated] = useState<Date>()

  useEffect(() => {
    if (!live || !sheetClientId || oauth) return
    let cancelled = false
    loadGoogleOAuth().then(client => { if (!cancelled) setOAuth(client) }, reason => { if (!cancelled) setSetupError(reason.message) })
    return () => { cancelled = true }
  }, [live, oauth, revision])

  useEffect(() => {
    if (!live || (sheetClientId && !token)) return
    const request = new AbortController()
    const fetchRows = token ? fetchPurchaseSheet(token, request.signal) : fetchSharedSheet(request.signal)
    fetchRows.then(data => {
      if (request.signal.aborted) return
      setResult(data)
      setUpdated(new Date())
      setError('')
    }, reason => {
      if (request.signal.aborted) return
      setError(reason instanceof TypeError ? 'Could not reach Google Sheets. Check your connection and the sheet’s sharing settings.' : reason instanceof Error ? reason.message : 'Google Sheets could not be loaded.')
      if (reason instanceof SheetAccessExpired) { setToken(''); setResult(undefined); setUpdated(undefined) }
    }).finally(() => { if (!request.signal.aborted) setLoading(false) })
    return () => request.abort()
  }, [live, revision, token])

  const refresh = () => { setError(''); setLoading(true); setRevision(value => value + 1) }
  async function connect() {
    if (!oauth) return
    setAuthorizing(true)
    setError('')
    try { const access = await requestSheetAccess(oauth); setLoading(true); setToken(access); setRevision(value => value + 1) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Google authorization failed.') }
    finally { setAuthorizing(false) }
  }
  function toggle() {
    const next = !live
    setLive(next)
    setToken('')
    setResult(undefined)
    setUpdated(undefined)
    setError('')
    setLoading(next && !sheetClientId)
  }

  return <SheetSource.Provider value={{ live, orders: live ? result?.orders ?? noOrders : noOrders }}>
    <section className="sheet-source" aria-label="Purchase order data source">
      <div className="sheet-source-details">
        <Sheet size={17} aria-hidden="true" />
        <div><strong>{live ? 'Google Sheets' : 'Local files'}</strong>
          {live && <a className="record-link" href={sheetUrl} target="_blank" rel="noreferrer">Open source sheet</a>}
          <div className="sheet-source-status" role="status">{!live ? 'Purchase orders imported in this browser' : loading ? 'Reading purchase orders…' : result ? result.orders.length + ' purchase orders · Updated ' + updated?.toLocaleTimeString('en-IE', { hour: '2-digit', minute: '2-digit' }) : sheetClientId && !token ? 'Connect an authorized Google account to read the sheet.' : 'Waiting for purchase orders.'}</div>
        </div>
      </div>
      <div className="sheet-source-actions">
        {live && sheetClientId && !token && <button className="quiet" disabled={!oauth || authorizing} onClick={() => void connect()}>{authorizing ? 'Connecting…' : 'Connect Google Sheets'}</button>}
        {live && (!sheetClientId || token) && <button className="quiet" disabled={loading} onClick={refresh}><RefreshCw size={14} /> Refresh</button>}
        <button className="quiet" disabled={authorizing} onClick={toggle}>{live ? 'Use local files' : 'Use Google Sheets'}</button>
      </div>
      {live && setupError && !oauth && <div className="sheet-source-message error" role="alert">{setupError} <button className="quiet" onClick={() => { setSetupError(''); setRevision(value => value + 1) }}>Retry</button></div>}
      {live && error && <p className="sheet-source-message error" role="alert">{error}{result && ' Showing the previous successful refresh.'}</p>}
      {live && result && (result.skipped > 0 || result.invalidCosts > 0) && <details className="sheet-source-message"><summary>{result.skipped} rows skipped · {result.invalidCosts} unreadable amounts</summary><ul>{result?.issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul></details>}
    </section>
    {children}
  </SheetSource.Provider>
}
