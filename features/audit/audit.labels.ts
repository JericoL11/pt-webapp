/** Plain words for the log's table and action names. The same words are in the database view `v_audit_log_list`. */
export const MODULE_LABELS: Record<string, string> = {
  customers: "Customers",
  customer_contacts: "Customer contacts",
  vehicles: "Vehicles",
  vehicle_brands: "Vehicle brands",
  vehicle_types: "Vehicle types",
  employees: "Employees",
  profiles: "Users",
  repair_orders: "Repair orders",
  repair_order_mechanics: "Repair order mechanics",
  payments: "Payments",
  repair_order_labor: "Labor charges",
  expenses: "Expenses",
  expense_overtime: "Overtime",
  expense_daily_rate: "Daily rate",
  expense_attachments: "Expense files",
  schedule_tasks: "Tasks",
}

export const ACTION_VALUES = ["create", "update", "status_change", "delete"] as const

export const ACTION_LABELS: Record<(typeof ACTION_VALUES)[number], string> = {
  create: "Created",
  update: "Updated",
  status_change: "Status changed",
  delete: "Deleted",
}
