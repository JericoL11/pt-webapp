---
name: excel-reports
description: Design and build rules for every Excel (.xlsx) export in the PT Cebu app — printable "physical" reports such as Monthly P&L, Repair Orders, Collectibles, Expenses, Per mechanic, Warranty and Per customer. Use before writing or changing any code under features/reports/excel/ or lib/excel/, or any route that returns an .xlsx file.
---

# Excel report exports

Every report the app can print is also downloadable as an .xlsx workbook. Staff print these and sign them,
so they are designed for **paper first**: A4, readable in black and white, with a signature block.

The reference look is `docs/excel-report-design/report-template-sample.xlsx` (fake data). Open it before
changing the design; if you change the design, regenerate that sample in the same commit.

## Where the code lives

```
lib/excel/
  theme.ts            fonts, colors, number formats, borders (the only place they are defined)
  report-sheet.ts     addReportSheet(wb, opts): title band, meta rows, table, totals, signatures, print setup
  download.ts         xlsxResponse(wb, filename): Response with the right headers
features/reports/excel/
  monthly-pnl.ts      one builder per report: (workbook, data, ctx) => void, adds its sheet to a workbook
  repair-orders.ts
  collectibles.ts
  expenses.ts
  shared.ts           ExportContext, newWorkbook (fullCalcOnLoad), excelDate, generatedLine
  build.ts            buildReportWorkbook(report, period, userName) + reportFilename()
app/(app)/reports/export/[report]/route.ts   GET ?from=2026-01&to=2026-12 → .xlsx
```

- Library: **exceljs** (styles, print setup, formulas). Not SheetJS community: it cannot write styles.
- Builders get plain DTOs from `features/reports/reports.queries.ts`; they never query Supabase themselves.
- The route handler reads the session with `loadUser()` and answers 401 (signed out) or 403 (role not in
  `rolesFor('reports.export')`: Staff and mechanics) before anything else, validates the query string (`resolvePeriod`), then builds.
- Do **not** add `export const dynamic` to the route: it is unsupported with `cacheComponents`. Reading
  the session already makes the handler run at request time. Never cache an export with `use cache`.
- Filename: `PT-Cebu_<Report>_<period>.xlsx`, e.g. `PT-Cebu_Monthly-PnL_2026-01_to_2026-12.xlsx`.

## Report catalogue (version 1)

The client's own workbooks are in `data/client-source/` (git-ignored, real client data). Keep the first columns of Monthly P&L and Repair orders identical to theirs (names in capitals, same order); extra columns go after. Their "service under warranty / out of warranty" dealer reports (NO., DOC NO., RO NO., DATE, PROJECT/CUSTOMER NAME, REPORTED PROBLEM, SCOPE OF REPAIR, LABOR / OTHER CHARGES, STATUS or DATES OF PAYMENT) are not built yet.

| Report (`[report]` slug) | Source view | Paper | Columns |
|---|---|---|---|
| Monthly P&L (`monthly-pnl`) | `v_monthly_pnl` | A4 portrait | MONTH · TOTAL QUOTATION · ACTUAL EXPENSES · PROFIT (the client's SUMMARY sheet, same order and wording) · then MECHANIC OVERTIME · MARGIN · JOBS; below the table the shop overhead and the net profit |
| Repair Orders (`repair-orders`) | `v_repair_order_totals` | A4 landscape | The client's monthly sheet (EXPENSES AND PROFIT REPORTS), same order and wording: RO# · RO DATE · MECHANIC (people who completed a task on the order) · PROJECTS/CUSTOMERS (`customer / plate`, else unit type) · LABOR CHARGE · MOBILIZATION · MISCELLANEOUS · TOTAL QUOTATION · MECHANIC OVERTIME · ACTUAL EXPENSE · PROFIT · PAYMENT DATE (latest payment, or Collectible while a completed order is not fully paid); then STATUS · BALANCE |
| Collectibles (`collectibles`) | `v_collectibles` | A4 portrait | RO # · Customer · Order date · Total quotation · Paid · Balance · Days unpaid · Aging (as of the day the file is made, whatever the period) |
| Expenses (`expenses`) | `expenses` | A4 portrait | Date · RO # · Category · Description · Amount · Status, plus a "By category" block |
| Per mechanic (`mechanics`) | `v_mechanic_jobs` | A4 portrait | NO. · MECHANIC · POSITION · ORDERS · TASKS · REVENUE SHARE (an order is shared equally between the people who completed a task on it); totals of tasks and revenue |
| Warranty (`warranty`) | `v_warranty_summary` | A4 portrait | MONTH · WARRANTY JOBS · OTHER JOBS · WARRANTY QUOTATION · OTHER QUOTATION · WARRANTY SHARE (a formula); totals |
| Per customer (`customers`) | `v_customer_revenue` | A4 portrait | CUSTOMER (★ VIP) · ORDERS · TOTAL QUOTATION · PROFIT · PAID · BALANCE (a formula); every customer with a completed order, all time (not the period, not only the top 20 of the page) |

Every report on the Reports page has its sheet and every sheet has its report page: the header's one "Download Excel" button builds exactly the report that is on screen (Repair orders is the client's monthly sheet, listed on its own page), and its arrow offers the whole workbook. The
Collectibles file follows the aging group when the page is filtered to one (`?aging=over-90`). The workbook "Full report" (`all`) puts all seven sheets in
one file, in the order of the Reports page: Monthly P&L, Repair orders, Per mechanic, Warranty, Expenses, Collectibles, Per customer.

**File names.** A report that follows the period is `PT-Cebu_<Report>_<from>_to_<to>.xlsx`. Collectibles (as of today) and Per customer (all time) do not,
so their names carry today's date instead (`PT-Cebu_Collectibles_2026-12-22.xlsx`, `PT-Cebu_Collectibles_over-90_2026-12-22.xlsx`): a name never
suggests dates that were not used.

Not a report: **System updates** (`/admin/updates/export`, Admin only; `features/system-updates/excel.ts`) uses the same sheet builder.

## Sheet layout (top to bottom)

| Rows | Content |
|---|---|
| 1 | Brand band: company name on navy, merged across the table width, amber line under it |
| 2 | Report title, 14 pt bold navy |
| 3 | Period and filters in words, e.g. "January – December 2026 · All customers · Completed only" |
| 4 | "Generated [date time] by [user name]" in grey 9 pt |
| 5 | blank |
| 6 | Table header (repeats on every printed page) |
| 7… | Data rows |
| after data | Totals row |
| +3 | Signature block: Prepared by · Checked by · Approved by — a line, then name and date under each |

## Visual rules

### Palette (define once in `lib/excel/theme.ts`)

| Token | Hex | Used for |
|---|---|---|
| navy | `#1E3A5F` | brand band (row 1), table header fill, totals borders |
| navyText | `#0F2742` | report title, totals text, signature labels |
| amber | `#F59E0B` | 2.25 pt accent line under the brand band — the only accent |
| slate50 | `#F8FAFC` | zebra rows |
| slate200 | `#E2E8F0` | row borders, totals fill |
| slate400 | `#94A3B8` | "Generated by" line, signature hints |
| slate600 | `#475569` | period line, notes |

Status chips (fill / bold text), the same colors as the app's UI badges:

| Value | Fill | Text |
|---|---|---|
| Pending | `#FEF3C7` | `#92400E` |
| Completed, Paid | `#DCFCE7` | `#166534` |
| Cancelled, Unpaid | `#FEE2E2` | `#991B1B` |
| Partial | `#FFEDD5` | `#9A3412` |
| Warranty | `#DBEAFE` | `#1E40AF` |
| Aging 0–30 / 31–60 / 61–90 / Over 90 | `#F1F5F9` / `#FEF3C7` / `#FFEDD5` / `#FEE2E2` | `#334155` / `#92400E` / `#9A3412` / `#991B1B` |

### Styling

- Font **Arial** everywhere. 10 pt body, 10 pt bold header, 9 pt meta and footer.
- Row 1: brand band — navy fill across the table width, white 15 pt bold "PT CEBU SERVICE · Fleet & Repair",
  height 28, amber medium bottom border. Row 2: title 14 pt bold navyText.
- Header row: navy fill, white bold text, centred, wrap text, height 30.
- Body: slate200 bottom border per row; slate50 zebra on even rows. No vertical lines.
- Totals row: bold navyText on slate200, thin navy top border, double navy bottom border.
- Hide gridlines (`showGridLines: false`) so the sheet looks like the printout.
- Chip colors are **conditional formats** (`cell = "Pending"` → style), not static fills, so a value typed
  over during review recolors itself. Chip cells are centred and always show the word — readable in greyscale.
- Negative money and percentages print red in parentheses (see Numbers).
- VIP customers: prefix the name with "★ " and explain the star in the note under the totals.
- One accent only. No gradients, no colored fonts in data cells besides chips and negatives.

## Numbers

| Kind | Format | Notes |
|---|---|---|
| Money | `"₱"#,##0.00;[Red]("₱"#,##0.00);"-"` | quote the ₱; negatives red in parentheses, zero as a dash |
| Percent | `0.0%;[Red](0.0%);"-"` | store fractions (0.25), never 25 |
| Date | `dd-mmm-yyyy` | real dates, never text; the Excel source data uses free text — the app never does |
| Count | `#,##0` | |
| IDs (RO #, plate) | text | so leading zeros survive |

- **Totals, profit, balance and margin are Excel formulas** (`=SUM(...)`, `=K7-L7-M7`), so a manager can
  correct a number on paper-review and the sheet still adds up. Raw inputs (charges, payments) are values.
- Profit = total quotation − mechanic overtime − actual expense, the same rule as `v_repair_order_totals`.
- Guard divisions: `=IF(B7=0,"",E7/B7)`.
- Totals that must follow a status use `SUMIFS`, e.g. repair orders `=SUMIFS(K7:K12,$R$7:$R$12,"Completed")` (the sheet lists every status, the totals count completed orders, like the on-screen report),
  expenses `=SUMIFS(E7:E13,F7:F13,"Completed")` — the same rules the app's views apply.
- Set `workbook.calcProperties.fullCalcOnLoad = true` so Excel computes every formula when the file opens.
- Use only Excel 2007-era functions (SUM, SUMIFS, IF, INDEX/MATCH, DATE). No XLOOKUP, FILTER or LET.

## Print setup (every sheet)

- A4, orientation from the builder (landscape for wide tables), fit to **1 page wide**, any height.
- Margins: 0.5" left/right, 0.6" top/bottom. Centre horizontally.
- Print titles: repeat the table header row. Print area: row 1 to the end of the signature block.
- Footer: left "PT Cebu · <report title>", right "Page &P of &N".
- Freeze panes below the header row; autofilter on the header row.

## Column widths

Set explicit widths (characters): ID 10 · date 12 · names 28 · description 40 · money 14 · status 12.
Never leave Excel's default width on a money column; `#####` on paper is a failed report.

## Checklist before you commit an export

1. Opens in Excel and LibreOffice with no repair prompt.
2. Print preview: one page wide, header repeats, signature block on the last page, nothing cut off.
3. Totals match the on-screen report for the same filters.
4. Staff gets 403 from the export route.
5. Sample workbook regenerated if the design changed.
