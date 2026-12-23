import { expect, test } from "vitest";

import type { Workout, WorkoutSet } from "@/lib/hevy/workouts";
import { deriveWorkout, estimateOneRepMax, toSessions } from "./derive";

function set(values: Partial<WorkoutSet>): WorkoutSet {
  return {
    index: 0,
    type: "normal",
    weight_kg: null,
    reps: null,
    distance_meters: null,
    duration_seconds: null,
    ...values,
  };
}

function workout(...exercises: [id: string, sets: WorkoutSet[]][]): Workout {
  return {
    id: "w1",
    title: "Workout",
    start_time: "2026-12-01T10:00:00+01:00",
    end_time: "2026-12-01T11:00:00+01:00",
    exercises: exercises.map(([id, sets], index) => ({
      index,
      title: id,
      exercise_template_id: id,
      sets,
    })),
  };
}

test("estimates the one-rep max and limits long sets", () => {
  expect(estimateOneRepMax(100, 1)).toBe(100);
  expect(estimateOneRepMax(100, 6)).toBeCloseTo(120);
  expect(estimateOneRepMax(100, 30)).toBe(estimateOneRepMax(100, 12));
});

test("keeps the best of each measure and ignores warm-ups", () => {
  const { summary, bests } = deriveWorkout(
    workout([
      "bench",
      [
        set({ type: "warmup", weight_kg: 200, reps: 20 }),
        set({ weight_kg: 100, reps: 1 }),
        set({ type: "dropset", weight_kg: 90, reps: 6 }),
      ],
    ]),
  );
  expect(summary.workingSets).toBe(2);
  expect(summary.startedAt.toISOString()).toBe("2026-12-01T09:00:00.000Z");
  expect(bests).toEqual([
    {
      exerciseTemplateId: "bench",
      title: "bench",
      workingSets: 2,
      estimatedOneRepMaxKg: 108,
      weightKg: 100,
      reps: 6,
      distanceMeters: null,
      durationSeconds: null,
    },
  ]);
});

test("handles bodyweight, cardio, empty sets and repeated exercises", () => {
  const { summary, bests } = deriveWorkout(
    workout(
      ["pull-up", [set({ weight_kg: 0, reps: 8 })]],
      ["run", [set({ distance_meters: 5000, duration_seconds: 1500 })]],
      ["pull-up", [set({ reps: 10 }), set({})]],
      ["skipped", [set({ weight_kg: 50 })]],
    ),
  );
  expect(summary.workingSets).toBe(3);
  expect(bests).toHaveLength(2);
  expect(bests[0]).toMatchObject({
    workingSets: 2,
    reps: 10,
    weightKg: null,
    estimatedOneRepMaxKg: null,
  });
  expect(bests[1]).toMatchObject({
    distanceMeters: 5000,
    durationSeconds: 1500,
  });
});

test("does not estimate strength from invalid weight or repetitions", () => {
  const { bests } = deriveWorkout(workout(["bench", [
    set({ weight_kg: 100, reps: -1 }),
    set({ weight_kg: -50, reps: 5 }),
    set({ weight_kg: Infinity, reps: 5 }),
  ]]));
  expect(bests[0].estimatedOneRepMaxKg).toBeNull();
});

function summary(id: string, start: string, end: string, workingSets: number) {
  return {
    id,
    startedAt: new Date(`2026-12-01T${start}Z`),
    endedAt: new Date(`2026-12-01T${end}Z`),
    workingSets,
  };
}

test.each([
  ["15 minutes and 5 sets", "10:15", 5, true],
  ["14 minutes", "10:14", 5, false],
  ["4 sets", "11:00", 4, false],
  ["an end before its start", "09:00", 10, false],
])("checks a session with %s", (_, end, sets, isValid) => {
  expect(toSessions([summary("a", "10:00", end, sets)])[0].isValid).toBe(
    isValid,
  );
});

test("merges workouts less than 3 hours apart, in any order", () => {
  const sessions = toSessions([
    summary("c", "14:20", "15:20", 10),
    summary("b", "11:09", "11:20", 3),
    summary("a", "10:00", "10:10", 3),
  ]);
  expect(sessions).toHaveLength(2);
  // The hour between them does not count as training time.
  expect(sessions[0]).toMatchObject({
    workoutIds: ["a", "b"],
    minutes: 21,
    workingSets: 6,
    isValid: true,
  });
  // Exactly 3 hours apart is a new session.
  expect(sessions[1].workoutIds).toEqual(["c"]);
});
