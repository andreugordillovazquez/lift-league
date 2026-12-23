"use client";

import { useState } from "react";

import type { Analytics } from "@/lib/training/analytics";
import { LineChart } from "./charts";

export function ExerciseCharts({ exercises }: { exercises: Analytics["exercises"] }) {
  const [selected, setSelected] = useState(
    exercises.find((exercise) => exercise.points.some((point) => point.estimatedOneRepMax !== null))?.id
      ?? exercises[0]?.id
      ?? "",
  );
  const exercise = exercises.find((item) => item.id === selected);
  if (!exercise) return <p className="analytics-empty">No exercises with working sets in this period.</p>;
  const points = exercise.points;
  return (
    <div className="space-y-5">
      <label className="flex flex-wrap items-center gap-3 text-sm text-slate-300">
        Exercise
        <select value={selected} onChange={(event) => setSelected(event.target.value)} className="w-full min-w-0 max-w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-white sm:w-auto">
          {exercises.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </label>
      <div className="grid gap-4 lg:grid-cols-2">
        <article className="analytics-card">
          <h3 className="analytics-card-title">Estimated 1RM evolution</h3>
          <p className="analytics-caption">Epley estimate, capped at 12 repetitions.</p>
          <LineChart label={`Estimated 1RM for ${exercise.title}`} unit="kg" points={points.map((point) => ({ label: point.date, value: point.estimatedOneRepMax }))} />
        </article>
        <article className="analytics-card">
          <h3 className="analytics-card-title">Best set per workout</h3>
          <p className="analytics-caption">Set with the highest estimated 1RM. Weight and reps come from the same set.</p>
          <LineChart label={`Best-set weight for ${exercise.title}`} unit="kg" points={points.map((point) => ({ label: point.bestSet ? `${point.date} · ${point.bestSet.reps} reps` : point.date, value: point.bestSet?.weight ?? null }))} />
        </article>
        <article className="analytics-card lg:col-span-2">
          <h3 className="analytics-card-title">Recorded exercise volume</h3>
          <p className="analytics-caption">External kg × reps per workout; warm-ups and sets without recorded weight are excluded.</p>
          <LineChart area label={`Workout volume for ${exercise.title}`} unit="kg" points={points.map((point) => ({ label: point.date, value: point.measuredSets > 0 ? point.volume : null }))} />
        </article>
      </div>
    </div>
  );
}
