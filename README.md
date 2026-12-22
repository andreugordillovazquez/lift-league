# Lift League

Challenge any friend on Hevy, whatever they lift. Built for Hevy Labs with Next.js and TypeScript, and hosted on Vercel.

## Run locally

```sh
npm install
npm run dev
```

Open http://localhost:3000. The health check is at `/api/health`.

The app needs a `DATABASE_URL` in `.env.local` pointing at the Neon Postgres database.

## Checks

```sh
npm run lint
npm run build
```

## Roadmap

See [ROADMAP.md](ROADMAP.md).
