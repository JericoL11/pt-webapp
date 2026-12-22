import Link from "next/link"
import { KeyRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { LoginRequestRow } from "@/features/employees/employees.queries"

/** Employees who still have no login, each with an Add login button that opens the window (?employee=<id>). */
export function LoginRequestsTable({ rows, hrefFor }: { rows: LoginRequestRow[]; hrefFor: (id: string) => string }) {
  return (
    <div className="overflow-hidden rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>No.</TableHead>
            <TableHead>Name</TableHead>
            <TableHead>Type</TableHead>
            <TableHead className="hidden md:table-cell">Job title or position</TableHead>
            <TableHead className="hidden lg:table-cell">Email</TableHead>
            <TableHead className="w-36"><span className="sr-only">Add login</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((e) => (
            <TableRow key={e.id}>
              <TableCell className="font-mono text-xs">{e.employeeNo}</TableCell>
              <TableCell className="font-medium">
                {e.fullName}
                {e.accountType === "system" ? <span className="block text-xs font-normal text-muted-foreground">System account</span> : null}
                {e.jobTitle ? <span className="block text-xs font-normal text-muted-foreground md:hidden">{e.jobTitle}</span> : null}
              </TableCell>
              <TableCell>{e.type === "field" ? "Field" : "Office"}</TableCell>
              <TableCell className="hidden md:table-cell">{e.jobTitle ?? "—"}</TableCell>
              <TableCell className="hidden lg:table-cell">{e.email ?? <span className="text-muted-foreground">none</span>}</TableCell>
              <TableCell className="text-right">
                <Button asChild size="sm" variant="outline">
                  <Link href={hrefFor(e.id)}><KeyRound /> Add login</Link>
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
