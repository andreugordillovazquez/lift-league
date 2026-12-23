import type { Workout, WorkoutSet } from "@/lib/hevy/workouts";

const MINUTE_MS = 60_000;
const MIN_SESSION_MINUTES = 15;
const MIN_SESSION_SETS = 5;
const MERGE_GAP_MS = 3 * 60 * MINUTE_MS;
const MAX_ESTIMATE_REPS = 12;

export type WorkoutSummary = {
  id: string;
  startedAt: Date;
  endedAt: Date;
  workingSets: number;
};

type Measures = {
  estimatedOneRepMaxKg: number | null;
  weightKg: number | null;
  reps: number | null;
  distanceMeters: number | null;
  durationSeconds: number | null;
};

export type ExerciseBest = Measures & {
  exerciseTemplateId: string;
  title: string;
  workingSets: number;
};

/** A set counts if it is not a warm-up and something was logged in it. */
export function isWorkingSet(set: WorkoutSet) {
  return (
    set.type !== "warmup" &&
    Boolean(set.reps || set.distance_meters || set.duration_seconds)
  );
}

/**
 * Epley's formula. It overestimates long sets, so reps above 12 count as 12.
 */
export function estimateOneRepMax(weightKg: number, reps: number) {
  if (reps <= 1) return weightKg;
  return weightKg * (1 + Math.min(reps, MAX_ESTIMATE_REPS) / 30);
}

function measure(set: WorkoutSet): Measures {
  const weight = set.weight_kg;
  const reps = set.reps;
  const validWeight = weight !== null && Number.isFinite(weight) && weight > 0;
  const validReps = reps !== null && Number.isFinite(reps) && reps > 0;
  return {
    estimatedOneRepMaxKg:
      validWeight && validReps
        ? estimateOneRepMax(weight, reps)
        : null,
    // Hevy may send 0 for a measure that was left empty.
    weightKg: set.weight_kg || null,
    reps: set.reps || null,
    distanceMeters: set.distance_meters || null,
    durationSeconds: set.duration_seconds || null,
  };
}

function max(a: number | null, b: number | null) {
  if (a === null) return b;
  return b === null ? a : Math.max(a, b);
}

/** Reduces a Hevy workout to what scoring needs. */
export function deriveWorkout(workout: Workout): {
  summary: WorkoutSummary;
  bests: ExerciseBest[];
} {
  // An exercise can appear more than once in a workout.
  const bests = new Map<string, ExerciseBest>();
  let workingSets = 0;

  for (const exercise of workout.exercises) {
    for (const set of exercise.sets.filter(isWorkingSet)) {
      workingSets++;
      const id = exercise.exercise_template_id;
      const best = bests.get(id);
      const next = measure(set);
      bests.set(id, {
        exerciseTemplateId: id,
        title: exercise.title,
        workingSets: (best?.workingSets ?? 0) + 1,
        estimatedOneRepMaxKg: max(
          best?.estimatedOneRepMaxKg ?? null,
          next.estimatedOneRepMaxKg,
        ),
        weightKg: max(best?.weightKg ?? null, next.weightKg),
        reps: max(best?.reps ?? null, next.reps),
        distanceMeters: max(best?.distanceMeters ?? null, next.distanceMeters),
        durationSeconds: max(
          best?.durationSeconds ?? null,
          next.durationSeconds,
        ),
      });
    }
  }

  return {
    summary: {
      id: workout.id,
      startedAt: new Date(workout.start_time),
      endedAt: new Date(workout.end_time),
      workingSets,
    },
    bests: [...bests.values()],
  };
}

export type Session = {
  workoutIds: string[];
  startedAt: Date;
  endedAt: Date;
  /** Time spent in workouts, without the gaps between merged ones. */
  minutes: number;
  workingSets: number;
  isValid: boolean;
};

/**
 * Turns workouts into sessions. Workouts less than 3 hours apart are one
 * session, so splitting a workout does not earn more points.
 */
export function toSessions(workouts: WorkoutSummary[]): Session[] {
  const sessions: Session[] = [];

  for (const workout of workouts.toSorted(
    (a, b) => a.startedAt.getTime() - b.startedAt.getTime(),
  )) {
    const minutes = Math.max(
      0,
      (workout.endedAt.getTime() - workout.startedAt.getTime()) / MINUTE_MS,
    );
    const last = sessions.at(-1);
    if (
      last &&
      workout.startedAt.getTime() - last.endedAt.getTime() < MERGE_GAP_MS
    ) {
      last.workoutIds.push(workout.id);
      last.endedAt = new Date(
        Math.max(last.endedAt.getTime(), workout.endedAt.getTime()),
      );
      last.minutes += minutes;
      last.workingSets += workout.workingSets;
    } else {
      sessions.push({
        workoutIds: [workout.id],
        startedAt: workout.startedAt,
        endedAt: workout.endedAt,
        minutes,
        workingSets: workout.workingSets,
        isValid: false,
      });
    }
  }

  return sessions.map((session) => ({
    ...session,
    isValid:
      session.minutes >= MIN_SESSION_MINUTES &&
      session.workingSets >= MIN_SESSION_SETS,
  }));
}
