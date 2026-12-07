import { headers, InvalidPurchaseAmount, normalise } from './model'
import type { Company, Order, SourceRow } from './model'

export const sheetId = '1jfdOPuNHKxDjRGH_7DUgqxJ6jrud7RHnsg1UHHvjsvw'
export const sheetUrl = 'https://docs.google.com/spreadsheets/d/' + sheetId + '/edit'
export const sheetClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? ''
const scope = 'https://www.googleapis.com/auth/spreadsheets.readonly'
type TokenResponse = { access_token?: string; scope?: string; error?: string }
type GoogleOAuth = {
  initTokenClient: (configuration: {
    client_id: string
    scope: string
    callback: (response: TokenResponse) => void
    error_callback: () => void
  }) => { requestAccessToken: () => void }
}
const oauth = () => (window as Window & { google?: { accounts?: { oauth2?: GoogleOAuth } } }).google?.accounts?.oauth2
let scriptLoading: Promise<GoogleOAuth> | undefined
export function loadGoogleOAuth(): Promise<GoogleOAuth> {
  const existing = oauth()
  if (existing) return Promise.resolve(existing)
  if (scriptLoading) return scriptLoading
  scriptLoading = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    const fail = () => { script.remove(); reject(new Error('Google sign-in could not load. Check your connection and retry.')) }
    script.onload = () => { const client = oauth(); if (client) resolve(client); else fail() }
    script.onerror = fail
    document.head.append(script)
  })
  scriptLoading.catch(() => { scriptLoading = undefined })
  return scriptLoading
}
export function requestSheetAccess(client: GoogleOAuth) {
  return new Promise<string>((resolve, reject) => {
    client.initTokenClient({
      client_id: sheetClientId,
      scope,
      callback: result => result.access_token && result.scope?.split(' ').includes(scope)
        ? resolve(result.access_token)
        : reject(new Error('Google Sheets read access was not granted.')),
      error_callback: () => reject(new Error('Google sign-in did not finish. Check that pop-ups are allowed and retry.')),
    }).requestAccessToken()
  })
}

type Tab = { name: string; company?: Company }
export type SheetResult = { orders: Order[]; skipped: number; invalidCosts: number; issues: string[] }
type SheetRow = { row: number; tab?: string }
const rowLabel = ({ row, tab }: SheetRow) => tab ? tab + ' row ' + row : 'Row ' + row
const headerKey = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase()
export function parseSheetRows(rows: string[][], company: Company | undefined, seen: Map<string, SheetRow>, tab?: string): SheetResult | null {
  const first = rows.findIndex(row => row.some(value => headerKey(value) === 'thm po') && row.some(value => headerKey(value) === 'date'))
  if (first < 0) return null
  const names = rows[first].map(headerKey)
  const fields = headers.map(header => names.indexOf(headerKey(header)))
  const companyIndex = names.indexOf('company')
  if (!company && companyIndex < 0) throw new Error('Add a Company column or configure this tab as THM or KLS.')
  const result: SheetResult = { orders: [], skipped: 0, invalidCosts: 0, issues: [] }
  for (let index = first + 1; index < rows.length; index++) {
    const row = rows[index]
    if (!row.some(value => value.trim())) continue
    const source = Object.fromEntries(headers.map((header, i) => [header, row[fields[i]] ?? ''])) as SourceRow
    const location = { row: index + 1, tab }
    const organisation = row[companyIndex]?.trim().toUpperCase() || company
    try {
      if (organisation !== 'THM' && organisation !== 'KLS') throw new Error('Company must be THM or KLS.')
      let order: Order
      let invalidCost = false
      try {
        order = normalise(source, organisation, 'sheet')
      } catch (reason) {
        if (!(reason instanceof InvalidPurchaseAmount)) throw reason
        order = { ...normalise({ ...source, [headers[9]]: '' }, organisation, 'sheet'), source }
        invalidCost = true
      }
      const original = seen.get(order.id)
      if (original) {
        const firstOccurrence = original.tab === tab ? 'row ' + original.row : rowLabel(original)
        throw new Error('PO ' + source['THM PO'].trim() + ' (' + organisation + ') repeats ' + firstOccurrence + '.')
      }
      seen.set(order.id, location)
      result.orders.push(order)
      if (invalidCost) {
        result.invalidCosts++
        result.issues.push(rowLabel(location) + ': Amount could not be read. Check the source sheet.')
      }
    } catch (reason) {
      result.skipped++
      result.issues.push(rowLabel(location) + ': ' + (reason instanceof Error ? reason.message : 'Invalid row.'))
    }
  }
  return result
}
export class SheetAccessExpired extends Error {}
type Metadata = { sheets?: { properties?: { title?: string; hidden?: boolean; gridProperties?: { columnCount?: number } } }[] }
type ValueRanges = { valueRanges?: { values?: string[][] }[] }
export async function fetchPurchaseSheet(token: string, signal: AbortSignal): Promise<SheetResult> {
  const base = 'https://sheets.googleapis.com/v4/spreadsheets/' + sheetId
  async function get<T>(suffix: string): Promise<T> {
    const response = await fetch(base + suffix, { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store', signal })
    if (response.status === 401) throw new SheetAccessExpired('Google authorization expired. Reconnect Google Sheets.')
    if (response.status === 403 || response.status === 404) throw new Error('Google could not open this sheet. Confirm your account has access and the Sheets API is enabled.')
    if (!response.ok) throw new Error('Google Sheets returned an error (' + response.status + ').')
    return response.json() as Promise<T>
  }
  const configured: Tab[] = []
  const thm = import.meta.env.VITE_GOOGLE_THM_TAB?.trim()
  const kls = import.meta.env.VITE_GOOGLE_KLS_TAB?.trim()
  if (thm) configured.push({ name: thm, company: 'THM' })
  if (kls) configured.push({ name: kls, company: 'KLS' })
  if (thm && thm === kls) throw new Error('Configure distinct THM and KLS tabs, or use one tab with a Company column.')
  const metadata = await get<Metadata>('?fields=sheets(properties(title,hidden,gridProperties(columnCount)))')
  const visible = (metadata.sheets ?? []).flatMap(sheet => {
    const properties = sheet.properties
    return properties?.title && properties.gridProperties?.columnCount ? [properties] : []
  })
  const tabs: Tab[] = configured.length ? configured : visible.filter(tab => !tab.hidden).map(tab => ({
    name: tab.title!,
    company: /^(KLS|Killaree)\b/i.test(tab.title!) ? 'KLS' : 'THM',
  }))
  if (!tabs.length) throw new Error('The spreadsheet has no visible tabs to read.')
  const requests = new URLSearchParams({ valueRenderOption: 'FORMATTED_VALUE' })
  for (const tab of tabs) {
    const count = visible.find(item => item.title === tab.name)?.gridProperties?.columnCount
    if (!count) throw new Error('Could not find the spreadsheet tab “' + tab.name + '”.')
    requests.append('ranges', "'" + tab.name.replaceAll("'", "''") + "'!A:" + String.fromCharCode(64 + Math.min(count, 26)))
  }
  const { valueRanges = [] } = await get<ValueRanges>('/values:batchGet?' + requests)
  const seen = new Map<string, SheetRow>()
  const parsed = tabs.flatMap((tab, index) => {
    const result = parseSheetRows(valueRanges[index]?.values ?? [], tab.company, seen, tab.name)
    return result ? [result] : []
  })
  if (configured.length ? parsed.length !== tabs.length : !parsed.length) throw new Error('Could not find the THM PO and Date headers in the purchase order tabs.')
  return { orders: parsed.flatMap(batch => batch.orders), skipped: parsed.reduce((count, batch) => count + batch.skipped, 0), invalidCosts: parsed.reduce((count, batch) => count + batch.invalidCosts, 0), issues: parsed.flatMap(batch => batch.issues) }
}

export async function fetchSharedSheet(signal: AbortSignal): Promise<SheetResult> {
  const csvUrl = 'https://docs.google.com/spreadsheets/d/' + sheetId + '/export?format=csv'
  const response = await fetch(csvUrl, { credentials: 'omit', cache: 'no-store', signal })
  if (!response.ok || !response.headers.get('content-type')?.includes('text/csv')) {
    throw new Error('The Google Sheet CSV is unavailable. Check the sheet’s sharing settings.')
  }
  const { default: Papa } = await import('papaparse')
  const parsed = Papa.parse<string[]>(await response.text(), { dynamicTyping: false })
  if (parsed.errors.length) throw new Error('Google Sheets returned a CSV that could not be read.')
  const result = parseSheetRows(parsed.data, 'THM', new Map())
  if (!result) throw new Error('Could not find the THM PO and Date headers in the Google Sheet.')
  return result
}