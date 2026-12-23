"use client";

import { useState } from "react";

import { buildLevels, levelForScore, type ExerciseObservation, type ReferenceCategory } from "@/lib/training/levels";

export function StrengthLevels({ observations }: { observations: ExerciseObservation[] }) {
  const [category, setCategory] = useState<ReferenceCategory | "">("");
  const [weight, setWeight] = useState("");
  const [adult, setAdult] = useState(false);
  const [selected, setSelected] = useState("");
  const kilograms = Number(weight);
  const ready = category !== "" && adult && weight.trim() !== "" && Number.isFinite(kilograms) && kilograms >= 40 && kilograms < 150;
  const levels = ready ? buildLevels(observations, category, kilograms) : null;
  const comparable = levels?.entries.filter((entry) => entry.history.some((point) => point.result.status === "ok")) ?? [];
  const chosen = comparable.find((entry) => entry.id === selected) ?? comparable[0];
  const points = chosen?.history ?? [];
  const firstTime = points.length ? Date.parse(points[0].date) : 0;
  const lastTime = points.length ? Date.parse(points.at(-1)!.date) : 0;
  const x = (date: string) => firstTime === lastTime ? 300 : 25 + (Date.parse(date) - firstTime) / (lastTime - firstTime) * 550;
  const y = (score: number) => 165 - score * 1.4;

  return (
    <section id="strength-levels" className="mt-16 scroll-mt-6">
      <p className="analytics-eyebrow">Strength levels</p>
      <h2 className="mt-1 text-2xl font-semibold text-white">Progress against a reference</h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">
        Estimated 1RM from your imported last 12 weeks, compared with adult raw IPF competition data.
        This is not a health assessment or a universal ranking.
      </p>
      <div className="analytics-card mt-5">
        <h3 className="analytics-card-title">Choose a comparison</h3>
        <p className="mt-2 text-sm leading-6 text-slate-400">These inputs stay in this browser session; they are not saved or sent to the server.</p>
        <div className="mt-4 flex flex-wrap items-end gap-4">
          <label className="text-sm text-slate-300">Reference category
            <select value={category} onChange={(event) => {
              const value = event.target.value;
              setCategory(value === "F" || value === "M" ? value : "");
            }} className="mt-1 block rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-white">
              <option value="">Select a category</option><option value="F">Women&apos;s competition category</option><option value="M">Men&apos;s competition category</option>
            </select>
          </label>
          <label className="text-sm text-slate-300">Current bodyweight (kg)
            <input type="number" min="40" max="149.99" step="0.1" value={weight} onChange={(event) => setWeight(event.target.value)} className="mt-1 block w-36 rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-white" />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={adult} onChange={(event) => setAdult(event.target.checked)} /> I am 18–39 years old</label>
        </div>
        {!ready && <p className="mt-4 text-sm text-slate-400">Choose a category, enter 40–under 150 kg, and confirm the reference age range to calculate levels. Exercises without a supported reference will be marked “Sin referencia”.</p>}
      </div>
      {levels && (
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <article className="analytics-card">
            <h3 className="analytics-card-title">Overall level</h3>
            <p className="mt-3 text-2xl font-semibold text-white">{levels.overall === null ? "Sin referencia" : `${levelForScore(levels.overall)} · ${levels.overall.toFixed(1)} / 100`}</p>
            <p className="mt-3 text-xs leading-5 text-slate-400">The latest score per exercise is averaged within each available muscle group; group averages have equal weight overall. Missing groups are excluded, not scored as zero.</p>
            <ul className="mt-4 space-y-2 text-sm">{levels.muscles.map((muscle) => <li key={muscle.name}>{muscle.name}: {levelForScore(muscle.score)} · {muscle.score.toFixed(1)} / 100</li>)}</ul>
          </article>
          <article className="analytics-card">
            <h3 className="analytics-card-title">Exercises</h3>
            {levels.entries.length === 0 ? <p className="analytics-empty">No imported exercises in the last 12 weeks.</p> :
              <ul className="mt-4 space-y-3 text-sm">{levels.entries.map((entry) => <li key={entry.id} className="flex flex-wrap justify-between gap-2"><span>{entry.title}</span><span className="text-slate-300">{entry.result.status === "ok" ? `${entry.result.level} · ${entry.result.score.toFixed(1)} / 100 (${entry.latest.estimatedOneRepMaxKg?.toFixed(1)} kg e1RM)` : entry.result.status === "missing-data" ? "Insufficient weight/reps data" : "Sin referencia"}</span></li>)}</ul>}
          </article>
          <article className="analytics-card lg:col-span-2">
            <h3 className="analytics-card-title">Evolution by exercise</h3>
            <p className="analytics-caption">The same exercise and reference are used at every date, with a fixed 0–100 scale. Current bodyweight is used for all dates, not historical bodyweight. Missing observations break the line.</p>
            {chosen ? <>
              <label className="mt-4 block text-sm text-slate-300">Exercise
                <select value={chosen.id} onChange={(event) => setSelected(event.target.value)} className="ml-3 max-w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-white">
                  {comparable.map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
                </select>
              </label>
              <svg viewBox="0 0 600 190" role="img" aria-label={`Strength score over time for ${chosen.title}, from zero to one hundred`} className="mt-4 h-48 w-full">
                {[0, 50, 100].map((value) => <g key={value}><line x1="25" x2="575" y1={y(value)} y2={y(value)} stroke="currentColor" opacity=".15" /><text x="0" y={y(value)} fill="currentColor" fontSize="10">{value}</text></g>)}
                {points.map((point, index) => {
                  const previous = points[index - 1];
                  if (point.result.status !== "ok") return null;
                  return <g key={`${point.date}-${index}`}>
                    {previous?.result.status === "ok" && <line x1={x(previous.date)} y1={y(previous.result.score)} x2={x(point.date)} y2={y(point.result.score)} stroke="#baff66" strokeWidth="3" />}
                    <circle cx={x(point.date)} cy={y(point.result.score)} r="3" fill="#baff66"><title>{point.date.slice(0, 10)}: {point.result.score.toFixed(1)}</title></circle>
                  </g>;
                })}
                <text x="25" y="185" fill="currentColor" fontSize="10">{points[0].date.slice(0, 10)}</text>
                <text x="575" y="185" textAnchor="end" fill="currentColor" fontSize="10">{points.at(-1)!.date.slice(0, 10)}</text>
              </svg>
              <table className="mt-3 w-full text-left text-sm"><caption className="text-left text-xs text-slate-400">Chart data · UTC</caption><thead><tr><th scope="col">Date</th><th scope="col">Score / 100</th><th scope="col">Level</th></tr></thead><tbody>{points.map((point, index) => <tr key={`${point.date}-${index}`}><td>{point.date.slice(0, 10)}</td><td>{point.result.status === "ok" ? point.result.score.toFixed(1) : "—"}</td><td>{point.result.status === "ok" ? point.result.level : "Insufficient data"}</td></tr>)}</tbody></table>
            </> : <p className="analytics-empty">No comparable exercise observations available.</p>}
          </article>
        </div>
      )}
      <p className="mt-4 text-xs leading-5 text-slate-400">
        References: <a className="underline" href="https://openpowerlifting.gitlab.io/opl-csv/">OpenPowerlifting</a> IPF data, 2015–2026, raw competitors aged 18–39, grouped by competition category and 10 kg bodyweight band.
        Supported Hevy IDs are barbell bench press, squat and deadlift only. Other movements, custom exercises, bodyweight and missing weights are not assigned a level.
        Scores interpolate between the 10th, 30th, 60th, 90th and 99th percentiles; labels are app-defined.
        “Élite” means the 90th percentile of this competitive sample, not a universal standard. Competition rules, equipment, technique and self-reported gym sets differ.
        Only derived exercise bests are stored; training history currently covers 12 weeks.
      </p>
    </section>
  );
}
