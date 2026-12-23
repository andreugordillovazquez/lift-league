# Lift League

Challenge any friend on Hevy, whatever they lift. Built for Hevy Labs with Next.js and TypeScript, and hosted on Vercel.

## Run locally

You need Node.js 26 with npm 11 or later, the versions CI and Vercel use, and a recent version of Git, because the repository uses SHA-256.

```sh
git clone https://github.com/andreugordillovazquez/lift-league
cd lift-league
```

```sh
npm install
```

[Connect the database](#connect-the-database) and [Hevy](#connect-hevy), then start the app:

```sh
npm run dev
```

Open http://localhost:3000. The health check is at `/api/health`.

## Connect the database

Local development uses the `dev` branch of the Neon Postgres database. Production gets its connection from Vercel, so you never need it on your machine.

1. Ask the project owner to invite you to the `Lift League` project in Neon, with the Editor role.
2. Create your Neon account with the email address that was invited, and sign in:

   ```sh
   npx neonctl auth
   ```

3. Select the `dev` branch. This writes its `DATABASE_URL` to `.env.local`:

   ```sh
   npx neonctl checkout dev --project-id patient-credit-66710712
   ```

4. With the app running, check the connection:

   ```sh
   curl http://localhost:3000/api/health
   ```

   It should return `{"status":"ok","database":"ok"}`.

`.env.local` holds the database password and is ignored by git. Never commit it.

### Change the schema

Edit `src/db/schema.ts`, then create a migration and apply it to the `dev` branch:

```sh
npm run db:generate
npm run db:migrate
```

Production does not run migrations on deploy yet, so apply them there before merging.

## Connect Hevy

Signing in needs a [Hevy OAuth app](https://developers.hevy.com/apps) with the `modify-workout` scope and this redirect URL:

```
http://localhost:3000/api/auth/hevy/callback
```

Ask the project owner for the development app's credentials, and add them to `.env.local`:

```sh
HEVY_CLIENT_ID="<client id>"
HEVY_CLIENT_SECRET="<client secret>"
TOKEN_ENCRYPTION_KEY="<development key>"
```

`TOKEN_ENCRYPTION_KEY` encrypts the Hevy tokens in the database, so everyone who uses the `dev` branch needs the same one. Production has its own, created with `openssl rand -base64 32`.

## Training analytics

After connecting to Hevy, open the **Analytics** tab. **Competition** is the
main tab; duels, handicaps and weekly scoring are still in development. The
dashboard reads
up to 12 weeks of workouts directly from Hevy on each visit; it does not persist
the full workouts. Its rolling weeks and calendar use UTC days. Unlike league
scoring, the dashboard counts individual Hevy workouts, not merged sessions.

Volume is recorded external weight multiplied by repetitions in non-warm-up
working sets; sets without positive weight and repetitions are excluded, so it
does not represent bodyweight or total physical load. Estimated 1RM uses the
existing Epley calculation, with repetitions capped at 12. New highs are only
relative to the available 12-week window, not all-time records.

Muscle-group and equipment analysis require Hevy's `read-exercise` permission,
which the current OAuth app does not request. Plan adherence also needs a
training plan; a workout linked to a routine does not prove adherence. The
experimental training-state labels use transparent illustrative thresholds and
are not validated assessments, diagnoses, or exercise recommendations.

## Checks

```sh
npm run lint
npm test
npm run build
```

## Roadmap

See [ROADMAP.md](ROADMAP.md).
