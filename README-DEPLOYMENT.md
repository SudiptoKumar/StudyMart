# StudyMart deployment: Vercel

Existing Vercel project only. Do not create a new project.

## Required environment variables

Set server-only values in Vercel, with separate Preview and Production values.
Key names are listed in `.env.example`. Real values never go in git or chat.

Preview uses its own Neon branch, its own `BETTER_AUTH_SECRET`, and published
seed data. Production uses the production Neon branch and draft seed only
until real products with files are ready.

## Database

Run migrations as the Neon owner with `DIRECT_URL`, then run
`db/migrations/0001_runtime_role.sql` and set the `sm_runtime` password in
Neon. Vercel `DATABASE_URL` must be the pooled connection for `sm_runtime`.

## Build

```bash
npm install
npm test
npm run build
```
