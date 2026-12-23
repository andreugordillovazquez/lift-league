CREATE TABLE "exercise_bests" (
	"workout_id" text NOT NULL,
	"exercise_template_id" text NOT NULL,
	"title" text NOT NULL,
	"working_sets" integer NOT NULL,
	"estimated_one_rep_max_kg" double precision,
	"weight_kg" double precision,
	"reps" double precision,
	"distance_meters" double precision,
	"duration_seconds" double precision,
	CONSTRAINT "exercise_bests_workout_id_exercise_template_id_pk" PRIMARY KEY("workout_id","exercise_template_id")
);
--> statement-breakpoint
CREATE TABLE "workouts" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone NOT NULL,
	"working_sets" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "imported_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "exercise_bests" ADD CONSTRAINT "exercise_bests_workout_id_workouts_id_fk" FOREIGN KEY ("workout_id") REFERENCES "public"."workouts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workouts" ADD CONSTRAINT "workouts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "workouts_user_id_idx" ON "workouts" USING btree ("user_id","started_at");