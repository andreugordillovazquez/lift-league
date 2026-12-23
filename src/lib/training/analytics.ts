import type { Workout } from "@/lib/hevy/workouts";
import { estimateOneRepMax, isWorkingSet } from "./derive";

export const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_DAYS = 7;
const HISTORY_DAYS = 12 * WEEK_DAYS;

export function analyticsWindowEnd(now: Date) {
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
}

export function analyticsWindowStart(now: Date) {
  return analyticsWindowEnd(now) - HISTORY_DAYS * DAY_MS;
}

type ExercisePoint = {
  date: string;
  volume: number;
  measuredSets: number;
  estimatedOneRepMax: number | null;
  bestSet: { weight: number; reps: number } | null;
};

type Exercise = {
  id: string;
  title: string;
  workouts: number;
  points: ExercisePoint[];
  lastDate: string;
};

type Day = {
  date: string;
  workouts: number;
  minutes: number;
  sets: number;
  volume: number;
  measuredSets: number;
};

type Week = {
  start: string;
  end: string;
  workouts: number;
  minutes: number;
  sets: number;
  volume: number;
  measuredSets: number;
  movingAverage: number | null;
};

function sum<T>(values: T[], select: (value: T) => number) {
  return values.reduce((total, value) => total + select(value), 0);
}

function positive(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value > 0;
}

function change(current: number, previous: number) {
  return previous > 0 ? ((current - previous) / previous) * 100 : null;
}

export function classifyTraining(input: {
  volumeChange: number | null;
  strengthChanges: number[];
  currentWorkouts: number;
  previousWorkouts: number;
  weeklyWorkouts: number[];
}) {
  const { volumeChange, strengthChanges, currentWorkouts, previousWorkouts, weeklyWorkouts } = input;
  if (volumeChange === null || !strengthChanges.length || currentWorkouts < 2 || previousWorkouts < 2) {
    return { label: "Not enough data", reason: "At least two workouts in each period, recorded volume and a comparable exercise are needed." };
  }
  const strength = sum(strengthChanges, (value) => value) / strengthChanges.length;
  const mean = sum(weeklyWorkouts, (value) => value) / weeklyWorkouts.length;
  const deviation = Math.sqrt(sum(weeklyWorkouts, (value) => (value - mean) ** 2) / weeklyWorkouts.length);
  if (volumeChange >= 30 && strength <= -5) {
    return { label: "Overreaching candidate", reason: "Recorded volume rose by at least 30% while comparable estimated strength fell by at least 5%." };
  }
  if (volumeChange <= -25 && currentWorkouts <= previousWorkouts * 0.75) {
    return { label: "Possible detraining", reason: "Recorded volume and workout frequency both fell by at least 25%." };
  }
  if (mean > 0 && deviation / mean >= 1) {
    return { label: "Inconsistent", reason: "Weekly workout-count standard deviation is at least as large as its mean over eight weeks." };
  }
  if (volumeChange >= 5 && strength >= 5) {
    return { label: "Improving", reason: "Recorded volume and average comparable estimated strength both rose by at least 5%." };
  }
  if (Math.abs(volumeChange) <= 10 && Math.abs(strength) <= 10) {
    return { label: "Maintaining", reason: "Recorded volume and average comparable estimated strength both changed by at most 10%." };
  }
  return { label: "Mixed signals", reason: "The measured changes do not match one of the defined patterns." };
}

/** Builds a rolling 12-week report in UTC without persisting the workouts. */
export function buildAnalytics(workouts: Workout[], now: Date) {
  const end = analyticsWindowEnd(now);
  const start = analyticsWindowStart(now);
  const days: Day[] = Array.from({ length: HISTORY_DAYS }, (_, index) => ({
    date: new Date(start + index * DAY_MS).toISOString().slice(0, 10),
    workouts: 0,
    minutes: 0,
    sets: 0,
    volume: 0,
    measuredSets: 0,
  }));
  const exercises = new Map<string, Exercise>();
  const durations: number[] = [];
  let routineKnown = 0;
  let routineWorkouts = 0;

  for (const workout of workouts.toSorted(
    (a, b) => Date.parse(a.start_time) - Date.parse(b.start_time),
  )) {
    const time = Date.parse(workout.start_time);
    if (!Number.isFinite(time)) throw new Error("Workout has an invalid start time");
    if (time < start || time >= end || time > now.getTime()) {
      continue;
    }
    const day = days[Math.floor((time - start) / DAY_MS)];
    const endTime = Date.parse(workout.end_time);
    if (!Number.isFinite(endTime) || endTime < time) throw new Error("Workout has an invalid end time");
    const minutes = (endTime - time) / 60_000;
    day.workouts++;
    day.minutes += minutes;
    durations.push(minutes);
    if (workout.routine_id !== undefined) {
      routineKnown++;
      if (workout.routine_id !== null && workout.routine_id !== "") routineWorkouts++;
    }

    const points = new Map<string, ExercisePoint>();
    for (const exercise of workout.exercises) {
      const sets = exercise.sets.filter(isWorkingSet);
      if (sets.length === 0) continue;
      let point = points.get(exercise.exercise_template_id);
      if (!point) {
        point = { date: day.date, volume: 0, measuredSets: 0, estimatedOneRepMax: null, bestSet: null };
        points.set(exercise.exercise_template_id, point);
      }
      for (const set of sets) {
        day.sets++;
        if (!positive(set.weight_kg) || !positive(set.reps)) continue;
        const volume = set.weight_kg * set.reps;
        const estimate = estimateOneRepMax(set.weight_kg, set.reps);
        day.volume += volume;
        day.measuredSets++;
        point.volume += volume;
        point.measuredSets++;
        if (point.estimatedOneRepMax === null || estimate > point.estimatedOneRepMax) {
          point.estimatedOneRepMax = estimate;
          point.bestSet = { weight: set.weight_kg, reps: set.reps };
        }
      }
      if (!exercises.has(exercise.exercise_template_id)) {
        exercises.set(exercise.exercise_template_id, {
          id: exercise.exercise_template_id,
          title: exercise.title,
          workouts: 0,
          points: [],
          lastDate: day.date,
        });
      }
    }
    for (const [id, point] of points) {
      const exercise = exercises.get(id);
      if (!exercise) throw new Error("Missing exercise while building analytics");
      exercise.points.push(point);
      exercise.workouts++;
      exercise.lastDate = day.date;
    }
  }

  const weeks: Week[] = Array.from({ length: 12 }, (_, index) => {
    const slice = days.slice(index * WEEK_DAYS, (index + 1) * WEEK_DAYS);
    return {
      start: slice[0].date,
      end: slice[slice.length - 1].date,
      workouts: sum(slice, (day) => day.workouts),
      minutes: sum(slice, (day) => day.minutes),
      sets: sum(slice, (day) => day.sets),
      volume: sum(slice, (day) => day.volume),
      measuredSets: sum(slice, (day) => day.measuredSets),
      movingAverage: null,
    };
  });
  weeks.forEach((week, index) => {
    if (index >= 3) {
      week.movingAverage = sum(weeks.slice(index - 3, index + 1), (w) => w.volume) / 4;
    }
  });

  const current = weeks.slice(-4);
  const previous = weeks.slice(-8, -4);
  const currentVolume = sum(current, (week) => week.volume);
  const previousVolume = sum(previous, (week) => week.volume);
  const lastWeekDays = days.slice(-7);
  const dailyMean = sum(lastWeekDays, (day) => day.volume) / 7;
  const dailyDeviation = Math.sqrt(
    sum(lastWeekDays, (day) => (day.volume - dailyMean) ** 2) / 7,
  );
  const monotony = dailyDeviation > 0 ? dailyMean / dailyDeviation : null;
  const workoutCount = sum(days, (day) => day.workouts);
  const lastDay = days.findLast((day) => day.workouts > 0);
  const sortedExercises = [...exercises.values()].toSorted(
    (a, b) => b.workouts - a.workouts || a.title.localeCompare(b.title),
  );

  const records = new Map<string, number>();
  for (const exercise of sortedExercises) {
    let best: number | null = null;
    for (const point of exercise.points) {
      if (point.estimatedOneRepMax === null) continue;
      if (best !== null && point.estimatedOneRepMax > best) {
        const month = point.date.slice(0, 7);
        records.set(month, (records.get(month) ?? 0) + 1);
      }
      best = Math.max(best ?? 0, point.estimatedOneRepMax);
    }
  }

  const splitDate = current[0].start;
  const previousStart = previous[0].start;
  const strengthChanges = sortedExercises.flatMap((exercise) => {
    const earlier = exercise.points.filter(
      (point) => point.date >= previousStart && point.date < splitDate && point.estimatedOneRepMax !== null,
    );
    const later = exercise.points.filter(
      (point) => point.date >= splitDate && point.estimatedOneRepMax !== null,
    );
    if (!earlier.length || !later.length) return [];
    const before = Math.max(...earlier.map((point) => point.estimatedOneRepMax ?? 0));
    const after = Math.max(...later.map((point) => point.estimatedOneRepMax ?? 0));
    const percent = change(after, before);
    return percent === null ? [] : [{ title: exercise.title, percent }];
  });

  return {
    days,
    weeks,
    exercises: sortedExercises,
    durations,
    records: [...records.entries()].map(([month, count]) => ({ month, count })),
    strengthChanges,
    currentVolume,
    volumeChange: change(currentVolume, previousVolume),
    currentWorkouts: sum(current, (week) => week.workouts),
    previousWorkouts: sum(previous, (week) => week.workouts),
    currentSets: sum(current, (week) => week.sets),
    currentMinutes: sum(current, (week) => week.minutes),
    measuredSets: sum(current, (week) => week.measuredSets),
    workoutCount,
    daysSinceLast: lastDay
      ? Math.floor((end - DAY_MS - Date.parse(`${lastDay.date}T00:00:00Z`)) / DAY_MS)
      : null,
    routinePercent: workoutCount > 0 && routineKnown === workoutCount
      ? (routineWorkouts / workoutCount) * 100
      : null,
    monotony,
    strain: monotony === null ? null : weeks[11].volume * monotony,
  };
}

export type Analytics = ReturnType<typeof buildAnalytics>;
