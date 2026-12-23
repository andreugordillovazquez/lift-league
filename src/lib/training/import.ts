import { eq } from "drizzle-orm";

import { db } from "@/db";
import { exerciseBests, users, workouts } from "@/db/schema";
import { fetchWorkoutsSince } from "@/lib/hevy/workouts";
import { deriveWorkout } from "./derive";

const HISTORY_MS = 12 * 7 * 24 * 60 * 60 * 1000;
// Until webhooks keep the history up to date, read it again after an hour.
const STALE_AFTER_MS = 60 * 60 * 1000;

/** Replaces the stored history with the last 12 weeks from Hevy. */
export async function importWorkouts(userId: string) {
  const now = Date.now();
  const recent = await fetchWorkoutsSince(userId, now - HISTORY_MS);
  if (!recent) return;

  const derived = recent.map(deriveWorkout);
  await db.transaction(async (tx) => {
    // Two imports at once would insert the same workouts.
    await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .for("update");
    await tx.delete(workouts).where(eq(workouts.userId, userId));

    if (derived.length > 0) {
      await tx
        .insert(workouts)
        .values(derived.map(({ summary }) => ({ ...summary, userId })));
    }
    const bests = derived.flatMap(({ summary, bests }) =>
      bests.map((best) => ({ ...best, workoutId: summary.id })),
    );
    if (bests.length > 0) await tx.insert(exerciseBests).values(bests);

    await tx
      .update(users)
      .set({ importedAt: new Date(now) })
      .where(eq(users.id, userId));
  });
}

export async function importIfStale(userId: string) {
  const [user] = await db
    .select({ importedAt: users.importedAt })
    .from(users)
    .where(eq(users.id, userId));
  const age = Date.now() - (user?.importedAt?.getTime() ?? 0);
  if (age > STALE_AFTER_MS) await importWorkouts(userId);
}
