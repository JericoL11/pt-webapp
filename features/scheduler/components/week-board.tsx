import Link from "next/link"
import { Plus } from "lucide-react"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TaskCard } from "@/features/scheduler/components/task-card"
import type { BoardEmployee, TaskRow } from "@/features/scheduler/scheduler.queries"
import { dayLong, dayShort, weekdayShort } from "@/features/scheduler/week"
import { cn } from "@/lib/utils"

type Row = { employee: BoardEmployee; byDay: Record<string, TaskRow[]> }

/**
 * The week board for back office: a row for each employee, a column for each day (Monday to Sunday). Today's column is tinted.
 * The "+" in a cell adds a task for that person on that day. On a phone the board is replaced by `DayList`.
 */
export function WeekBoard({
  days, rows, today, addHref,
}: {
  days: string[]
  rows: Row[]
  today: string
  /** The address that opens the Add task window for an employee on a day. */
  addHref: (date: string, employeeId: string) => string
}) {
  if (rows.length === 0) {
    return <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">No employees match.</p>
  }
  return (
    <div className="hidden overflow-hidden rounded-md border md:block">
      <Table className="min-w-[1000px] table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="w-44">Employee</TableHead>
            {days.map((d) => (
              <TableHead key={d} className={cn(d === today && "underline decoration-sidebar-primary decoration-2 underline-offset-4")}>
                {weekdayShort(d)} {dayShort(d)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ employee, byDay }) => (
            <TableRow key={employee.id}>
              <TableCell className="align-top">
                <div className="font-medium">{employee.name}</div>
                <div className="font-mono text-xs text-muted-foreground">{employee.employeeNo}</div>
              </TableCell>
              {days.map((d) => (
                <TableCell key={d} className={cn("space-y-1.5 align-top", d === today && "bg-primary/5")}>
                  {byDay[d]?.map((t) => <TaskCard key={t.id} task={t} />)}
                  <IconTooltip label="Add task">
                    <Button asChild variant="ghost" size="icon" className="text-muted-foreground">
                      <Link href={addHref(d, employee.id)} scroll={false} aria-label={`Add a task for ${employee.name} on ${dayLong(d)}`}><Plus /></Link>
                    </Button>
                  </IconTooltip>
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
