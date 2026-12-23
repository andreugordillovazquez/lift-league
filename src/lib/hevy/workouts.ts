import { deleteTokens, getAccessToken } from "./tokens";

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
  start_time: string;
  end_time: string;
  exercises: { index: number; title: string; sets: WorkoutSet[] }[];
};

export type LatestWorkout =
  | { status: "ok"; workout: Workout | null }
  | { status: "reconnect" };

/** Reads the user's most recent workout from Hevy, without storing it. */
export async function getLatestWorkout(userId: string): Promise<LatestWorkout> {
  const accessToken = await getAccessToken(userId);
  if (!accessToken) return { status: "reconnect" };

  // Hevy does not document the order, so pick the newest of the first page.
  const response = await fetch(`${API_URL}/v1/workouts?page=1&pageSize=10`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 401) {
    // The user disconnected the app from their Hevy settings.
    await deleteTokens(userId);
    return { status: "reconnect" };
  }
  // Treat a page that does not exist as an account without workouts.
  if (response.status === 404) return { status: "ok", workout: null };
  if (!response.ok) {
    throw new Error(`Hevy's workouts endpoint answered ${response.status}`);
  }

  const { workouts } = (await response.json()) as { workouts: Workout[] };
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
