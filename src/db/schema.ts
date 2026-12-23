import {
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  // Hevy's user_id, which its webhooks also use to identify the user.
  id: text("id").primaryKey(),
  username: text("username").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  // When the training history was last read from Hevy.
  importedAt: timestamp("imported_at", { withTimezone: true }),
});

export const hevyTokens = pgTable("hevy_tokens", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  // Both tokens are encrypted, see src/lib/crypto.ts.
  accessToken: text("access_token").notNull(),
  refreshToken: text("refresh_token").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const sessions = pgTable(
  "sessions",
  {
    // SHA-256 of the cookie value, so a database leak does not expose sessions.
    tokenHash: text("token_hash").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)],
);

// Only what scoring needs is kept, never the full workout.
export const workouts = pgTable(
  "workouts",
  {
    // Hevy's workout id.
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }).notNull(),
    workingSets: integer("working_sets").notNull(),
  },
  (table) => [index("workouts_user_id_idx").on(table.userId, table.startedAt)],
);

/** The best of each measure for an exercise in one workout. */
export const exerciseBests = pgTable(
  "exercise_bests",
  {
    workoutId: text("workout_id")
      .notNull()
      .references(() => workouts.id, { onDelete: "cascade" }),
    exerciseTemplateId: text("exercise_template_id").notNull(),
    title: text("title").notNull(),
    workingSets: integer("working_sets").notNull(),
    // Null when the exercise does not use that measure.
    estimatedOneRepMaxKg: doublePrecision("estimated_one_rep_max_kg"),
    weightKg: doublePrecision("weight_kg"),
    reps: doublePrecision("reps"),
    distanceMeters: doublePrecision("distance_meters"),
    durationSeconds: doublePrecision("duration_seconds"),
  },
  (table) => [
    primaryKey({ columns: [table.workoutId, table.exerciseTemplateId] }),
  ],
);
