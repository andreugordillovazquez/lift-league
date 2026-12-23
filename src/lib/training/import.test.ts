import { eq } from "drizzle-orm";
import { beforeEach, expect, test, vi } from "vitest";

import { db } from "@/db";
import { exerciseBests, hevyTokens, users, workouts } from "@/db/schema";
import { saveConnection } from "@/lib/hevy/tokens";
import { importIfStale, importWorkouts } from "./import";
import { getTrainingSummary } from "./summary";

vi.mock("@/db");

const DAY = 24 * 60 * 60 * 1000;

function hevyWorkout(id: string, daysAgo: number, weight = 100) {
  const start = Date.now() - daysAgo * DAY;
  return {
    id,
    title: "A private title",
    description: "Private notes",
    start_time: new Date(start).toISOString(),
    end_time: new Date(start + 60 * 60 * 1000).toISOString(),
    exercises: [
      {
        index: 0,
        title: "Squat",
        exercise_template_id: "squat",
        sets: Array.from({ length: 5 }, (_, index) => ({
          index,
          type: "normal",
          weight_kg: weight,
          reps: 1,
          distance_meters: null,
          duration_seconds: null,
        })),
      },
    ],
  };
}

function stubPages(...pages: ReturnType<typeof hevyWorkout>[][]) {
  const fetch = vi.fn<typeof globalThis.fetch>(async (input) => {
    const page = Number(new URL(String(input)).searchParams.get("page"));
    return pages[page - 1]
      ? Response.json({ workouts: pages[page - 1] })
      : new Response(null, { status: 404 });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

function connect(id: string) {
  return saveConnection(
    { id, username: id },
    {
      accessToken: "access",
      refreshToken: "refresh",
      expiresAt: new Date(Date.now() + DAY),
    },
  );
}

beforeEach(async () => {
  await db.delete(users);
  await connect("jane");
});

test("imports 12 weeks and stops at older pages", async () => {
  const fetch = stubPages(
    [hevyWorkout("a", 1), hevyWorkout("b", 40)],
    [hevyWorkout("c", 83), hevyWorkout("too-old", 85)],
    [hevyWorkout("older", 90)],
    [hevyWorkout("oldest", 100)],
  );
  await importWorkouts("jane");
  const rows = await db.select().from(workouts);
  expect(rows.map((row) => row.id).sort()).toEqual(["a", "b", "c"]);
  expect(fetch).toHaveBeenCalledTimes(3);
});

test("does not store titles or notes", async () => {
  stubPages([hevyWorkout("a", 1)]);
  await importWorkouts("jane");
  const stored = [
    await db.select().from(workouts),
    await db.select().from(exerciseBests),
  ];
  expect(JSON.stringify(stored)).not.toMatch(/private/i);
});

test("picks up edits and deletions, and leaves other users alone", async () => {
  await connect("john");
  stubPages([hevyWorkout("john-1", 1)]);
  await importWorkouts("john");
  stubPages([hevyWorkout("a", 1), hevyWorkout("b", 2)]);
  await importWorkouts("jane");
  stubPages([hevyWorkout("a", 1, 120)]);
  await importWorkouts("jane");

  const { sessions, exercises } = await getTrainingSummary("jane");
  expect(sessions.map((s) => s.workoutIds)).toEqual([["a"]]);
  expect(exercises).toEqual([
    { id: "squat", title: "Squat", workouts: 1, estimatedOneRepMaxKg: 120 },
  ]);
  expect((await getTrainingSummary("john")).sessions).toHaveLength(1);
});

test("survives the same workout on two pages and two imports at once", async () => {
  stubPages([hevyWorkout("a", 1)], [hevyWorkout("a", 1)]);
  await Promise.all([importWorkouts("jane"), importWorkouts("jane")]);
  expect(await db.select().from(workouts)).toHaveLength(1);
});

test("imports again only after an hour", async () => {
  const fetch = stubPages();
  await importIfStale("jane");
  await importIfStale("jane");
  expect(fetch).toHaveBeenCalledTimes(1);

  await db
    .update(users)
    .set({ importedAt: new Date(Date.now() - 61 * 60 * 1000) });
  await importIfStale("jane");
  expect(fetch).toHaveBeenCalledTimes(2);
});

test("keeps the stored history when Hevy fails halfway", async () => {
  stubPages([hevyWorkout("a", 1)]);
  await importWorkouts("jane");
  let calls = 0;
  vi.stubGlobal("fetch", async () =>
    ++calls === 1
      ? Response.json({ workouts: [hevyWorkout("b", 1)] })
      : new Response(null, { status: 429 }),
  );
  await expect(importWorkouts("jane")).rejects.toThrow("429");
  expect((await db.select().from(workouts)).map((w) => w.id)).toEqual(["a"]);
});

test("keeps the stored history when Hevy returns an invalid workout date", async () => {
  stubPages([hevyWorkout("a", 1)]);
  await importWorkouts("jane");
  const invalid = hevyWorkout("bad", 1);
  invalid.start_time = "invalid";
  stubPages([invalid]);
  await expect(importWorkouts("jane")).rejects.toThrow("invalid start time");
  expect((await db.select().from(workouts)).map((w) => w.id)).toEqual(["a"]);
});

test("deletes the history when the user disconnects in Hevy", async () => {
  stubPages([hevyWorkout("a", 1)]);
  await importWorkouts("jane");
  vi.stubGlobal("fetch", async () => new Response(null, { status: 401 }));
  await importWorkouts("jane");

  expect(await db.select().from(hevyTokens)).toHaveLength(0);
  expect(await db.select().from(workouts)).toHaveLength(0);
  expect(await db.select().from(exerciseBests)).toHaveLength(0);
  const [user] = await db.select().from(users).where(eq(users.id, "jane"));
  expect(user.importedAt).toBeNull();
});
