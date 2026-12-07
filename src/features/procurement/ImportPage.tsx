import { useMemo, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { UploadCloud } from 'lucide-react'
import { Empty, PageTitle, Panel, SelectField } from './components'
import { readSpreadsheet } from './files'
import { headers, normalise, workspaceHeaders } from './model'
import type { Company, Order, SourceRow } from './model'
import { useWorkspace } from './store'

type Preview = { line: number; source: SourceRow; order?: Order; issue?: string; duplicate?: boolean }
const key = (value: string) => value.replace(/^\ufeff/, '').trim().toLowerCase().replace(/\s+/g, ' ')
import { useSheetSource } from './sheet-context'
import { sheetUrl } from './sheet'

export function ImportPage() {
  const { live } = useSheetSource()
  return live ? <><PageTitle title="Import Data" /><Panel title="Google Sheets is the active source"><p>Add or update purchase orders in <a className="record-link" href={sheetUrl} target="_blank" rel="noreferrer">the source sheet</a>, then refresh. Choose Use local files to import a CSV or Excel file in this browser.</p></Panel></> : <LocalImport />
}

function LocalImport() {
  const companyScope = useWorkspace(state => state.company)
  const imported = useWorkspace(state => state.imported)
  const importOrders = useWorkspace(state => state.importOrders)
  const [company, setCompany] = useState<Company>(companyScope === 'KLS' ? 'KLS' : 'THM')
  const [sheet, setSheet] = useState<string[][]>([])
  const [mapping, setMapping] = useState<number[]>([])
  const [filename, setFilename] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [result, setResult] = useState<number | null>(null)
  const [previewLimit, setPreviewLimit] = useState(25)
  const parse = useMutation({ mutationFn: readSpreadsheet, onSuccess: (rows, file) => {
    if (rows.length < 2) throw new Error('The spreadsheet must contain headers and at least one data row.')
    setSheet(rows)
    setMapping(headers.map(header => rows[0].findIndex(candidate => key(candidate) === key(header))))
    setFilename(file.name)
  } })
  function load(file?: File) {
    if (!file || parse.isPending) return
    setSheet([]); setMapping([]); setConfirmed(false); setResult(null); setPreviewLimit(25)
    parse.mutate(file)
  }
  const companyColumn = sheet[0]?.findIndex(header => key(header) === 'company') ?? -1
  const enoughColumns = mapping[0] >= 0 && mapping[1] >= 0
  const preview = useMemo<Preview[]>(() => {
    if (!enoughColumns) return []
    const seen = new Set(imported.map(order => order.id))
    return sheet.slice(1).map((cells, index) => {
      const source = Object.fromEntries(headers.map((header, i) => [header, cells[mapping[i]] ?? ''])) as SourceRow
      const line = index + 2
      try {
        const rowCompany = cells[companyColumn]?.trim().toUpperCase() || company
        if (rowCompany !== 'THM' && rowCompany !== 'KLS') throw new Error('Company must be THM or KLS.')
        const order = normalise(source, rowCompany, 'import')
        if (seen.has(order.id)) return { line, source, issue: 'Duplicate purchase order for ' + rowCompany, duplicate: true }
        seen.add(order.id)
        return { line, source, order }
      } catch (reason) { return { line, source, issue: reason instanceof Error ? reason.message : 'Invalid row.' } }
    })
  }, [company, companyColumn, enoughColumns, imported, mapping, sheet])
  const ready = preview.flatMap(item => item.order ? [item.order] : [])
  const duplicateCount = preview.filter(item => item.duplicate).length
  const invalidCount = preview.length - ready.length - duplicateCount
  return <><PageTitle title="Import Data" description="Upload, validate and review purchase orders before adding them to the local workspace." />
    <Panel title="Upload spreadsheet"><label className="drop-zone" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); load(event.dataTransfer.files[0]) }}>
      <UploadCloud size={28} /><strong>Drop your CSV or Excel file here</strong><span>or choose a file from your device</span>
      <input type="file" accept=".csv,.xlsx,.xls" disabled={parse.isPending} onChange={event => { load(event.target.files?.[0]); event.target.value = '' }} />
    </label>{parse.isPending && <p role="status">Reading spreadsheet…</p>}{parse.error && <p role="alert" className="error">{parse.error.message}</p>}
    {result !== null && <p role="status" className="success">Imported {result} purchase orders into the local workspace.</p>}</Panel>
    {!!sheet.length && result === null && <>
      <Panel title="Map spreadsheet columns" actions={<span>{filename}</span>}>
        <div className="controls mapping"><SelectField label={companyColumn < 0 ? 'Company for all rows' : 'Company for blank cells'} value={company} options={['THM', 'KLS']} onChange={value => { setCompany(value as Company); setConfirmed(false) }} />
          {workspaceHeaders.map(header => { const index = headers.indexOf(header); return <SelectField key={header} label={header + (index < 2 ? ' (required)' : '')} value={String(mapping[index])}
            options={[[ '-1', 'Unmapped' ], ...sheet[0].flatMap((candidate, i): [string, string][] => key(candidate) === 'status' ? [] : [[String(i), candidate || 'Column ' + (i + 1)]])]}
            onChange={value => { setMapping(current => current.map((column, i) => i === index ? Number(value) : column)); setConfirmed(false) }} /> })}</div>
      </Panel>
      <Panel title="Validation and preview">
        {!enoughColumns ? <Empty>Map the purchase order number and date to validate the rows.</Empty> : <>
          <div className="import-summary"><span><strong>{preview.length}</strong> rows</span><span><strong>{ready.length}</strong> ready</span><span><strong>{duplicateCount}</strong> duplicates</span><span><strong>{invalidCount}</strong> invalid</span></div>
          <div className="table-scroll"><table><thead><tr>{['Row', 'Validation', ...workspaceHeaders].map(header => <th key={header}>{header}</th>)}</tr></thead><tbody>
            {[...preview].sort((a, b) => Number(Boolean(a.order)) - Number(Boolean(b.order))).slice(0, previewLimit).map(item => <tr key={item.line}><td>{item.line}</td><td><span className={'status ' + (item.order ? 'green' : 'amber')}>{item.issue || 'Ready · ' + item.order?.company}</span></td>
              {workspaceHeaders.map(header => <td key={header}>{item.source[header] || '—'}</td>)}</tr>)}
          </tbody></table></div>
          {preview.length > previewLimit && <button className="quiet" onClick={() => setPreviewLimit(value => value + 25)}>Show 25 more rows</button>}
          <div className="import-actions"><label className="setting"><input type="checkbox" checked={confirmed} disabled={!ready.length} onChange={event => setConfirmed(event.target.checked)} /> Import only the {ready.length} validated rows</label>
            <button className="primary" disabled={!confirmed || !ready.length} onClick={() => { setResult(importOrders(ready)); setConfirmed(false) }}>Confirm import</button></div>
        </>}
      </Panel>
    </>}
  </>
}
