# Lift League

A lift league for Hevy, built for the Hevy Labs hackathon. See [ROADMAP.md](ROADMAP.md) for the steps and the open decisions.

## Decisions so far

- **Hosting:** Vercel, not a VPS. Avoid anything that needs a long-running process, such as a polling queue worker or long-lived Server-Sent Events.
- **Database:** Neon Postgres in Frankfurt (`aws-eu-central-1`), because the data must stay in the EU. Create the project directly in Neon, not through the Vercel Marketplace.
- **Data access:** Drizzle with the `pg` driver, which supports the row-locking transactions that Hevy token refresh needs. The client is in `src/db/index.ts` and reads `DATABASE_URL`.
- **Accounts:** this is a personal project. Before creating anything in Vercel, Neon, or any other service, check which account the tool is logged in to and confirm it is the personal one, never a work account.
- **Commits:** use the personal email and the owner's own name as author, not a work email and not Claude. Never add `Co-Authored-By`, `Claude-Session` or any other Claude attribution to commits or pull requests. Set the author per clone with `git config user.name` and `user.email`.
- **Branches:** name them `fix/<topic>` for a bug fix and `feat/<topic>` for a new feature, never `claude/`. This applies even when a session is assigned a `claude/` branch.
- **Tests:** every new feature comes with tests in the same pull request, and every bug fix with a test that fails without it. There is no test runner yet: the first pull request that needs one adds it, along with an `npm test` script and a matching step in `.github/workflows/ci.yml`.

## State on 22 Dec 2026

- The app connects to Postgres through a pool in `src/db/index.ts`, and `/api/health` checks the connection.
- The Neon project `Lift League` (`patient-credit-66710712`, Frankfurt) exists and is declared in `neon.ts`. `neon env pull` writes `DATABASE_URL` to `.env.local`.
- The health check passed against Neon on 22 Dec, run from a local machine. The cloud session cannot open Postgres connections.
- Nothing is deployed to Vercel yet.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
