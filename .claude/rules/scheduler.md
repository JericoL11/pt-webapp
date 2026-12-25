---
paths:
  - "features/scheduler/**"
  - "app/(app)/scheduler/**"
  - "features/repair-orders/**"
---

# Scheduler UI rules

Loads when working on the Scheduler or the repair order form. General rules are in `design-system.md`.

- **Scheduler** (`features/scheduler/components/`: `TaskCalendar`, `MyWeek`, `TaskCard`): back office sees everyone's tasks by day, week,
  month and year (`@ilamy/calendar`; only the period on screen loads); Staff see only their own "my tasks today" list. Drag a pending
  task to move it; click a day or "New" for the Add task window (radio: simple schedule/appointment, or repair order, which needs the order and
  is for mechanics and helpers only, so office staff are not offered; a simple schedule can be for anyone free that day and may name a customer, optional). The calendar chip stays first name + title: the customer (the task's own or the order's) shows only on pointing at a task and on its page (a click or tap on a task opens a small card with it and an "Open task" button). From a repair
  order's own page the radio still shows, with "A repair order" selected and the order fixed. Colors from status tokens, never a hex
  (pending amber, completed green, cancelled red and struck through, painted by our own `renderEvent`); a chip by kind (repair order amber
  wrench `--chart-2`, simple schedule green calendar-clock `--chart-4`) with a key above the calendar; the Year view's dots use the same
  two colors. No separate board or people rows: the employee and position filters are the per-person view.
- **Task page source:** show a "Source" row only for a task from a repair order (link, plus customer for back office). Opened with
  `?from=<order id>` (honoured only if it matches the task's order), the breadcrumb is `Repair orders / RO-… / task` and Delete returns to the order.
- **`AvailableMechanics`:** back office only, beside the repair order form: who is free on the order's date, search box, scrolling list,
  busy people with task counts. On a new order ticked people get an all-day task on save (`mechanicIds`).
