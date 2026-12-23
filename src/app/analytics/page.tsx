import { io } from "next/cache";
import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";

import { fetchWorkoutsSince } from "@/lib/hevy/workouts";
import { getSessionUser, SESSION_COOKIE } from "@/lib/session";
import { deriveWorkout } from "@/lib/training/derive";
import type { ExerciseObservation } from "@/lib/training/levels";
import {
  analyticsWindowStart,
  buildAnalytics,
  classifyTraining,
  type Analytics,
} from "@/lib/training/analytics";
import { AppHeader } from "../app-header";
import { BarChart, LineChart } from "./charts";
import { ExerciseCharts } from "./exercise-charts";
import { StrengthLevels } from "./strength-levels";

const number = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
const format = (value: number) => number.format(value);
const percent = (value: number | null) =>
  value === null ? "—" : `${value > 0 ? "+" : ""}${format(value)}%`;

export default function AnalyticsPage() {
  return (
    <main className="analytics-page min-h-screen flex-1">
      <AppHeader active="analytics" />
      <Suspense fallback={<div className="mx-auto max-w-7xl p-8">Loading your analytics…</div>}>
        <AuthenticatedDashboard />
      </Suspense>
    </main>
  );
}

async function AuthenticatedDashboard() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  await io();
  const user = await getSessionUser(token);
  if (!user) {
    return (
      <div className="mx-auto max-w-xl p-8">
        <h1 className="mt-8 text-3xl font-semibold">Your training analytics</h1>
        <p className="mt-3 text-slate-400">Connect your Hevy account to see your personal dashboard.</p>
        <a href="/api/auth/hevy" className="mt-6 inline-block rounded-full bg-lime-300 px-5 py-3 font-semibold text-slate-950">Connect with Hevy</a>
      </div>
    );
  }

  const now = new Date();
  let data: Analytics | null;
  let strengthHistory: ExerciseObservation[] = [];
  try {
    const strengthStart = now.getTime() - 12 * 7 * 24 * 60 * 60 * 1000;
    const workouts = await fetchWorkoutsSince(user.id, Math.min(analyticsWindowStart(now), strengthStart));
    data = workouts === null ? null : buildAnalytics(workouts, now);
    if (workouts) {
      strengthHistory = workouts.flatMap((workout) => {
        const date = Date.parse(workout.start_time);
        if (date < strengthStart || date > now.getTime()) return [];
        const bests = new Map(deriveWorkout(workout).bests.map((best) => [best.exerciseTemplateId, best]));
        const exercises = new Map(workout.exercises.map((exercise) => [exercise.exercise_template_id, exercise.title]));
        return [...exercises].map(([id, title]) => ({
          id,
          title,
          date: new Date(date).toISOString(),
          estimatedOneRepMaxKg: bests.get(id)?.estimatedOneRepMaxKg ?? null,
        }));
      });
    }
  } catch (error) {
    console.error("Could not load analytics from Hevy", error);
    return <div className="mx-auto max-w-xl p-8"><Link href="/">← Lift League</Link><p role="alert" className="mt-8">Could not load your workouts from Hevy. Please try again later.</p></div>;
  }
  if (!data) {
    return <div className="mx-auto max-w-xl p-8"><p>Your Hevy connection ended.</p><a className="mt-4 inline-block text-lime-300" href="/api/auth/hevy">Connect again →</a></div>;
  }
  return <Dashboard data={data} username={user.username} strengthHistory={strengthHistory} />;
}

function Card({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="analytics-card">
      <p className="text-xs font-medium uppercase tracking-[.15em] text-slate-400">{label}</p>
      <p className="mt-4 text-3xl font-semibold tracking-tight text-white">{value}</p>
      <p className="mt-2 text-xs text-slate-400">{note}</p>
    </div>
  );
}

function SectionTitle({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <div className="mb-5"><p className="analytics-eyebrow">{eyebrow}</p><h2 className="mt-1 text-2xl font-semibold text-white">{title}</h2><p className="mt-2 text-sm text-slate-400">{description}</p></div>;
}

function Unavailable({ title, children }: { title: string; children: React.ReactNode }) {
  return <article className="analytics-card"><h3 className="analytics-card-title">{title}</h3><p className="mt-3 text-sm leading-6 text-slate-400">{children}</p></article>;
}

function Insights({ data }: { data: Analytics }) {
  const changes = data.strengthChanges.toSorted((a, b) => Math.abs(b.percent) - Math.abs(a.percent));
  const biggest = changes[0];
  return (
    <article className="analytics-card border-lime-300/25 bg-lime-300/[.04]">
      <p className="analytics-eyebrow">Your signals</p>
      <h3 className="mt-2 text-xl font-semibold text-white">A closer look</h3>
      <ul className="mt-4 space-y-3 text-sm leading-6 text-slate-300">
        <li>{data.volumeChange === null
          ? "Not enough recorded external-weight volume to compare the two periods."
          : `Recorded volume changed ${percent(data.volumeChange)} compared with the previous four weeks.`}</li>
        <li>{biggest
          ? `${biggest.title}: best estimated 1RM changed ${percent(biggest.percent)} between the two periods.`
          : "Train the same weighted exercise in both periods to compare estimated strength."}</li>
        <li>{data.previousWorkouts > 0
          ? `${data.currentWorkouts} workouts in the latest four weeks, versus ${data.previousWorkouts} in the previous four.`
          : "There are no workouts in the previous four-week comparison period."}</li>
      </ul>
      <p className="mt-4 border-t border-white/10 pt-4 text-xs leading-5 text-slate-400">
        Descriptive signals only. They are not a diagnosis or a measure of fatigue or readiness.
      </p>
    </article>
  );
}

function Dashboard({ data, username, strengthHistory }: { data: Analytics; username: string; strengthHistory: ExerciseObservation[] }) {
  const lastWeek = data.weeks.at(-1)!;
  const lastEight = data.weeks.slice(-8);
  const acute = lastWeek.volume;
  const chronic = data.currentVolume / 4;
  const status = classifyTraining({
    volumeChange: data.volumeChange,
    strengthChanges: data.strengthChanges.map((item) => item.percent),
    currentWorkouts: data.currentWorkouts,
    previousWorkouts: data.previousWorkouts,
    weeklyWorkouts: lastEight.map((week) => week.workouts),
  });
  const recentActiveDays = data.days.slice(-7).filter((day) => day.workouts > 0).length;
  const recentLast = data.exercises.filter((exercise) => {
    const last = Date.parse(`${exercise.lastDate}T00:00:00Z`);
    const end = Date.parse(`${data.days.at(-1)!.date}T00:00:00Z`);
    return (end - last) / (24 * 60 * 60 * 1000) >= 28;
  });
  const durationBuckets = [
    { label: "<30m", value: data.durations.filter((minutes) => minutes < 30).length },
    { label: "30–59m", value: data.durations.filter((minutes) => minutes >= 30 && minutes < 60).length },
    { label: "60–89m", value: data.durations.filter((minutes) => minutes >= 60 && minutes < 90).length },
    { label: "90m+", value: data.durations.filter((minutes) => minutes >= 90).length },
  ];

  return (
    <div className="mx-auto max-w-7xl px-5 pb-20 pt-7 sm:px-8">
      <p className="text-right text-sm text-slate-400">Connected as <span className="text-white">{username}</span></p>
      <div className="flex flex-wrap items-end justify-between gap-5 py-10">
        <div><p className="analytics-eyebrow">Your training, in perspective</p><h1 className="mt-2 text-4xl font-semibold tracking-tight text-white sm:text-5xl">Training analytics<span className="text-lime-300">.</span></h1><p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">A clearer view of your consistency, strength and recorded workload.</p></div>
        <span className="rounded-full border border-white/10 px-4 py-2 text-xs text-slate-300">Last 12 weeks · UTC days</span>
      </div>
      <nav aria-label="Dashboard sections" className="mb-10 flex flex-wrap gap-2 text-sm">
        {[["#overview", "Overview"], ["#performance", "Performance"], ["#strength-levels", "Strength levels"], ["#load", "Training load"], ["#habits", "Habits"]].map(([href, text]) => <a key={href} href={href} className="rounded-full border border-white/10 px-4 py-2 text-slate-300 hover:border-lime-300/60 hover:text-white">{text}</a>)}
      </nav>
      {data.workoutCount === 0 && <p role="status" className="mb-8 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm text-amber-100">No workouts found in the last 12 weeks. Connect a Hevy account with recorded workouts to populate this dashboard.</p>}

      <section id="overview" className="scroll-mt-6">
        <SectionTitle eyebrow="01 / Overview" title="The big picture" description="Weekly averages across the last four rolling weeks, including today." />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card label="Workouts / week" value={format(data.currentWorkouts / 4)} note="Average over 4 weeks" />
          <Card label="Volume / week" value={data.measuredSets ? `${format(data.currentVolume / 4)} kg` : "—"} note="Recorded external weight × reps" />
          <Card label="Working sets / week" value={format(data.currentSets / 4)} note="Warm-ups excluded" />
          <Card label="Volume change" value={percent(data.volumeChange)} note="Versus previous 4 weeks" />
          <Card label="Training time" value={`${format(data.currentMinutes / 60)} h`} note="Total in the last 4 weeks" />
          <Card label="Last workout" value={data.daysSinceLast === null ? "—" : `${data.daysSinceLast} d`} note="Calendar days ago in UTC; limited to 12 weeks" />
        </div>
        <p className="mt-4 text-xs leading-5 text-slate-400">Volume includes sets with positive recorded weight and reps only; bodyweight, unloaded, missing-weight, cardio and warm-up sets are excluded. It is not total physical load.</p>
        <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <article className="analytics-card">
            <h3 className="analytics-card-title">Training frequency · last 8 weeks</h3>
            <p className="analytics-caption">Workouts and hours per rolling seven-day period.</p>
            <BarChart label="Workouts per week" unit="workouts" points={lastEight.map((week, index) => ({ label: `W${index + 1}`, value: week.workouts }))} />
            <h4 className="mt-6 text-sm font-medium text-slate-300">Hours trained per week</h4>
            <LineChart label="Training hours per week" unit="hours" points={lastEight.map((week, index) => ({ label: `W${index + 1}`, value: week.minutes / 60 }))} />
          </article>
          <Insights data={data} />
          <Unavailable title="Muscle group balance">
            A current-versus-previous radar needs exercise muscle metadata. The current Hevy connection does not request the <code>read-exercise</code> permission, so muscle groups cannot be determined reliably.
          </Unavailable>
          <article className="analytics-card"><h3 className="analytics-card-title">Experimental training signal</h3><p className="mt-3 text-xl font-semibold text-lime-300">{status.label}</p><p className="mt-2 text-sm leading-6 text-slate-300">{status.reason}</p><p className="mt-3 text-xs leading-5 text-slate-400">Illustrative, unvalidated rules comparing two 4-week periods. Strength is the average percentage change of matching exercises’ best estimated 1RMs. Not a diagnosis, fatigue assessment or training recommendation.</p></article>
        </div>
      </section>

      <section id="performance" className="mt-16 scroll-mt-6">
        <SectionTitle eyebrow="02 / Performance" title="Strength progression" description="Choose an exercise to explore recorded performance in the last 12 weeks." />
        <ExerciseCharts exercises={data.exercises} />
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <article className="analytics-card">
            <h3 className="analytics-card-title">New highs within this window</h3>
            <p className="analytics-caption">Monthly counts of estimated 1RM improvements after an earlier result in these 12 weeks. These are not all-time personal records.</p>
            <BarChart label="In-window strength improvements by month" unit="improvements" points={data.records.map((record) => ({ label: record.month, value: record.count }))} />
          </article>
          <Unavailable title="Strength balance">
            Comparing different exercises requires agreed movement categories and a normalization method. Raw weights across different movements are not a reliable balance score.
          </Unavailable>
        </div>
      </section>

      <StrengthLevels observations={strengthHistory} />

      <section id="load" className="mt-16 scroll-mt-6">
        <SectionTitle eyebrow="03 / Training load" title="How your load changes" description="A descriptive view of recorded external-weight volume, not a fatigue assessment." />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card label="Last 7 days" value={lastWeek.measuredSets ? `${format(acute)} kg` : "—"} note="Recorded external-weight volume" />
          <Card label="4-week average" value={data.measuredSets ? `${format(chronic)} kg` : "—"} note="Weekly average; includes last 7 days" />
          <Card label="Sets / workout" value={data.currentWorkouts ? format(data.currentSets / data.currentWorkouts) : "—"} note="Last 4 weeks" />
          <Card label="Avg. duration" value={data.currentWorkouts ? `${format(data.currentMinutes / data.currentWorkouts)} min` : "—"} note="Last 4 weeks" />
          <Card label="Rest days" value={`${7 - recentActiveDays}`} note="Days without a recorded workout, last 7 UTC days" />
          <Card label="Monotony" value={data.monotony === null ? "—" : format(data.monotony)} note="Daily recorded volume mean ÷ standard deviation" />
          <Card label="Strain" value={data.strain === null ? "—" : format(data.strain)} note="Last 7-day recorded volume × monotony" />
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <article className="analytics-card"><h3 className="analytics-card-title">Acute vs chronic workload</h3><p className="analytics-caption">Last 7 days versus the average week in the last 4 weeks; the periods overlap.</p><BarChart label="Acute versus chronic workload" unit="kg" points={[{ label: "Last 7 days", value: lastWeek.measuredSets ? acute : null }, { label: "4-week avg", value: data.measuredSets ? chronic : null }]} /></article>
          <article className="analytics-card"><h3 className="analytics-card-title">Training volume trend</h3><p className="analytics-caption">Weekly recorded external-weight volume and its 4-week moving average.</p><LineChart label="Weekly volume and four-week moving average" unit="kg" comparison="4-week average" points={data.weeks.map((week) => ({ label: week.start, value: week.volume, comparison: week.movingAverage }))} /></article>
          <article className="analytics-card"><h3 className="analytics-card-title">Workout duration distribution</h3><p className="analytics-caption">Number of workouts in each duration range, last 12 weeks.</p><BarChart label="Workout duration distribution" unit="workouts" points={durationBuckets} /></article>
          <article className="analytics-card">
            <h3 className="analytics-card-title">Training consistency</h3><p className="analytics-caption">Each square is a UTC day; brighter means more workouts.</p>
            <div className="mt-6 grid grid-flow-col grid-rows-7 gap-1" role="group" aria-label="Training days over the last 12 weeks">
              {data.days.map((day) => <span key={day.date} aria-label={`${day.date}: ${day.workouts} workouts`} title={`${day.date}: ${day.workouts} workouts`} className={`aspect-square rounded-sm ${day.workouts > 1 ? "bg-lime-300" : day.workouts === 1 ? "bg-lime-600" : "bg-white/10"}`} />)}
            </div>
            <div className="mt-3 flex justify-between text-xs text-slate-400"><span>{data.days[0].date}</span><span>{data.days.at(-1)?.date}</span></div>
          </article>
        </div>
        <p className="mt-3 text-xs leading-5 text-slate-400">Monotony uses the seven daily recorded volumes, including zero-volume days; it is unavailable when the standard deviation is zero. Partial or unweighted exercise data limits all load metrics.</p>
      </section>

      <section id="habits" className="mt-16 scroll-mt-6">
        <SectionTitle eyebrow="04 / Habits" title="What you train" description="Patterns in the workouts available during the last 12 weeks." />
        <div className="grid gap-4 lg:grid-cols-2">
          <article className="analytics-card"><h3 className="analytics-card-title">Top exercises</h3>
            {data.exercises.length ? <ol className="mt-4 space-y-3">{data.exercises.slice(0, 10).map((exercise, index) => <li key={exercise.id} className="flex justify-between gap-4 text-sm"><span><span className="mr-3 text-slate-500">{String(index + 1).padStart(2, "0")}</span>{exercise.title}</span><span className="shrink-0 text-slate-400">{exercise.workouts} workouts</span></li>)}</ol> : <p className="analytics-empty">No exercises with working sets in this period.</p>}
          </article>
          <article className="analytics-card"><h3 className="analytics-card-title">Exercise variety & routines</h3><dl className="mt-4 space-y-4 text-sm"><div className="flex justify-between gap-4"><dt className="text-slate-400">Different exercises</dt><dd>{data.exercises.length}</dd></div><div className="flex justify-between gap-4"><dt className="text-slate-400">Workouts started from a routine</dt><dd>{data.routinePercent === null ? "Not available" : `${format(data.routinePercent)}%`}</dd></div></dl><p className="mt-4 text-xs leading-5 text-slate-400">Routine use is not the same as adherence to a training plan.</p></article>
          <article className="analytics-card"><h3 className="analytics-card-title">Not practiced recently</h3><p className="analytics-caption">Exercises last recorded at least 28 days ago, within the 12-week window.</p>{recentLast.length ? <ul className="mt-4 space-y-2 text-sm">{recentLast.slice(0, 10).map((exercise) => <li key={exercise.id} className="flex justify-between gap-4"><span>{exercise.title}</span><span className="shrink-0 text-slate-400">{exercise.lastDate}</span></li>)}</ul> : <p className="analytics-empty">No exercises meet this criterion in the available history.</p>}</article>
          <Unavailable title="Muscle recovery, plan adherence & suggestions">
            Muscle-group intervals and equipment-based suggestions require exercise metadata and the <code>read-exercise</code> permission. Plan adherence also requires a defined training plan; routine usage alone cannot establish one.
          </Unavailable>
        </div>
      </section>
      <footer className="mt-16 border-t border-white/10 pt-6 text-xs leading-5 text-slate-500">Workouts are read directly from Hevy for this view and are not stored by the dashboard. Counts use individual workouts, not the merged sessions used for league scoring.</footer>
    </div>
  );
}
