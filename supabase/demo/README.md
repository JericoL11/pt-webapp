# Demo data for the Reports page

Fake customers, mechanics, repair orders, payments, expenses and tasks, so the Reports page, its charts and the Excel exports have
something to show. **Not a migration** and never run automatically. Every demo row is tagged and can be removed with one command.

**Use it on the local Docker database. Never on a live database** (one with real users or the client's real data): it would show up
in their reports, totals, lists and the scheduler, and while it runs it briefly blocks writes to those tables. The cloud project is
fine only while it is still a development database with no real data, and then only after a backup.

| File | What it does |
|---|---|
| `seed-demo-data.sql` | Adds the demo data. If it is already there it changes nothing. |
| `remove-demo-data.sql` | Deletes the demo data and only that. Harmless when there is none. |
| `demo-data-status.sql` | Counts the demo rows in the database (all zeros = clean). |

## Run it

Local database (`supabase start`):

```
npx supabase db query -f supabase/demo/seed-demo-data.sql
npx supabase db query -f supabase/demo/demo-data-status.sql
npx supabase db query -f supabase/demo/remove-demo-data.sql
```

Cloud project (only while it is a development database): take a backup first (see `.claude/rules/supabase.md`), then add `--remote --yes` to each command. Remove the demo data before the client's real data goes in.

## What it adds (dates are relative to the day you run it)

- 20 customers (3 VIP) with one unit each, and 20 mechanics and helpers (14 + 6).
- 40 repair orders: 20 recent (14 completed and paid, 3 pending, 3 cancelled) and 20 older completed ones with a balance
  (10 partial, 10 unpaid) spread over the aging groups, so Collectibles has 20 rows.
- Two people with a completed task on every completed order, so Per mechanic lists all 20 people.
- 45 expenses (completed, pending and cancelled, on orders and as shop overhead), 24 payments, 71 tasks.

## How it stays safe

- Every demo row has an id starting with `de000000-` and is visibly tagged: `[DEMO]` before a customer's name, `(DEMO)` after an
  employee's last name, `RO-D###` repair order numbers, `Demo:` in expense descriptions.
- Removal deletes only those ids, plus anything added later to a demo order, customer or employee (a payment, an expense, a task) and
  the History entries of those rows. Real records are never touched.
- Both scripts are one `do` block: if anything fails, nothing changes. They switch off only the app's own triggers while they run
  (foreign keys stay on) and switch them back on at the end. The seed writes no History entries, so removal leaves the History as it was.
- Rows are deleted for good (no soft delete), which is what gets the database back to how it was.
