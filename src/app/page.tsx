import { io } from "next/cache";
import { cookies } from "next/headers";
import { Suspense } from "react";

import {
  formatSet,
  getLatestWorkout,
  type LatestWorkout,
  type Workout,
} from "@/lib/hevy/workouts";
import { getSessionUser, SESSION_COOKIE } from "@/lib/session";
import { getTrainingSummary } from "@/lib/training/summary";
import { importIfStale } from "@/lib/training/import";
import { AppHeader } from "./app-header";
import { LocalDate } from "./local-date";

const ERRORS: Record<string, string> = {
  declined: "You declined the connection, so nothing was shared.",
  expired: "That sign-in expired. Please try again.",
  failed: "We could not connect to Hevy. Please try again.",
};

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="analytics-page min-h-screen flex-1">
      <AppHeader active="competition" />
      <div className="mx-auto max-w-7xl px-5 pb-20 pt-10 sm:px-8">
        <section>
          <p className="analytics-eyebrow">Competition</p>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
            Train together. Compete fairly<span className="text-lime-300">.</span>
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-400">
            Your Hevy history is the starting point for fair matchups. Instant duels,
            handicaps and weekly scoring are in development.
          </p>
        </section>
        <section aria-label="Competition features in development" className="mt-8 grid gap-3 sm:grid-cols-2">
          <article className="analytics-card">
            <p className="analytics-eyebrow">In development</p>
            <h2 className="mt-2 text-lg font-semibold text-white">Instant duels</h2>
            <p className="mt-2 text-sm leading-6 text-slate-400">
              Challenge a friend and compare recent training, with a personal handicap to make it fair.
            </p>
          </article>
          <article className="analytics-card">
            <p className="analytics-eyebrow">Planned scoring</p>
            <h2 className="mt-2 text-lg font-semibold text-white">Up to 100 points per week</h2>
            <p className="mt-2 text-sm leading-6 text-slate-400">
              Consistency: 50 points · Performance: 35 points · Weekly mission: 15 points.
            </p>
          </article>
        </section>
        <section aria-labelledby="scoring-proposal" className="mt-10">
          <div className="mb-5">
            <p className="analytics-eyebrow">Proposal · not active</p>
            <h2 id="scoring-proposal" className="mt-2 text-2xl font-semibold text-white">How performance points could work</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">
              A draft for the 35-point performance component. The thresholds are illustrative and need testing for fairness; no points are calculated yet.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <article className="analytics-card">
              <h3 className="analytics-card-title">1. Find your usual level</h3>
              <p className="mt-3 text-sm leading-6 text-slate-300">
                For each exercise, estimate a one-rep maximum (e1RM) from weight and reps.
                Use the median of your best e1RM per valid session over the previous eight weeks
                as the reference. Require at least three sessions with that exercise.
              </p>
              <p className="mt-3 rounded-lg bg-white/5 p-3 font-mono text-xs leading-6 text-lime-200">
                e1RM = weight × (1 + reps / 30)
              </p>
              <p className="mt-2 text-xs leading-5 text-slate-400">
                For one rep, use the logged weight. As in the current analytics, cap reps at 12
                in this estimate; changes above 12 reps are therefore not reflected.
                A valid session has at least 15 minutes and five working sets; workouts less
                than three hours apart are merged, as in the league rules.
              </p>
            </article>
            <article className="analytics-card">
              <h3 className="analytics-card-title">2. Compare with this week</h3>
              <p className="mt-3 text-sm leading-6 text-slate-300">
                Compare the median of this week&apos;s best e1RM per valid session with the reference.
                Matching it earns 17.5 points; a 10% decrease or increase maps to 0 or 35.
                Values in between are linear and the result is capped at 0–35.
              </p>
              <p className="mt-3 rounded-lg bg-white/5 p-3 font-mono text-xs leading-6 text-lime-200">
                change % = (week / reference − 1) × 100<br />
                exercise points = clamp(17.5 + 1.75 × change %, 0, 35)
              </p>
              <p className="mt-2 text-xs leading-5 text-slate-400">
                Average the comparable exercises, rather than adding points for each one.
              </p>
            </article>
            <article className="analytics-card lg:col-span-2">
              <h3 className="analytics-card-title">Example · reference e1RM: 72 kg</h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                Hypothetical single-session weeks for the same exercise. A fixed increase of 5 kg is not required.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[30rem] text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-slate-400">
                    <tr><th scope="col" className="pb-3 pr-4">Logged set</th><th scope="col" className="pb-3 pr-4">e1RM</th><th scope="col" className="pb-3 pr-4">Change</th><th scope="col" className="pb-3">Exercise points</th></tr>
                  </thead>
                  <tbody className="text-slate-200">
                    <tr className="border-t border-white/10"><td className="py-3 pr-4">60 kg × 6 reps</td><td className="py-3 pr-4">72 kg</td><td className="py-3 pr-4">0%</td><td className="py-3">17.5 / 35</td></tr>
                    <tr className="border-t border-white/10"><td className="py-3 pr-4">62 kg × 6 reps</td><td className="py-3 pr-4">74.4 kg</td><td className="py-3 pr-4">+3.3%</td><td className="py-3">23.3 / 35</td></tr>
                    <tr className="border-t border-white/10"><td className="py-3 pr-4">60 kg × 9 reps</td><td className="py-3 pr-4">78 kg</td><td className="py-3 pr-4">+8.3%</td><td className="py-3">32.1 / 35</td></tr>
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-400">Points use the unrounded percentage; values shown are rounded to one decimal.</p>
            </article>
            <article className="analytics-card lg:col-span-2">
              <h3 className="analytics-card-title">Same exercise · different starting points</h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                Marta and Dani both log barbell bench press. Their references are median e1RMs
                from the previous eight weeks; the equivalent sets shown are illustrative.
                Each example week has one valid session.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[42rem] text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-slate-400">
                    <tr><th scope="col" className="pb-3 pr-4">Player</th><th scope="col" className="pb-3 pr-4">Reference e1RM</th><th scope="col" className="pb-3 pr-4">This week&apos;s set</th><th scope="col" className="pb-3 pr-4">Week e1RM</th><th scope="col" className="pb-3 pr-4">Change</th><th scope="col" className="pb-3">Exercise points</th></tr>
                  </thead>
                  <tbody className="text-slate-200">
                    <tr className="border-t border-white/10"><th scope="row" className="py-3 pr-4 font-medium">Marta</th><td className="py-3 pr-4">24 kg <span className="text-slate-400">(20 kg × 6)</span></td><td className="py-3 pr-4">22 kg × 6</td><td className="py-3 pr-4">26.4 kg</td><td className="py-3 pr-4">+10%</td><td className="py-3">35 / 35</td></tr>
                    <tr className="border-t border-white/10"><th scope="row" className="py-3 pr-4 font-medium">Dani</th><td className="py-3 pr-4">120 kg <span className="text-slate-400">(100 kg × 6)</span></td><td className="py-3 pr-4">105 kg × 6</td><td className="py-3 pr-4">126 kg</td><td className="py-3 pr-4">+5%</td><td className="py-3">26.3 / 35</td></tr>
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-sm leading-6 text-slate-300">
                Marta scores more on this exercise despite lifting less, because her change
                relative to her own reference is larger. This is not a duel result: other
                exercises, consistency, missions and handicap would also matter.
              </p>
              <p className="mt-2 text-xs leading-5 text-slate-400">
                These hypothetical sets illustrate the proposal, not targets or training advice.
              </p>
            </article>
            <article className="analytics-card">
              <h3 className="analytics-card-title">Volume provides context</h3>
              <p className="mt-3 text-sm leading-6 text-slate-300">
                Show recorded external weight × reps across working sets alongside e1RM,
                but do not award extra points simply for adding sets or volume. This keeps
                the score from rewarding more training for its own sake.
              </p>
            </article>
            <article className="analytics-card">
              <h3 className="analytics-card-title">Fairness and missing data</h3>
              <p className="mt-3 text-sm leading-6 text-slate-300">
                Use comparable exercises from an agreed pool, with warm-ups excluded.
                New exercises, bodyweight-only or missing-weight sets need another method:
                mark them unavailable, never as zero. If no exercise is comparable,
                performance and the total score remain unavailable.
              </p>
              <p className="mt-3 text-xs leading-5 text-slate-400">
                An estimate is not a measured maximum or training advice. The exercise-pool
                selection and treatment of unweighted exercises remain open decisions.
              </p>
            </article>
          </div>
        </section>
        <div className="mt-10">
          <Suspense fallback={<p className="text-slate-400">Loading…</p>}>
            <SignInError searchParams={searchParams} />
            <Dashboard />
          </Suspense>
        </div>
      </div>
    </main>
  );
}

async function SignInError({
  searchParams,
}: Pick<PageProps<"/">, "searchParams">) {
  const { error } = await searchParams;
  const message = typeof error === "string" ? ERRORS[error] : undefined;
  return message ? <p role="alert" className="mb-4 text-amber-200">{message}</p> : null;
}

async function Dashboard() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  // Checking expiry needs the current time, so this must run on every request.
  await io();
  const user = await getSessionUser(token);
  if (!user) return <ConnectButton />;

  let latest: LatestWorkout;
  try {
    latest = await getLatestWorkout(user.id);
  } catch (error) {
    console.error("Could not read the latest workout", error);
    return <p role="alert">Hevy is not responding. Please try again later.</p>;
  }

  if (latest.status === "reconnect") {
    return (
      <>
        <p>Your Hevy connection ended. Connect again to continue.</p>
        <ConnectButton />
      </>
    );
  }
  return (
    <section className="flex w-full max-w-md flex-col gap-4">
      <p className="opacity-70">Connected as {user.username}</p>
      {latest.workout ? (
        <WorkoutCard workout={latest.workout} />
      ) : (
        <p>You have no workouts in Hevy yet.</p>
      )}
      <Suspense
        fallback={<p className="text-slate-400">Reading your last 12 weeks…</p>}
      >
        <TrainingHistory userId={user.id} />
      </Suspense>
    </section>
  );
}

async function TrainingHistory({ userId }: { userId: string }) {
  try {
    await importIfStale(userId);
  } catch (error) {
    console.error("Could not import the training history", error);
    return <p role="alert">We could not read your last 12 weeks from Hevy.</p>;
  }

  const { sessions, exercises } = await getTrainingSummary(userId);
  const valid = sessions.filter((session) => session.isValid).length;
  return (
    <section className="analytics-card flex flex-col gap-4">
      <header>
        <p className="text-sm opacity-70">Your last 12 weeks</p>
        <h2 className="text-2xl font-semibold">
          {valid} {valid === 1 ? "session" : "sessions"}
        </h2>
        <p className="text-sm opacity-70">
          {(valid / 12).toFixed(1)} per week
          {valid < sessions.length &&
            ` · ${sessions.length - valid} too short to count`}
        </p>
      </header>
      {exercises.length > 0 && (
        <div>
          <h3 className="font-medium">Your most frequent exercises</h3>
          <ul className="text-sm opacity-70">
            {exercises.map((exercise) => (
              <li key={exercise.id}>
                {exercise.title}: {exercise.workouts}×
                {exercise.estimatedOneRepMaxKg !== null &&
                  `, estimated 1RM ${exercise.estimatedOneRepMaxKg.toFixed(1)} kg`}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function ConnectButton() {
  // A plain link, because this leaves the app and must not be prefetched.
  return (
    <a
      href="/api/auth/hevy"
      className="inline-block rounded-full bg-lime-300 px-6 py-3 font-medium text-slate-950"
    >
      Connect with Hevy
    </a>
  );
}

function WorkoutCard({ workout }: { workout: Workout }) {
  const minutes = Math.round(
    (Date.parse(workout.end_time) - Date.parse(workout.start_time)) / 60_000,
  );
  return (
    <article className="analytics-card flex flex-col gap-4">
      <header>
        <p className="text-sm opacity-70">Your latest workout</p>
        <h2 className="text-2xl font-semibold">{workout.title}</h2>
        <p className="text-sm opacity-70">
          <LocalDate iso={workout.start_time} /> · {minutes} min
        </p>
      </header>
      {workout.exercises.map((exercise) => (
        <div key={exercise.index}>
          <h3 className="font-medium">{exercise.title}</h3>
          <ol className="text-sm opacity-70">
            {exercise.sets.map((set) => (
              <li key={set.index}>
                {formatSet(set)}
                {set.type !== "normal" && ` (${set.type})`}
              </li>
            ))}
          </ol>
        </div>
      ))}
    </article>
  );
}
