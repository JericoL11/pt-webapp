-- A new expense category, 'daily_rate'. It is added on its own: a new enum value cannot be used in the transaction that adds it.

alter type public.expense_category add value if not exists 'daily_rate' before 'other';
