"use client"

import { Plus, Trash2 } from "lucide-react"
import { useRef, useState } from "react"
import { ComboboxField } from "@/components/layout/combobox-field"
import { FieldText } from "@/components/layout/field-text"
import { StatusBadge } from "@/components/layout/status-badge"
import { Button } from "@/components/ui/button"
import { FieldError } from "@/components/ui/field"
import { CONTACT_POSITIONS } from "@/features/customers/contact-positions"

export type ContactInput = { id: string; position: string; name: string; phone: string; isMain: boolean }

/**
 * The contact persons of the customer form: any number of rows, one of them the main one. The whole list is posted as JSON in the
 * `contacts` field; a row's errors come back as "contacts.<row>.<field>".
 */
export function ContactsField({ defaultValue, errors }: { defaultValue: ContactInput[]; errors?: Record<string, string[]> }) {
  // `key` keeps each row's boxes with their row when another one is removed.
  const [rows, setRows] = useState(() => defaultValue.map((c, i) => ({ ...c, key: i })))
  const nextKey = useRef(defaultValue.length)
  const mainIndex = Math.max(0, rows.findIndex((r) => r.isMain))

  const change = (key: number, part: Partial<ContactInput>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...part } : r)))
  const add = () => {
    const key = nextKey.current++
    setRows((all) => [...all, { key, id: "", position: "", name: "", phone: "", isMain: all.length === 0 }])
  }

  const value = rows.map(({ id, position, name, phone }, i) => ({ id, position, name, phone, isMain: i === mainIndex }))

  return (
    <div className="space-y-4">
      <input type="hidden" name="contacts" value={JSON.stringify(value)} />
      {rows.length === 0 ? <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">No contact persons yet.</p> : null}

      {rows.map((row, i) => (
        <fieldset key={row.key} className="space-y-4 rounded-md border p-4">
          <legend className="sr-only">Contact {i + 1}</legend>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {i === mainIndex ? (
              <StatusBadge status="main-contact" />
            ) : (
              <Button type="button" variant="outline" size="sm" onClick={() => setRows((all) => all.map((r) => ({ ...r, isMain: r.key === row.key })))}>
                Make main contact
              </Button>
            )}
            <Button type="button" variant="ghost" size="icon" aria-label={`Remove contact ${i + 1}`} onClick={() => setRows((all) => all.filter((r) => r.key !== row.key))}>
              <Trash2 />
            </Button>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <ComboboxField
              name={`contacts.${i}.position`} label="Position" options={CONTACT_POSITIONS} errors={errors} defaultValue={row.position}
              othersPlaceholder="Type the position" onValueChange={(position) => change(row.key, { position })}
            />
            <FieldText name={`contacts.${i}.name`} label="Contact person" errors={errors} defaultValue={row.name} required onValueChange={(name) => change(row.key, { name })} />
            <FieldText
              name={`contacts.${i}.phone`} label="Phone number" type="tel" inputMode="numeric" maxDigits={11} errors={errors} defaultValue={row.phone}
              description="11 digits starting with 09, like 09171234567." onValueChange={(phone) => change(row.key, { phone })}
            />
          </div>
        </fieldset>
      ))}

      <FieldError errors={errors?.contacts?.map((message) => ({ message }))} />
      <Button type="button" variant="outline" onClick={add}><Plus /> Add contact</Button>
    </div>
  )
}
