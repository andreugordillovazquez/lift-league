import { count, desc, eq, max } from "drizzle-orm";

import { db } from "@/db";
import { exerciseBests, workouts } from "@/db/schema";
import { toSessions } from "./derive";

/** The user's stored sessions and their five most frequent exercises. */
export async function getTrainingSummary(userId: string) {
  const [rows, exercises] = await Promise.all([
    db.select().from(workouts).where(eq(workouts.userId, userId)),
    db
      .select({
        id: exerciseBests.exerciseTemplateId,
        title: max(exerciseBests.title),
        workouts: count(),
        estimatedOneRepMaxKg: max(exerciseBests.estimatedOneRepMaxKg),
      })
      .from(exerciseBests)
      .innerJoin(workouts, eq(workouts.id, exerciseBests.workoutId))
      .where(eq(workouts.userId, userId))
      .groupBy(exerciseBests.exerciseTemplateId)
      .orderBy(desc(count()), exerciseBests.exerciseTemplateId)
      .limit(5),
  ]);
  return { sessions: toSessions(rows), exercises };
}
