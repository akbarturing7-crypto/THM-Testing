# THM Procurement Hub

- Keep procurement rules and typed models in the procurement feature. Use shared selectors for totals and filters.
- Preserve the exact spreadsheet headers and source values. Keep identifiers as strings, missing amounts as null and invoice references separate from PO amounts.
- A valid numeric PO amount means confirmed paid, including when the invoice reference is missing. Show blank amounts as No payment recorded and unreadable amounts as Amount needs review. Neither confirms payment or indicates whether materials were collected. Payment views group by PO date.
- Scope PO identity and duplicate detection by company plus PO number. Keep the configured rough Google Sheet as the default data source.
- Read live purchase orders from Google Sheets. Keep live rows and Google access tokens in memory. Keep local file imports separate from the live sheet. Use accessible native controls, responsive layouts and compact tables.
- Run TypeScript and the production build after changes.
