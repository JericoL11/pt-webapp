# Git rules

## Two long-lived branches: `dev` and `main`

- **`main` is live.** It is what the live app and the cloud database run. Nobody commits to it and **no feature ever goes straight
  into it**. It changes only when the user says `dev` is good and releases it (see Release below).
- **`dev` is development.** Every new feature is merged into `dev` first, and `dev` is what gets tested (against the local Docker
  database, see `supabase.md`). When `dev` is good, the user decides to release it to `main`.
- **One branch per feature** (one build step): `feature/<kebab-name>`, e.g. `feature/project-setup`,
  `feature/database-schema`, `feature/mechanics`. **Branch from an up-to-date `dev`** and merge back into `dev`, never into `main`.
- **Release** (only when the user says so): back up the cloud database, push the pending migrations to the cloud
  (`supabase.md`), then `git switch main && git merge --ff-only dev && git push origin main`. If `main` cannot fast-forward,
  stop and tell the user: something reached `main` that is not in `dev`.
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
