import { expect, test } from "vitest";

import { buildLevels, levelForScore, scoreExercise, type ExerciseObservation } from "./levels";
import references from "./strength-references.json";

const bench = "79D0BB3A";
const squat = "D04AC939";
const deadlift = "C6272009";
const observation = (id: string, value: number | null, date = "2026-12-01T10:00:00.000Z"): ExerciseObservation => ({
  id, title: id, date, estimatedOneRepMaxKg: value,
});

test("reference groups contain enough competitors and increasing anchors", () => {
  for (const group of Object.values(references)) {
    expect(group.count).toBeGreaterThanOrEqual(100);
    expect(group.values).toHaveLength(5);
    expect(group.values[0]).toBeGreaterThan(0);
    for (let i = 1; i < group.values.length; i++) {
      expect(group.values[i]).toBeGreaterThan(group.values[i - 1]);
    }
  }
});

test("interpolates reference percentiles, including extremes", () => {
  const values = references["F:60:bench"].values;
  for (const [index, value] of values.entries()) {
    expect(scoreExercise(observation(bench, value), "F", 65)).toMatchObject({
      status: "ok", score: (index + 1) * 20,
    });
  }
  expect(scoreExercise(observation(bench, values[0] / 2), "F", 60)).toMatchObject({ score: 10 });
  expect(scoreExercise(observation(bench, values[4] * 2), "F", 69.99)).toMatchObject({ score: 100 });
});

test("uses exercise, category and bodyweight band rather than a generic scale", () => {
  const value = references["F:60:bench"].values[2];
  const results = [
    scoreExercise(observation(bench, value), "F", 65),
    scoreExercise(observation(squat, value), "F", 65),
    scoreExercise(observation(bench, value), "M", 65),
    scoreExercise(observation(bench, value), "F", 75),
  ];
  expect(results.every((result) => result.status === "ok")).toBe(true);
  const scores = results.map((result) => result.status === "ok" ? result.score : null);
  expect(scores[0]).not.toBe(scores[1]);
  expect(scores[0]).not.toBe(scores[2]);
  expect(scores[0]).not.toBe(scores[3]);
});

test("does not invent references or score invalid measurements", () => {
  expect(scoreExercise(observation("custom", 100), "F", 65).status).toBe("no-reference");
  for (const weight of [39.9, 150, NaN]) {
    expect(scoreExercise(observation(bench, 100), "F", weight).status).toBe("no-reference");
  }
  for (const value of [null, 0, -1, Infinity, NaN]) {
    expect(scoreExercise(observation(bench, value), "F", 65).status).toBe("missing-data");
  }
});

test("uses app-defined level boundaries", () => {
  expect([0, 20, 40, 60, 80].map(levelForScore)).toEqual([
    "Principiante", "En progreso", "Intermedio", "Avanzado", "Élite",
  ]);
});

test("aggregates latest exercise scores by muscle and keeps histories chronological", () => {
  const observations = [
    observation(bench, references["F:60:bench"].values[2], "2026-12-08T10:00:00.000Z"),
    observation(squat, references["F:60:squat"].values[0]),
    observation(deadlift, references["F:60:deadlift"].values[1]),
    observation(bench, references["F:60:bench"].values[0]),
    observation("custom", 500),
  ];
  const result = buildLevels(observations, "F", 65);
  expect(result.muscles).toHaveLength(3);
  expect(result.overall).toBeCloseTo((60 + 20 + 40) / 3);
  const history = result.entries.find((entry) => entry.id === bench)!.history;
  expect(history.map((point) => point.date)).toEqual([
    "2026-12-01T10:00:00.000Z", "2026-12-08T10:00:00.000Z",
  ]);
  expect(history.map((point) => point.result.status === "ok" && point.result.score)).toEqual([20, 60]);
});

test("does not substitute an older valid value for an incomplete latest session", () => {
  const result = buildLevels([observation(bench, 100), observation(bench, null, "2026-12-08T10:00:00.000Z")], "F", 65);
  expect(result.entries[0].result.status).toBe("missing-data");
  expect(result.overall).toBeNull();
});
