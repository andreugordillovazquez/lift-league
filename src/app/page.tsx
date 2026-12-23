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
import { LocalDate } from "./local-date";

const ERRORS: Record<string, string> = {
  declined: "You declined the connection, so nothing was shared.",
  expired: "That sign-in expired. Please try again.",
  failed: "We could not connect to Hevy. Please try again.",
};

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 p-8">
      <header className="flex flex-col gap-2 text-center">
        <h1 className="text-4xl font-semibold tracking-tight">Lift League</h1>
        <p className="text-lg opacity-70">A lift league for Hevy.</p>
      </header>
      <Suspense fallback={<p className="opacity-70">Loading…</p>}>
        <SignInError searchParams={searchParams} />
        <Dashboard />
      </Suspense>
    </main>
  );
}

async function SignInError({
  searchParams,
}: Pick<PageProps<"/">, "searchParams">) {
  const { error } = await searchParams;
  const message = typeof error === "string" ? ERRORS[error] : undefined;
  return message ? <p role="alert">{message}</p> : null;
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
        fallback={<p className="opacity-70">Reading your last 12 weeks…</p>}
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
    <section className="flex flex-col gap-4 rounded-2xl border border-foreground/15 p-6">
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
      className="rounded-full bg-foreground px-6 py-3 font-medium text-background"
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
    <article className="flex flex-col gap-4 rounded-2xl border border-foreground/15 p-6">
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
