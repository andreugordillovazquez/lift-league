# Roadmap

The steps from an empty repository to the version submitted to Hevy Labs.

Each step ends with a check that must pass before the next one starts. Dates are Barcelona time.

## Key dates

| Date | What happens |
| --- | --- |
| 23 Dec 2026 | An image of ours appears on a real Hevy workout through the API |
| 3 Jan 2027 | A stranger finishes a duel without help, and we request Hevy's review |
| 4–10 Jan 2027 | First real league round with people we know |
| 14 Jan 2027 | We submit, leaving a margin before the deadline |
| 17 Jan 2027, 08:59 | Official submission deadline |
| 20 Jan 2027 | Connected accounts are counted and winners are announced |

## Step 0: Foundations

- [x] Scaffold the Next.js app with a health check
- [ ] Deploy to Vercel and confirm the health check responds on the live URL
- [x] Connect the app to Postgres with Drizzle, with the health check testing the connection
- [x] Create the Neon Postgres project in Frankfurt
- [ ] Set up environment variables for local development and Vercel
- [ ] Join the Hevy Labs Discord and send the open questions to Hevy

**Done when:** the live URL serves the app and can read from the database.

## Step 1: Prove the Hevy integration (by 23 Dec)

- [ ] Create the Hevy developer app with the `modify-workout` scope
- [ ] Sign in with Hevy through OAuth and store the user
- [ ] Store tokens encrypted and refresh them under a database lock, because each refresh token works once
- [ ] Read one page of workouts for the signed-in user
- [ ] Upload an image to a real workout with `POST /v1/workouts/{id}/images`

**Done when:** the image is visible on the workout inside the Hevy app.

**If it fails:** the product moves to manual sharing and we request the read-only scope instead.

## Step 2: Import and scoring engine

- [ ] Import the last 12 weeks of workouts on connect
- [ ] Store derived results and per-exercise bests only, never full workouts
- [ ] Decide which sessions are valid: at least 15 minutes and 5 working sets, with sessions under 3 hours apart merged
- [ ] Build the scoring engine as pure code with no network or database access
- [ ] Score consistency (50 points), performance (35 points), and mission (15 points)
- [ ] Calculate the handicap from the last 8 weeks
- [ ] Cover the edge cases: new users, new exercises, bodyweight, cardio, and high-rep sets
- [ ] Add tests and a fairness simulation that runs on every change

**Done when:** a real account with 12 weeks of history gets a handicap in under 30 seconds.

## Step 3: Instant duel (by 3 Jan)

- [ ] Challenge link that shows the duel before asking for anything
- [ ] Pre-connect screen that explains what we read, what the rival sees, and what they never see
- [ ] Handicap reveal with a one-sentence explanation
- [ ] Duel replayed over the last 4 weeks, week by week, with a final score
- [ ] Ghost opponent, so someone with no friends connected still gets a full result
- [ ] Score breakdown that shows where every point comes from
- [ ] Share card at 800 × 800 with a short challenge code
- [ ] One-tap sharing, and publishing to Hevy only with permission and at most once a week
- [ ] Privacy settings and disconnect, which deletes tokens and derived data
- [ ] Privacy policy

**Done when:** a stranger connects and finishes a duel without help.

**Then:** request Hevy's review, without waiting for the league.

## Step 4: Live league (4–10 Jan)

- [ ] Receive the `workout.created` webhook, verify the signature, and reply within 5 seconds
- [ ] Ignore duplicate deliveries
- [ ] Score the workout and update the scoreboard
- [ ] Daily catch-up from `/v1/workouts/events` for missed webhooks, edits, and deletions
- [ ] Rematch: a one-week live duel
- [ ] League of 4: three rounds and a final, with standings and fixtures
- [ ] Weekly close on Monday at 12:00 after checking edits and deletions
- [ ] Deload week and joker, with one tap and no reason shown to rivals
- [ ] Play the first real round and recalibrate the scoring with its data

**Done when:** a real workout changes the scoreboard in under a minute.

## Step 5: Finish and submit (by 14 Jan)

- [ ] Co-operative challenge with an animated object, if time allows
- [ ] Personalised missions, if time allows
- [ ] Error monitoring and an alert when the webhook stops responding
- [ ] Keep at least 4 of the 10 account slots free for judges if approval has not arrived
- [ ] Three screenshots and testing instructions
- [ ] Submit the live link and the repository

**Done when:** the submission is in. After that we only fix bugs.

## After submitting

- [ ] Open to everyone the day approval arrives: r/Hevy, Discord, and our contacts
- [ ] Short vertical video for the launch

## Decisions made

- **Hosting:** Vercel, not a VPS.
- **Database:** Neon Postgres in the EU, with Drizzle.

## Open decisions

- **Name:** Lift League or Evens.
- **Background work on Vercel:** how the webhook hands work off without a long-running worker.
- **Live scoreboard:** polling or streaming.
- **Who does what:** the split between the two developers.

## Out of scope for this version

Long leagues with semi-finals, season history, notifications, disputes, AI commentary, and a native app.
