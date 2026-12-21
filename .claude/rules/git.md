# Git rules

- **One branch per feature** (one build step): `feature/<kebab-name>`, e.g. `feature/project-setup`,
  `feature/database-schema`, `feature/mechanics`. Branch from an up-to-date `main`.
- **Commit subject**: `<Feature name>: <what changed>`, sentence case, no trailing period.
  Example: `Stored procedures: comments use the renamed procedure names`, `Mechanics: add list and form pages`.
  The feature name is the build step's name (Project setup, Database schema, Authentication, Employee registration,
  Mechanics, Customers and Fleet, Repair Orders, Expenses, Scheduler, Reports, Dashboard, Excel data import).
- Commit or push only when the user asks. Merge a feature branch into `main` when the user confirms the step is
  done (fast-forward when possible).
- Do not add a Co-Authored-By line (or any other attribution trailer) to commit messages: the owner asked for none.
- Never commit: `.env.local` or any `.env*` except `.env.example`, anything under `data/` (real client data),
  `supabase/.temp/`, generated secrets or screenshots containing keys.
- Before committing, run `npm run lint` and `npm run build`; do not commit a failing build.
