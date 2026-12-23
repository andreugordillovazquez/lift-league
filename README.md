# Lift League

Challenge any friend on Hevy, whatever they lift. Built for Hevy Labs with Next.js and TypeScript, and hosted on Vercel.

## Run locally

You need Node.js 22, the version CI uses, and a recent version of Git, because the repository uses SHA-256.

```sh
git clone https://github.com/andreugordillovazquez/lift-league
cd lift-league
```

```sh
npm install
```

[Connect the database](#connect-the-database), then start the app:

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

## Checks

```sh
npm run lint
npm run build
```

## Roadmap

See [ROADMAP.md](ROADMAP.md).
