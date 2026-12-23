import references from "./strength-references.json";

export type ReferenceCategory = "F" | "M";
export type Muscle = "Chest" | "Legs" | "Back";
export type Level = "Principiante" | "En progreso" | "Intermedio" | "Avanzado" | "Élite";

export type ExerciseObservation = {
  id: string;
  title: string;
  date: string;
  estimatedOneRepMaxKg: number | null;
};

const exercises: Record<string, { key: string; muscle: Muscle }> = {
  "79D0BB3A": { key: "bench", muscle: "Chest" },
  D04AC939: { key: "squat", muscle: "Legs" },
  C6272009: { key: "deadlift", muscle: "Back" },
};

const catalog: Record<string, { count: number; values: number[] }> = references;
const scoreAnchors = [0, 20, 40, 60, 80, 100];

export function scoreExercise(observation: ExerciseObservation, category: ReferenceCategory, bodyweight: number) {
  const exercise = exercises[observation.id];
  if (!exercise) return { status: "no-reference" as const };
  if (!Number.isFinite(bodyweight) || bodyweight < 40 || bodyweight >= 150) {
    return { status: "no-reference" as const };
  }
  const group = catalog[`${category}:${Math.floor(bodyweight / 10) * 10}:${exercise.key}`];
  if (!group) return { status: "no-reference" as const };
  const value = observation.estimatedOneRepMaxKg;
  if (value === null || !Number.isFinite(value) || value <= 0) {
    return { status: "missing-data" as const };
  }

  const anchors = [0, ...group.values];
  let score = 100;
  for (let i = 1; i < anchors.length; i++) {
    if (value <= anchors[i]) {
      score = scoreAnchors[i - 1] +
        ((value - anchors[i - 1]) / (anchors[i] - anchors[i - 1])) *
          (scoreAnchors[i] - scoreAnchors[i - 1]);
      break;
    }
  }
  return { status: "ok" as const, score, level: levelForScore(score), muscle: exercise.muscle, sample: group.count };
}

export function buildLevels(observations: ExerciseObservation[], category: ReferenceCategory, bodyweight: number) {
  const grouped = new Map<string, ExerciseObservation[]>();
  for (const observation of observations.toSorted((a, b) => a.date.localeCompare(b.date))) {
    const list = grouped.get(observation.id) ?? [];
    list.push(observation);
    grouped.set(observation.id, list);
  }
  const entries = [...grouped.values()].map((history) => {
    const latest = history.at(-1)!;
    return {
      id: latest.id,
      title: latest.title,
      latest,
      result: scoreExercise(latest, category, bodyweight),
      history: history.map((point) => ({ ...point, result: scoreExercise(point, category, bodyweight) })),
    };
  });
  const muscles = new Map<Muscle, number[]>();
  for (const entry of entries) {
    if (entry.result.status !== "ok") continue;
    const values = muscles.get(entry.result.muscle) ?? [];
    values.push(entry.result.score);
    muscles.set(entry.result.muscle, values);
  }
  const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  const muscleScores = [...muscles.entries()].map(([name, values]) => ({ name, score: average(values) }));
  const overall = muscleScores.length ? average(muscleScores.map((item) => item.score)) : null;
  return { entries, muscles: muscleScores, overall };
}

export function levelForScore(score: number): Level {
  return score < 20 ? "Principiante" : score < 40 ? "En progreso" :
    score < 60 ? "Intermedio" : score < 80 ? "Avanzado" : "Élite";
}
