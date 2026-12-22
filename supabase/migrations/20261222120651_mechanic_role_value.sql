-- ============================================================================
-- A fifth role, 'mechanic', for the login of a mechanic or helper (a field employee).
-- Added in its own migration: Postgres cannot use a new enum value in the transaction that adds it.
-- The rules for the role are in the next migration (20261222120654_mechanic_role).
-- ============================================================================
alter type public.app_role add value if not exists 'mechanic';
