import { expect, test } from "vitest";

import type { Workout, WorkoutSet } from "@/lib/hevy/workouts";
import { analyticsWindowStart, buildAnalytics, classifyTraining, DAY_MS } from "./analytics";

const now = new Date("2026-12-23T12:00:00Z");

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

function workout(daysAgo: number, sets: WorkoutSet[], id = String(daysAgo)): Workout {
  const start = now.getTime() - daysAgo * DAY_MS;
  return {
    id,
    title: "Training",
    routine_id: null,
    start_time: new Date(start).toISOString(),
    end_time: new Date(start + 60 * 60 * 1000).toISOString(),
    exercises: [{ index: 0, title: "Squat", exercise_template_id: "squat", sets }],
  };
}

test("compares the two four-week periods and excludes warmups and unmeasured load", () => {
  const result = buildAnalytics([
    workout(1, [
      set({ weight_kg: 100, reps: 5 }),
      set({ type: "warmup", weight_kg: 100, reps: 10 }),
      set({ reps: 10 }),
    ]),
    workout(29, [set({ weight_kg: 50, reps: 5 })]),
    workout(85, [set({ weight_kg: 1000, reps: 10 })]),
  ], now);

  expect(result.currentWorkouts).toBe(1);
  expect(result.currentSets).toBe(2);
  expect(result.measuredSets).toBe(1);
  expect(result.currentVolume).toBe(500);
  expect(result.volumeChange).toBe(100);
  expect(result.currentMinutes).toBe(60);
  expect(result.daysSinceLast).toBe(1);
  expect(result.workoutCount).toBe(2);
});

test("keeps the weight and repetitions from the same best set", () => {
  const result = buildAnalytics([
    workout(1, [
      set({ weight_kg: 100, reps: 1 }),
      set({ weight_kg: 80, reps: 10 }),
    ]),
  ], now);
  expect(result.exercises[0].points[0].bestSet).toEqual({ weight: 80, reps: 10 });
  expect(result.exercises[0].points[0].volume).toBe(900);
});

test("counts repeated exercises once per workout and only counts in-window improvements", () => {
  const first = workout(40, [set({ weight_kg: 80, reps: 5 })]);
  first.exercises.push({
    index: 1,
    title: "Squat",
    exercise_template_id: "squat",
    sets: [set({ weight_kg: 90, reps: 5 })],
  });
  const result = buildAnalytics([
    first,
    workout(10, [set({ weight_kg: 100, reps: 5 })]),
  ], now);
  expect(result.exercises[0].workouts).toBe(2);
  expect(result.exercises[0].points[0].volume).toBe(850);
  expect(result.records).toEqual([{ month: "2026-12", count: 1 }]);
  expect(result.strengthChanges[0].percent).toBeCloseTo(100 / 90 * 100 - 100);
});

test("does not turn absent history or missing routine metadata into zero-valued claims", () => {
  const entry = workout(0, [set({ reps: 8 })]);
  delete entry.routine_id;
  const result = buildAnalytics([entry], now);
  expect(result.volumeChange).toBeNull();
  expect(result.routinePercent).toBeNull();
  expect(result.monotony).toBeNull();
  expect(result.strain).toBeNull();
  expect(result.exercises[0].points[0].estimatedOneRepMax).toBeNull();
  expect(buildAnalytics([], now).daysSinceLast).toBeNull();
});

test("calculates monotony and strain from seven daily loads including rest days", () => {
  const result = buildAnalytics([
    workout(0, [set({ weight_kg: 10, reps: 10 })]),
  ], now);
  expect(result.monotony).toBeCloseTo(1 / Math.sqrt(6));
  expect(result.strain).toBeCloseTo(100 / Math.sqrt(6));
  expect(analyticsWindowStart(now)).toBe(Date.parse("2026-10-01T00:00:00Z"));
});

test("rejects malformed workout times rather than reporting a zero duration", () => {
  const invalid = workout(1, []);
  invalid.end_time = "invalid";
  expect(() => buildAnalytics([invalid], now)).toThrow("invalid end time");
  invalid.end_time = new Date(Date.parse(invalid.start_time) - 1).toISOString();
  expect(() => buildAnalytics([invalid], now)).toThrow("invalid end time");
});

test("classifies only when both periods have comparable data", () => {
  const input = {
    volumeChange: 35,
    strengthChanges: [-6],
    currentWorkouts: 4,
    previousWorkouts: 4,
    weeklyWorkouts: [1, 1, 1, 1, 1, 1, 1, 1],
  };
  expect(classifyTraining(input).label).toBe("Overreaching candidate");
  expect(classifyTraining({ ...input, strengthChanges: [] }).label).toBe("Not enough data");
  expect(classifyTraining({ ...input, volumeChange: 8, strengthChanges: [7] }).label).toBe("Improving");
  expect(classifyTraining({ ...input, volumeChange: -30, currentWorkouts: 3 }).label).toBe("Possible detraining");
  expect(classifyTraining({ ...input, volumeChange: 0, strengthChanges: [0] }).label).toBe("Maintaining");
  expect(classifyTraining({ ...input, volumeChange: 0, strengthChanges: [0], weeklyWorkouts: [4, 0, 0, 0, 4, 0, 0, 0] }).label).toBe("Inconsistent");
});
