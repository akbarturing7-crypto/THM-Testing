import type { Order } from './model'
import { euro, groupOrders, headers } from './model'
export type ExportView = 'orders' | 'invoices' | 'daily'

export async function exportOrders(orders: Order[], format: 'csv' | 'xlsx', name: string, view: ExportView = 'orders') {
  const fields = view === 'invoices' ? [headers[0], headers[1], headers[2], headers[5], headers[6], headers[9], headers[10]] : headers
  const columns = ['Company', ...fields]
  const orderRow = (order: Order) => [order.company, ...fields.map(header => header === headers[9] && format === 'xlsx' ? order.amount : order.source[header])]
  const rows = view === 'daily'
    ? groupOrders(orders, order => order.source.Employee).sort((a, b) => a.name.localeCompare(b.name)).flatMap(group => [
      [group.name + ' · ' + group.rows.length + ' POs · ' + euro(group.amount)], [...columns], ...group.rows.map(orderRow), [],
    ])
    : [columns, ...orders.map(orderRow)]
  if (format === 'xlsx') {
    const { utils, writeFile } = await import('xlsx')
    const workbook = utils.book_new()
    utils.book_append_sheet(workbook, utils.aoa_to_sheet(rows), 'Purchase orders')
    writeFile(workbook, name + '.xlsx')
    return
  }
  const { default: Papa } = await import('papaparse')
  const blob = new Blob(['\ufeff', Papa.unparse(rows, { escapeFormulae: true })], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name + '.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export async function readSpreadsheet(file: File): Promise<string[][]> {
  if (/\.csv$/i.test(file.name)) {
    const { default: Papa } = await import('papaparse')
    const result = Papa.parse<string[]>(await file.text(), { skipEmptyLines: 'greedy', dynamicTyping: false })
    if (result.errors.length) throw new Error(result.errors[0].message)
    return result.data
  }
  if (!/\.xlsx?$/i.test(file.name)) throw new Error('Choose a CSV, XLSX or XLS file.')
  const { read, utils, SSF } = await import('xlsx')
  const book = read(await file.arrayBuffer(), { cellNF: true })
  const sheet = book.Sheets[book.SheetNames[0]]
  if (!sheet || !sheet['!ref']) return []
  const range = utils.decode_range(sheet['!ref'])
  return Array.from({ length: range.e.r - range.s.r + 1 }, (_, row) =>
    Array.from({ length: range.e.c - range.s.c + 1 }, (_, column) => {
      const cell = sheet[utils.encode_cell({ r: range.s.r + row, c: range.s.c + column })]
      if (!cell) return ''
      if (typeof cell.v === 'number' && cell.z && SSF.is_date(cell.z)) {
        const date = SSF.parse_date_code(cell.v, { date1904: Boolean(book.Workbook?.WBProps?.date1904) })
        if (date) return [date.d, date.m, date.y].map(part => String(part).padStart(2, '0')).join('/')
      }
      return cell.w ?? String(cell.v ?? '')
    })).filter(row => row.some(value => value.trim()))
}
