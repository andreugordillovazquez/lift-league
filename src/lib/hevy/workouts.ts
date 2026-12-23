import { forgetConnection, getAccessToken } from "./tokens";

const API_URL = "https://api.hevyapp.com";

export type WorkoutSet = {
  index: number;
  type: string;
  weight_kg: number | null;
  reps: number | null;
  distance_meters: number | null;
  duration_seconds: number | null;
};

export type Workout = {
  id: string;
  title: string;
  routine_id?: string | null;
  start_time: string;
  end_time: string;
  exercises: {
    index: number;
    title: string;
    exercise_template_id: string;
    sets: WorkoutSet[];
  }[];
};

export type LatestWorkout =
  | { status: "ok"; workout: Workout | null }
  | { status: "reconnect" };

/**
 * Reads one page of 10 workouts, or returns null if the user has to connect
 * again. Pages after the last one are empty.
 */
export async function fetchWorkouts(
  userId: string,
  page: number,
): Promise<Workout[] | null> {
  const accessToken = await getAccessToken(userId);
  if (!accessToken) return null;

  const response = await fetch(
    `${API_URL}/v1/workouts?page=${page}&pageSize=10`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (response.status === 401) {
    // The user disconnected the app from their Hevy settings.
    await forgetConnection(userId);
    return null;
  }
  if (response.status === 404) return [];
  if (!response.ok) {
    throw new Error(`Hevy's workouts endpoint answered ${response.status}`);
  }
  return ((await response.json()) as { workouts: Workout[] }).workouts;
}

/** Reads recent workouts, deduplicating entries that move between pages. */
export async function fetchWorkoutsSince(userId: string, since: number) {
  const found = new Map<string, Workout>();
  for (let page = 1; ; page++) {
    const workouts = await fetchWorkouts(userId, page);
    if (!workouts) return null;

    const recent = workouts.filter((workout) => {
      const start = Date.parse(workout.start_time);
      if (!Number.isFinite(start)) throw new Error("Hevy returned a workout with an invalid start time");
      return start >= since;
    });
    for (const workout of recent) found.set(workout.id, workout);
    if (recent.length === 0) return [...found.values()];
  }
}

/** Reads the user's most recent workout from Hevy, without storing it. */
export async function getLatestWorkout(userId: string): Promise<LatestWorkout> {
  const workouts = await fetchWorkouts(userId, 1);
  if (!workouts) return { status: "reconnect" };

  // Hevy does not document the order, so pick the newest of the first page.
  const [latest = null] = workouts.toSorted(
    (a, b) => Date.parse(b.start_time) - Date.parse(a.start_time),
  );
  return { status: "ok", workout: latest };
}

export function formatSet(set: WorkoutSet) {
  const parts: string[] = [];
  if (set.weight_kg !== null) parts.push(`${Number(set.weight_kg.toFixed(2))} kg`);
  if (set.reps !== null) parts.push(`${set.reps} reps`);
  if (set.distance_meters !== null) parts.push(`${set.distance_meters} m`);
  if (set.duration_seconds !== null) {
    const seconds = String(set.duration_seconds % 60).padStart(2, "0");
    parts.push(`${Math.floor(set.duration_seconds / 60)}:${seconds} min`);
  }
  return parts.join(" × ") || "—";
}
