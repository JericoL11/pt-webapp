import { formatDate, formatTime, manilaDay } from "@/lib/format"

/** When a record was added: the date, with the time in small text under it. Takes the database timestamp. */
export function CreatedAt({ value }: { value: string }) {
  if (!value) return <>—</>
  return (
    <span className="block whitespace-nowrap">
      {formatDate(manilaDay(value))}
      <span className="block text-xs text-muted-foreground">{formatTime(value)}</span>
    </span>
  )
}
