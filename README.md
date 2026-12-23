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

### Strength levels

The strength panel calculates an estimated 1RM for each non-warm-up set with
positive weight and reps, using Epley's formula (one rep uses the recorded
weight; higher repetitions are capped at 12). It takes the highest estimate
per exercise per workout. Only Hevy's barbell bench press, squat and deadlift
templates have references; custom, bodyweight and other exercises are shown as
without reference. Missing weights or reps cannot produce a level. The latest
observation determines the current level even if it is incomplete.

The reference is the public-domain [OpenPowerlifting IPF dataset](https://openpowerlifting.gitlab.io/opl-csv/),
revision `ff7206c54dcb587b2a76465b3932df9735926a95`, published December 2026.
It contains competition results, **not population standards**: participants
are competitive lifters and competition rules, equipment, technique and
maximal attempts differ from gym estimates. For each lift, the app uses raw
results dated 2015-01-01 through 2026-12-18, ages 18–39, and separately
groups the dataset's F/M competition categories and 10 kg bodyweight bands
from 40 to under 150 kg. Each group needs at least 100 distinct recorded
names. The maximum result per name in each group is used; identical names may
merge athletes, while name variations and changes of weight band may duplicate
them. No additional doping filter is applied.

The 10th, 30th, 60th, 90th and 99th percentiles map to scores 20, 40, 60, 80
and 100. Scores between these anchors are linearly interpolated; the app adds
0 kg = 0 points and caps scores at 100. The app-defined levels are Principiante
(below 20), En progreso (20–under 40), Intermedio (40–under 60), Avanzado
(60–under 80) and Élite (80 or more). Élite means at least the 90th percentile
of this specific competitive sample, not a universal or official standard.
Small or unavailable groups have no reference.

Bench, squat and deadlift are assigned to chest, legs and back respectively
for this limited summary; each is a multi-muscle exercise, not a complete
measure of that group. The latest available exercise scores are averaged
within a group and the available group means are weighted equally overall;
missing groups are excluded, so the overall score may represent only one
group and is not a full-body assessment. The chart compares the same exercise
against the same reference on a fixed 0–100 scale, with a data table and gaps
for missing measurements. It uses the current entered bodyweight for all
dates, not historical bodyweight, and only the latest 12 weeks are available.

Choosing a competition category, entering current bodyweight and confirming
the age range are optional. These inputs remain in browser memory and are
neither saved nor sent to the server. The page computes and sends only
per-exercise derived observations to the browser, never full workouts; the
existing import stores derived summaries and bests, not full workouts.

To reproduce the checked-in aggregate catalog, download the `openipf` CSV from
the [bulk download page](https://openpowerlifting.gitlab.io/opl-csv/bulk-csv.html)
at the revision above, then run:

```sh
node scripts/derive-strength-references.mjs path/to/openipf.csv path/to/new-references.json
```

The generator refuses to overwrite an existing output. Newer dataset revisions
may produce different results; the generated catalog contains only aggregate
counts and percentiles, not names or individual records.

## Checks

```sh
npm run lint
npm test
npm run build
```

## Roadmap

See [ROADMAP.md](ROADMAP.md).
