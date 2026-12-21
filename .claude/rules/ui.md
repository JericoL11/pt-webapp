---
paths:
  - "app/**"
  - "components/**"
  - "features/**/components/**"
---

# UI rules

The clickable reference for every screen is the "PT Cebu fleet service app skeleton" canvas. Build with shadcn/ui
(see the `shadcn` skill) on Tailwind CSS v4. Data tables use TanStack Table; charts use shadcn charts (Recharts).

## Page pattern (every module)

| Route | Page | Notes |
|---|---|---|
| `/x` | List — the main page | Title, short description, primary "Add …" button top-right, search + filters, table, pagination |
| `/x/new` | Create form | Breadcrumb, card form in sections, Cancel + Save in the footer |
| `/x/[id]/edit` | Update form | The same `<module>-form.tsx` as create, prefilled |
| `/x/[id]` | Details (Customers, Repair orders) | Read-only. Tabs **Details · History**. Actions in the header. Customers edit in a Dialog (`?edit=1`) |

- Status is never a form field: it changes only through the workflow buttons.
- The History tab uses the shared `RecordHistory` component: audit-column summary card + change table from
  `audit_logs` (when, who, action, field before → after).
- Every async section has a `<Suspense>` fallback using shadcn `Skeleton`, shaped like the content.
- Use `loading.tsx` only where the whole page waits; prefer smaller boundaries.

## Look

- Brand: navy `#1E3A5F` (dark sidebar `#0F2742`), single accent amber `#F59E0B`, neutrals from Tailwind zinc/slate.
- Sidebar: dark navy, icons (lucide-react), collapsible groups (Overview, Operations, Finance, Administration),
  count badges, active item with an amber bar. Groups and items are filtered by role with `can()`.
- Status badges (same colors in the app and in Excel exports):
  Pending amber · Completed green · Cancelled red · Paid green · Partial orange · Unpaid red · Warranty blue ·
  VIP: "★ VIP", yellow outline.
- Money: `₱` with thousands separators and 2 decimals, right-aligned in tables. Dates: `Dec 21, 2026`.
- Never rely on color alone: badges always show the word.

## Accessibility and forms

- Every input has a visible label; errors appear under the field (`aria-invalid`, `aria-describedby`).
- Buttons and links are at least 40px tall; focus rings stay visible.
- Disable the submit button and show a spinner while `pending` (from `useActionState`).
- Show success with a toast (shadcn `sonner`) after redirect; show action errors inline at the top of the form.
- Destructive or workflow actions (Cancel, Deactivate) confirm with an `AlertDialog`; Cancel asks for a reason.
