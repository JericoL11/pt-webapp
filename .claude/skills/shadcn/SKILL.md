---
name: shadcn
description: How to build UI in the PT Cebu app with shadcn/ui (Radix, Tailwind v4): which components to use for lists, forms, dialogs, tabs, status badges and toasts, how to add components, and the brand tokens. Use before creating or changing any page or component under app/, components/ or features/*/components/.
---

# shadcn/ui in this project

Style `radix-nova`, base color neutral, CSS variables, icons from `lucide-react`. Config is `components.json`.
Components live in `components/ui/` and are **ours to edit**, but prefer composing them over changing them.
The `cn()` helper is `@/lib/utils` (re-exports the shadcn-maintained `cn` package).

## Adding a component

```bash
npx shadcn@latest add <name>      # e.g. avatar, command, progress, radio-group
npx shadcn@latest add -o <name>   # overwrite an existing component (review the diff first)
```

Already added: button, input, label, textarea, select, checkbox, switch, card, table, tabs, badge, dialog,
alert-dialog, dropdown-menu, separator, skeleton, sonner, tooltip, sheet, popover, calendar, breadcrumb,
pagination, collapsible, scroll-area, field, spinner, command, input-group. Look in `components/ui/` before adding another.
There is no `form` component (react-hook-form); we use plain forms with `useActionState` + `field`.

## Which component for what

| Need | Use |
|---|---|
| Titled section of a form or details page | `SectionCard` (`components/layout/section-card.tsx`): navy header band, icon, title, header actions; a table inside gets a light header. Plain `Card` only for a panel with no title |
| List page table | `DataTableList` (TanStack Table drawn with shadcn parts, `components/layout/data-table.tsx`) in `<module>-table.tsx`, a Client Component that defines its columns; small tables inside a record use `Table` |
| Form layout | `FieldGroup`, `Field`, `FieldLabel`, `FieldDescription`, `FieldError` from `field.tsx`, with `Input`, `Textarea`, `Select`, `Switch`, `Checkbox` |
| Edit-in-place (customer edit, quick actions) | `Dialog` (modal), URL `?edit=1` |
| Confirm cancel / deactivate | `AlertDialog`; cancel asks for a reason in a `Textarea` |
| Details | `Tabs` (**Details · History**) |
| Row actions | `DropdownMenu` on an icon `Button` (`MoreHorizontal`), always with an `aria-label` |
| Page path | `Breadcrumb` |
| Filters on a list | `Input type="search"`, `SelectField` (below), `Tabs` for status |
| Dropdowns (forms, filters, dialogs) | `SelectField` from `components/layout/select-field.tsx` (shadcn Select with a styled list, optional helper text per choice, `emptyLabel` for "All …"). Never a bare `<select>`. It posts its value through a hidden input, so it works in GET filter forms and Server Action forms |
| Loading | `Skeleton` shaped like the content, inside `<Suspense>` |
| Success / error message | `toast.success(...)` from `sonner`; inline `FieldError` for validation |
| Pending submit | `Button disabled={pending}` with `<Spinner />` |
| Date picking | `DateField` (`components/layout/date-field.tsx`, `Popover` + `Calendar`); store ISO dates, display `MMM d, yyyy` with `date-fns` |
| Searchable dropdown with free text | `ComboboxField` (`components/layout/combobox-field.tsx`, `Popover` + `Command`) |
| Choose one from a long list (customers, vehicles) | `SearchSelectField` (`components/layout/search-select-field.tsx`) |
| Choose several (the employees of a scheduled task), like Select2 | `MultiSelectField` (`components/layout/multi-select-field.tsx`): chips, search, stays open |
| Paging | `Pagination` |

## Forms (Server Actions)

```tsx
"use client"
import { useActionState } from "react"
import type { ActionResult } from "@/lib/action-result"
import { createMechanic } from "../mechanics.actions"

const initial: ActionResult = { ok: true, data: undefined }

export function MechanicForm() {
  const [state, action, pending] = useActionState(createMechanic, initial)
  const error = (name: string) => (state.ok ? undefined : state.fieldErrors?.[name]?.[0])

  return (
    <form action={action}>
      <FieldGroup>
        <Field data-invalid={!!error("first_name")}>
          <FieldLabel htmlFor="first_name">First name</FieldLabel>
          <Input id="first_name" name="first_name" aria-invalid={!!error("first_name")} />
          <FieldError>{error("first_name")}</FieldError>
        </Field>
      </FieldGroup>
      {!state.ok && !state.fieldErrors && <p role="alert">{state.error}</p>}
      <Button type="submit" disabled={pending}>
        {pending && <Spinner />} Save mechanic
      </Button>
    </form>
  )
}
```

The action signature is `(prevState, formData) => Promise<ActionResult>` (`lib/action-result.ts`).
One form component serves create and edit: pass `defaultValues` and the record id when editing.

## Brand and status tokens (defined in `app/globals.css`)

- `primary` = navy `#1E3A5F`; `ring` is navy; the sidebar tokens are dark navy with an amber (`#F59E0B`) active marker.
- Status colors are Tailwind utilities: `bg-status-pending text-status-pending-foreground`, and the same for
  `completed`, `cancelled`, `partial`, `warranty`; `bg-vip text-vip-foreground` for the ★ VIP badge.
- Build one `StatusBadge` and one `VipBadge` in `components/` and reuse them; never hand-color a status.

## Rules

- Server Components by default. Add `"use client"` only for interactive pieces (forms, dialogs, tabs state, tables
  with sorting). Never import `lib/supabase/server.ts` or `admin.ts` in a Client Component.
- Icons: `lucide-react` only, 16–18px, with `aria-hidden` when decorative.
- Keep touch targets 40px+ tall, visible focus rings, a label on every input, and words (not only color) on badges.
- Do not edit generated `components/ui/*` just to restyle one page; add a `className` at the use site.
- Money: format with `Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' })`, right-aligned.
