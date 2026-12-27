/** One label and value on a details page. Wrap a few in `<dl className="grid gap-4 sm:grid-cols-2">`. A missing value shows "—". */
export function Detail({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm font-semibold text-primary">{label}</dt>
      <dd className="text-sm whitespace-pre-line">{children || "—"}</dd>
    </div>
  )
}
