# Git rules

## Two long-lived branches: `dev` and `main`

- **`main` is live.** It is what the live app and the cloud database run. Nobody commits to it and **no feature ever goes straight
  into it**. It changes only when the user says `dev` is good and releases it (see Release below).
- **`dev` is development.** Every new feature is merged into `dev` first, and `dev` is what gets tested (against the local Docker
  database, see `supabase.md`). When `dev` is good, the user decides to release it to `main`.
- **One branch per feature** (one build step): `feature/<kebab-name>`, e.g. `feature/project-setup`,
  `feature/database-schema`, `feature/mechanics`. **Branch from an up-to-date `dev`** and merge back into `dev`, never into `main`.
- **Release** (only when the user says "release dev"). A git merge never uploads migrations, so a release is two parts, **database first,
  then code**, because new code on `main` would ask the live app for tables or columns the cloud does not have yet:
  1. **Find the pending migrations**: compare `dev` with `main` and ask the cloud which migrations it has applied
     (`npx supabase db push --remote --dry-run`); the cloud is the source of truth. Tell the user the list, or that there are none.
  2. **Check each one**: it has its tested `supabase/rollbacks/<version>_<name>.down.sql` and the database tests pass
     (`npx supabase db reset` then `npx supabase test db`). If something is missing, stop and tell the user.
     **The reset wipes the local Docker data, logins included, so save it first and put it back after:**
     - Before: `npx supabase db dump --data-only --use-copy -f backups/<timestamp>-docker-before-release-data.sql`. Check that the
       file is not empty and holds rows; if not, do not reset.
     - After the tests: load it with `psql` in the `supabase_db_pt-webapp` container as `supabase_admin`, in one transaction
       (`--single-transaction -v ON_ERROR_STOP=1`). The file already switches triggers off for the load
       (`SET session_replication_role = replica;`). Leave out its `COPY "storage"."buckets"` block (the migrations already add the bucket).
     - Compare the row counts with the backup and tell the user. If the load fails (a new migration changed a table), nothing is loaded:
       keep the file and tell the user.
     - Same for any other `db reset`. Never run `npx supabase db reset --remote`: it wipes the live database.
  3. **Back up the cloud** (schema and data, `supabase.md`), then show the dry-run list.
  4. **Ask for the user's go-ahead before the real push** (it changes the live database) unless they already said to go ahead; stop on
     anything unexpected in the dry run. Then `npx supabase db push --remote --yes`, regenerate the types from the cloud and make sure
     they match the committed ones (fix that first if not).
  5. **Then the code**: `git switch main && git merge --ff-only dev && git push origin main`. If `main` cannot fast-forward, stop and
     tell the user: something reached `main` that is not in `dev`. If a migration failed on the cloud, stop before the merge (the live app
     keeps its old code) and undo it with its rollback file and the backup.
  6. **Report** what is live and what was not checked in the cloud app. A release with no pending migrations is just step 5.
  Never merge `dev` into `main` by hand while a migration is pending.
- A hotfix for a live problem is still a branch from `main`, merged into `main` and then into `dev` right away, and only when the user asks.
- **Commit subject**: `<Feature name>: <what changed>`, sentence case, no trailing period.
  Example: `Stored procedures: comments use the renamed procedure names`, `Mechanics: add list and form pages`.
  The feature name is the build step's name (Project setup, Database schema, Authentication, Employee registration,
  Mechanics, Customers and Fleet, Repair Orders, Expenses, Scheduler, Reports, Dashboard, Excel data import).
- Commit or push only when the user asks. Merge a feature branch into `dev` when the user confirms the step is
  done (fast-forward when possible). Push `dev` when asked; push `main` only as part of a release.
- **Delete a feature branch as soon as it is merged into `dev`**, locally (`git branch -d feature/<name>`, which refuses an unmerged
  branch) and on GitHub if it was pushed (`git push origin --delete feature/<name>`). The repository keeps only `dev` and `main`.
  Never use `-D` (force) to delete a branch.
- Do not add a Co-Authored-By line (or any other attribution trailer) to commit messages: the owner asked for none.
- Never commit: `.env.local` or any `.env*` except `.env.example`, anything under `data/` (real client data),
  `supabase/.temp/`, generated secrets or screenshots containing keys.
- Before committing, run `npm run lint` and `npm run build`; do not commit a failing build.
