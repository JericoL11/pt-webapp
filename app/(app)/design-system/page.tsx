import type { Metadata } from "next"
import Link from "next/link"
import { Suspense, type ReactNode } from "react"
import { Banknote, ClipboardList, Pencil, Plus, Trash2, Wrench } from "lucide-react"
import { DateRangeField } from "@/components/layout/date-range-field"
import { Detail } from "@/components/layout/detail"
import { HelpInfo } from "@/components/layout/help-info"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { FilterSubmit, ListFilters } from "@/components/layout/list-filters"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { PageHeader } from "@/components/layout/page-header"
import { PageSkeleton } from "@/components/layout/page-skeleton"
import { ReportChart } from "@/components/layout/report-chart"
import { StatGrid } from "@/components/layout/stat-grid"
import { StatTile } from "@/components/layout/stat-tile"
import { TrendChange } from "@/components/layout/trend-change"
import { StatusBadge, type Status } from "@/components/layout/status-badge"
import { RecordTabs } from "@/components/layout/record-tabs"
import { SectionCard } from "@/components/layout/section-card"
import { UrlDialog } from "@/components/layout/url-dialog"
import { VipBadge, VipStar } from "@/components/layout/vip-badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { FeedbackSamples, FileAndNoteSamples, FormSamples, ListTableSample, LoadingPillSample, WorkflowSamples } from "@/features/design-system/design-system-demos"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { formatDate, formatMoney } from "@/lib/format"
import { firstParam } from "@/lib/search-params"

export const metadata: Metadata = { title: "Design system" }

const COLORS = [
  { name: "Primary (navy)", cls: "bg-primary", use: "Primary buttons, links, focus ring, active tab" },
  { name: "Sidebar", cls: "bg-sidebar", use: "App navigation, window headers and table header rows" },
  { name: "Sidebar accent (amber)", cls: "bg-sidebar-primary", use: "Active bar, one highlight per screen at most" },
  { name: "Background", cls: "bg-background border", use: "Page" },
  { name: "Card", cls: "bg-card border", use: "Panels" },
  { name: "Muted", cls: "bg-muted", use: "Subtle blocks" },
  { name: "Destructive", cls: "bg-destructive", use: "Delete and errors only" },
]

const STATUSES: Status[] = ["pending", "completed", "cancelled", "paid", "partial", "unpaid", "warranty", "expenses-pending", "active", "inactive", "main-contact", "in-testing", "live"]

const CONTENTS = [
  ["colors", "Colors"], ["type", "Typography"], ["buttons", "Buttons"], ["badges", "Badges"], ["page", "Page header and tabs"],
  ["list", "List table"], ["table", "Record table"], ["windows", "Windows"], ["details", "Details page"], ["sections", "Sections"],
  ["forms", "Form controls"], ["range", "Date range"], ["cards", "Cards"], ["charts", "Charts"], ["workflow", "Status actions"],
  ["files", "Files and notes"], ["feedback", "Feedback"], ["loading", "Loading and empty"],
] as const

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"]
const QUOTATION = [120000, 98000, 143000, 131000, 162000, 155000]
const PROFIT = [42000, 31000, 56000, 47000, 63000, 58000]

const RANGE_PRESETS = [
  { label: "This month", from: "2026-12", to: "2026-12" },
  { label: "Last 3 months", from: "2026-10", to: "2026-12" },
  { label: "This year", from: "2026-01", to: "2026-12" },
]

function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-4">
      <div className="space-y-1">
        <h2 className="text-base font-semibold">{title}</h2>
        {note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
      </div>
      {children}
    </section>
  )
}

async function DesignSystemContent({ searchParams }: PageProps<"/design-system">) {
  await requireRole(rolesFor("designSystem.view"))
  const sp = await searchParams
  const dialogOpen = firstParam(sp.dialog) === "1"
  const month = (value: string | undefined, fallback: string) => (value && /^2026-(0[1-9]|1[0-2])$/.test(value) ? value : fallback)
  const from = month(firstParam(sp.from), "2026-01")
  const to = month(firstParam(sp.to), "2026-12")

  return (
    <>
      <PageHeader
        title="Design system"
        description="Every shared piece of the app, built from the real components. Rules are in .claude/rules/design-system.md."
      />

      <nav aria-label="On this page" className="flex flex-wrap gap-2">
        {CONTENTS.map(([id, label]) => (
          <Button key={id} asChild variant="outline">
            <Link href={`#${id}`} data-no-page-loading>{label}</Link>
          </Button>
        ))}
      </nav>

      <div className="space-y-10">
        <Section id="colors" title="Colors" note="Tokens live in app/globals.css. Never hard-code a hex in a component.">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {COLORS.map((c) => (
              <div key={c.name} className="flex items-center gap-3 rounded-lg border bg-card p-3">
                <div className={`size-12 shrink-0 rounded-md ${c.cls}`} aria-hidden />
                <div className="min-w-0">
                  <p className="text-sm font-medium">{c.name}</p>
                  <p className="text-xs text-muted-foreground">{c.use}</p>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section id="type" title="Typography">
          <div className="space-y-3 rounded-lg border bg-card p-4">
            <p className="text-2xl font-semibold tracking-tight">Page title, text-2xl semibold</p>
            <p className="text-base font-semibold">Section title, text-base semibold</p>
            <p className="text-sm">Body text, text-sm</p>
            <p className="text-sm text-muted-foreground">Helper and secondary text, text-sm muted</p>
            <p className="font-mono text-xs">MEC-0001 · EMP-0001 (codes, Geist Mono text-xs)</p>
          </div>
        </Section>

        <Section id="buttons" title="Buttons" note="Sentence case, start with a verb. Icons are 16px and the Button sizes them. Touch targets are at least 40px on phones. An icon-only button gets an IconTooltip (hover it) and keeps its aria-label.">
          <div className="flex flex-wrap items-center gap-2">
            <Button><Plus /> Add customer</Button>
            <Button variant="outline"><Pencil /> Edit</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Clear</Button>
            <Button variant="destructive">Delete</Button>
            <Button variant="link">Link</Button>
            <Button disabled><Spinner /> Saving…</Button>
            <IconTooltip label="Edit">
              <Button variant="ghost" size="icon-sm" aria-label="Edit sample"><Pencil /></Button>
            </IconTooltip>
          </div>
        </Section>

        <Section id="badges" title="Badges" note="Status always shows its word, never color alone. The same colors are used in Excel exports.">
          <div className="flex flex-wrap items-center gap-2">
            {STATUSES.map((status) => (
              <StatusBadge key={status} status={status} />
            ))}
            <VipBadge />
            <span className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-sm"><VipStar /> Lendy Co. (in a dropdown)</span>
          </div>
        </Section>

        <Section id="page" title="Breadcrumb, page header and tabs" note="Breadcrumb above the title on edit and details pages. Title left, main action right. Record pages add Details and History tabs that live in the URL.">
          <div className="space-y-4 rounded-lg border bg-card p-4">
            <PageBreadcrumb items={[{ label: "Customers", href: "/design-system" }, { label: "Juan Dela Cruz" }]} />
            <PageHeader
              title="Juan Dela Cruz"
              description="Contact details, vehicles and every change made to this customer."
              actions={<Button variant="outline"><Pencil /> Edit</Button>}
            />
            <RecordTabs tabs={[{ label: "Details", href: "/design-system", active: true }, { label: "History", href: "/design-system", active: false }]} />
          </div>
        </Section>

        <Section id="list" title="List table" note="Every list page: status cards, a search box, sorting by column header, page numbers, rows per page and a Columns menu. Add new records from the button in the page header. This is DataTableList with sample rows.">
          <ListTableSample />
        </Section>

        <Section id="table" title="Record table" note="A small table inside a record, a report or the Dashboard. In a bordered rounded container with a navy header row, the same color as the sidebar. Money is right-aligned with tabular numbers, missing values show an em dash.">
          <div className="overflow-hidden rounded-md border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead className="hidden md:table-cell">Hired</TableHead>
                  <TableHead className="text-right">Rate</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell className="font-mono text-xs">MEC-0001</TableCell>
                  <TableCell>Juan Dela Cruz</TableCell>
                  <TableCell className="hidden md:table-cell">{formatDate("2026-12-21")}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(1234.5)}</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-mono text-xs">MEC-0002</TableCell>
                  <TableCell>Pedro Reyes</TableCell>
                  <TableCell className="hidden md:table-cell">—</TableCell>
                  <TableCell className="text-right tabular-nums">—</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </Section>

        <Section id="windows" title="Windows" note="A window whose open state lives in the URL (?new=1), with the navy header. Customers, expenses, mechanics, employees and brands are added this way, and saving opens the new record's details page. Close it with Cancel, the X, Escape or Back.">
          <Button asChild><Link href="/design-system?dialog=1#windows" scroll={false}><Plus /> Add sample</Link></Button>
        </Section>

        <Section id="details" title="Details page" note="Read-only values with Detail, in a two-column list. Actions sit in the page header; Details and History tabs under the status.">
          <div className="max-w-2xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status="active" />
              <div className="flex gap-2">
                <Button variant="outline"><Pencil /> Edit</Button>
                <Button variant="outline" className="text-destructive"><Trash2 /> Delete</Button>
              </div>
            </div>
            <SectionCard title="Mechanic or helper" icon={Wrench}>
              <dl className="grid gap-4 sm:grid-cols-2">
                <Detail label="Position">Senior mechanic</Detail>
                <Detail label="Phone">09171234567</Detail>
                <Detail label={<>Daily rate<HelpInfo label="About the daily rate"><p>Pay for one day of work.</p></HelpInfo></>}>{formatMoney(650)}</Detail>
                <Detail label="Email">{null}</Detail>
              </dl>
            </SectionCard>
          </div>
        </Section>

        <Section id="sections" title="Sections" note="Every titled part of a form or details page is a SectionCard: a navy header band (the sidebar color) with an icon and the title in white, and actions on the right. Buttons on the band use the secondary variant. A table inside a section gets a light header row, so two navy bands never stack.">
          <div className="max-w-2xl space-y-6">
            <SectionCard title="Job" icon={ClipboardList}>
              <p className="text-sm text-muted-foreground">Fields and text go in the white body. Spacing inside is space-y-4.</p>
            </SectionCard>
            <SectionCard title="Charges" icon={Banknote} actions={<Button variant="secondary"><Plus /> Add charge</Button>}>
              <p className="text-sm text-muted-foreground">A section can carry its main action in the header.</p>
            </SectionCard>
            <SectionCard title="Mechanics and helpers" icon={Wrench}>
              <p className="text-sm text-muted-foreground">One icon per section from lucide-react, 16px, never the only meaning.</p>
            </SectionCard>
          </div>
        </Section>

        <Section id="forms" title="Form controls" note="One form for create and edit, labels always visible, errors under the field, forms at most max-w-2xl.">
          <FormSamples />
        </Section>

        <Section id="range" title="Date range" note="Every range of dates uses DateRangeField inside ListFilters: quick ranges on the left, a calendar, and it sends the filter itself. Here it counts whole months, as Reports do.">
          <ListFilters
            action="/design-system"
            controls={
              <>
                <DateRangeField key={`${from}-${to}`} fromName="from" toName="to" from={from} to={to} min="2026-01" max="2026-12" presets={RANGE_PRESETS} />
                <FilterSubmit icon="filter">Filter</FilterSubmit>
              </>
            }
          >
            <p className="text-sm text-muted-foreground">Chosen: {from} to {to}</p>
          </ListFilters>
        </Section>

        <Section id="cards" title="Cards" note="Every row of cards is a StatGrid of StatTiles. A change from before shows an arrow and a sign, green for good and red for bad.">
          <StatGrid>
            <StatTile label="Open repair orders" value="12" hint="3 waiting for parts" />
            <StatTile label="Profit this month" value={formatMoney(58000)} hint={<TrendChange now={58000} before={63000} />} />
            <StatTile label="Expenses" value={formatMoney(21400)} hint={<TrendChange now={21400} before={25000} lowerIsBetter />} />
            <StatTile label="Net profit" help={<p>Profit minus shop overhead.</p>} value={formatMoney(-3200)} negative hint="A loss shows in red" />
          </StatGrid>
        </Section>

        <Section id="charts" title="Charts" note="Chart.js only, through ReportChart, with the same numbers in a table under it.">
          <SectionCard title="Profit by month" icon={Banknote}>
            <ReportChart
              labels={MONTHS}
              series={[{ label: "Quotation", values: QUOTATION, color: "chart-1" }, { label: "Profit", values: PROFIT, color: "chart-2", kind: "line" }]}
              ariaLabel="Sample quotation and profit by month, January to June"
            />
            <div className="overflow-hidden rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Month</TableHead>
                    <TableHead className="text-right">Quotation</TableHead>
                    <TableHead className="text-right">Profit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {MONTHS.map((m, i) => (
                    <TableRow key={m}>
                      <TableCell>{m}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(QUOTATION[i])}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(PROFIT[i])}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </SectionCard>
        </Section>

        <Section id="workflow" title="Status actions" note="Status is never a form field: it changes only through these buttons, each with a confirmation. Cancel asks for a reason.">
          <WorkflowSamples />
        </Section>

        <Section id="files" title="Files and notes" note="The attachment picker shrinks photos in the browser. A completion note can be edited in place. A temporary password is shown once.">
          <FileAndNoteSamples />
        </Section>

        <Section id="feedback" title="Feedback and confirmations" note="Toast after every create, update and delete. Destructive actions confirm in an AlertDialog with the consequence in plain words.">
          <FeedbackSamples />
        </Section>

        <Section id="loading" title="Loading and empty" note="One indicator for one wait. Skeletons are shaped like the content; the pill and the full-screen page are shown by the layout.">
          <div className="flex flex-wrap items-center gap-6 rounded-lg border bg-card p-4">
            <div className="flex items-center gap-2 text-sm"><Spinner className="size-5 text-primary" /> Inline spinner</div>
            <div className="w-64 space-y-2"><Skeleton className="h-6 w-40" /><Skeleton className="h-4 w-full" /><Skeleton className="h-24 w-full" /></div>
          </div>
          <LoadingPillSample />
          <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">No vehicles yet.</p>
        </Section>
      </div>

      <UrlDialog open={dialogOpen} closeHref="/design-system#windows" title="Add sample" description="This is how a create window looks.">
        <div className="space-y-6">
          <SectionCard title="Customer" icon={ClipboardList}>
            <p className="text-sm text-muted-foreground">Inside a window a section shows a plain title above its fields.</p>
          </SectionCard>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="button">Add sample</Button>
            <Button asChild variant="outline"><Link href="/design-system#windows" scroll={false}>Cancel</Link></Button>
          </div>
        </div>
      </UrlDialog>
    </>
  )
}

export default function DesignSystemPage(props: PageProps<"/design-system">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DesignSystemContent {...props} />
    </Suspense>
  )
}
