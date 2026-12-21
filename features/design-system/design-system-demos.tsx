"use client"

import { toast } from "sonner"
import { ComboboxField } from "@/components/layout/combobox-field"
import { DateField } from "@/components/layout/date-field"
import { FieldText, FieldTextarea } from "@/components/layout/field-text"
import { SelectField } from "@/components/layout/select-field"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import { Switch } from "@/components/ui/switch"
import { UNIT_TYPES } from "@/features/customers/unit-types"

/** The interactive samples on the design system page: form controls, toasts and the confirm dialog. */
export function FormSamples() {
  return (
    <div className="max-w-2xl space-y-5 rounded-lg border bg-card p-4">
      <FieldGroup>
        <div className="grid gap-5 sm:grid-cols-2">
          <FieldText name="sample-text" label="Text field" errors={undefined} description="Helper text sits under the field." required />
          <FieldText name="sample-error" label="Field with an error" errors={{ "sample-error": ["This is what an error looks like."] }} />
          <SelectField
            id="sample-select" aria-label="Select" emptyLabel="All roles"
            options={[{ value: "a", label: "Admin", description: "Helper text per choice" }, { value: "b", label: "Manager" }]}
          />
          <ComboboxField name="sample-combo" label="Searchable dropdown" options={UNIT_TYPES} description="Type to search. Others lets you type a new name." />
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
