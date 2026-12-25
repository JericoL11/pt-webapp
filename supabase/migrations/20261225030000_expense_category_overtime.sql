-- ============================================================================
-- A new expense category, 'overtime'.
-- In its own migration: Postgres cannot use a new enum value in the transaction that adds it.
-- The Expenses list view learns the word in 20261225030300_list_views_chassis_overtime.
-- ============================================================================
alter type public.expense_category add value if not exists 'overtime' before 'other';
