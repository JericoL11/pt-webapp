"use client"

import { useState } from "react"
import { toast } from "sonner"
import { AttachmentPicker } from "@/components/layout/attachment-picker"
import { ComboboxField } from "@/components/layout/combobox-field"
import { type DataColumn, DataTableList } from "@/components/layout/data-table"
import { DateField } from "@/components/layout/date-field"
import { FieldText, FieldTextarea } from "@/components/layout/field-text"
import { LoadingPill } from "@/components/layout/loading-pill"
import { MultiSelectField } from "@/components/layout/multi-select-field"
import { ReportNoteEditor } from "@/components/layout/report-note-editor"
import { PasswordInput } from "@/components/layout/password-input"
import { SearchSelectField } from "@/components/layout/search-select-field"
import { SelectField } from "@/components/layout/select-field"
import { StatusBadge } from "@/components/layout/status-badge"
import { TemporaryPasswordBox } from "@/components/layout/temporary-password-box"
import { ViewDetailsButton } from "@/components/layout/view-details-button"
import { type WorkflowBodies, WorkflowButtons, WorkflowMenu, type WorkflowTarget } from "@/components/layout/workflow-buttons"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Switch } from "@/components/ui/switch"
import { UNIT_TYPES } from "@/features/customers/unit-types"
import { formatDate, formatMoney } from "@/lib/format"

/** The interactive samples on the design system page. Nothing here reads or saves real data. */

const CUSTOMERS = [
  { value: "1", label: "Sample Hauling", description: "3 vehicles" },
  { value: "2", label: "Sample Builders", description: "1 vehicle" },
  { value: "3", label: "Sample Trading", description: "2 vehicles" },
]

export function FormSamples() {
  const [customer, setCustomer] = useState("")
  return (
    <div className="max-w-2xl space-y-5 rounded-lg border bg-card p-4">
      <FieldGroup>
        <div className="grid gap-5 sm:grid-cols-2">
          <FieldText name="sample-text" label="Text field" errors={undefined} description="Helper text sits under the field." required />
          <FieldText name="sample-error" label="Field with an error" errors={{ "sample-error": ["This is what an error looks like."] }} />
          <FieldText name="sample-money" label="Money (₱)" errors={undefined} inputMode="decimal" description="Accepts numbers only and opens the number keyboard." />
          <FieldText name="sample-phone" label="Phone" type="tel" errors={undefined} inputMode="numeric" maxDigits={11} description="11 digits starting with 09." />
          <Field>
            <FieldLabel htmlFor="sample-password">Password</FieldLabel>
            <PasswordInput id="sample-password" />
          </Field>
          <Field>
            <FieldLabel htmlFor="sample-select">Dropdown (short list)</FieldLabel>
            <SelectField
              id="sample-select" emptyLabel="All roles"
              options={[{ value: "a", label: "Admin", description: "Helper text per choice" }, { value: "b", label: "Manager" }]}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="sample-search">Search one in a long list</FieldLabel>
            <SearchSelectField
              id="sample-search" name="sample-search" value={customer} onValueChange={setCustomer} options={CUSTOMERS}
              placeholder="Choose a customer" emptyLabel="No customer"
            />
          </Field>
          <ComboboxField name="sample-combo" label="Dropdown with Others" options={UNIT_TYPES} description="Others lets you type a new name." />
          <MultiSelectField name="sample-multi" label="Choose several" options={CUSTOMERS} description="Chosen items show as chips." />
          <DateField name="sample-date" label="Date picker" defaultValue="2026-12-21" />
          <div className="flex items-center gap-3 self-end pb-2">
            <Switch id="sample-switch" defaultChecked />
            <label htmlFor="sample-switch" className="text-sm">Active</label>
          </div>
          <div className="sm:col-span-2">
            <FieldTextarea name="sample-notes" label="Multi-line field" errors={undefined} />
          </div>
        </div>
      </FieldGroup>
    </div>
  )
}

type Row = { code: string; name: string; status: "active" | "inactive"; hired: string | null; rate: number }

const ROWS: Row[] = Array.from({ length: 24 }, (_, i) => ({
  code: `MEC-${String(i + 1).padStart(4, "0")}`,
  name: `Sample mechanic ${i + 1}`,
  status: i % 5 === 4 ? "inactive" : "active",
  hired: i % 3 === 0 ? null : `2026-${String((i % 12) + 1).padStart(2, "0")}-15`,
  rate: 500 + (i % 6) * 50,
}))

const COLUMNS: DataColumn<Row>[] = [
  { title: "No.", value: (r) => r.code, cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
  { title: "Name", value: (r) => r.name, cell: (r) => <span className="font-medium">{r.name}</span>, hideable: false },
  { title: "Hired", value: (r) => r.hired, cell: (r) => formatDate(r.hired), className: "hidden md:table-cell" },
  { title: "Daily rate", value: (r) => r.rate, cell: (r) => formatMoney(r.rate), numeric: true, className: "hidden md:table-cell" },
  { title: "Status", value: (r) => r.status, cell: (r) => <StatusBadge status={r.status} /> },
  {
    title: "Action", value: () => "", sortable: false, hideable: false, className: "w-20 text-right",
    cell: (r) => <div className="flex justify-end"><ViewDetailsButton href="/design-system#list" name={r.name} /></div>,
  },
]

export function ListTableSample() {
  return (
    <DataTableList
      rows={ROWS} columns={COLUMNS} noun="mechanics" searchHint="Name, number or status"
      cards={{ of: (r) => r.status, options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] }}
    />
  )
}

const BODIES: WorkflowBodies = {
  completed: "It will count toward profit. This is a sample, nothing changes.",
  cancelled: "It will no longer count. Give a reason. This is a sample, nothing changes.",
  pending: "It can be edited again. This is a sample, nothing changes.",
}

export function WorkflowSamples() {
  const [status, setStatus] = useState<WorkflowTarget>("pending")
  const change = async (to: WorkflowTarget) => {
    setStatus(to)
    return { ok: true as const, data: { message: "Sample status changed." } }
  }
  const shared = { id: "sample", label: "this sample", noun: "order", status, canComplete: true, canCancel: true, bodies: BODIES, changeStatus: change }
  return (
    <div className="space-y-4 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge status={status} />
        <WorkflowButtons {...shared} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-muted-foreground">The same actions as one menu:</span>
        <WorkflowMenu {...shared} />
      </div>
    </div>
  )
}

export function FileAndNoteSamples() {
  const [names, setNames] = useState<string[]>([])
  const [note, setNote] = useState<string | null>("Replaced the front brake pads and tested on the road.")
  return (
    <div className="max-w-2xl space-y-5 rounded-lg border bg-card p-4">
      <div className="space-y-2">
        <p className="text-sm font-semibold text-primary">Photos or PDFs</p>
        <AttachmentPicker remaining={5 - names.length} onPrepared={(files) => setNames((all) => [...all, ...files.map((f) => f.file.name)])} />
        {names.length ? <p className="text-sm text-muted-foreground">Ready (not uploaded here): {names.join(", ")}</p> : null}
      </div>
      <ReportNoteEditor
        id="sample" note={note} canEdit required={false} heading="Sample mechanic" label="Service note" emptyText="No note was written."
        save={async (_id, text) => {
          setNote(text || null)
          return { ok: true as const, data: { message: "Sample note saved." } }
        }}
      />
      <TemporaryPasswordBox username="sample1" password="sample-only" />
    </div>
  )
}

export function FeedbackSamples() {
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => toast.success("Juan Dela Cruz was added.")}>Success toast</Button>
      <Button variant="outline" onClick={() => toast.error("The mechanic could not be saved. Try again.")}>Error toast</Button>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="destructive">Confirm dialog</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this mechanic?</AlertDialogTitle>
            <AlertDialogDescription>
              They will no longer appear in lists. Their History is kept. This is a sample, nothing is deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export function LoadingPillSample() {
  const [show, setShow] = useState(false)
  return (
    <>
      <Button variant="outline" onClick={() => { setShow(true); setTimeout(() => setShow(false), 2000) }}>Show the loading pill</Button>
      {show ? <LoadingPill /> : null}
    </>
  )
}
