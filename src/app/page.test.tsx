import { renderToReadableStream } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";

import Home from "./page";
import { getLatestWorkout } from "@/lib/hevy/workouts";
import { getSessionUser } from "@/lib/session";
import { estimateOneRepMax } from "@/lib/training/derive";
import { getTrainingSummary } from "@/lib/training/summary";

vi.mock("next/cache", () => ({ io: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: () => ({ value: "session-token" }) })),
}));
vi.mock("@/lib/session", () => ({
  SESSION_COOKIE: "session",
  getSessionUser: vi.fn(),
}));
vi.mock("@/lib/hevy/workouts", () => ({
  getLatestWorkout: vi.fn(),
  formatSet: vi.fn(),
}));
vi.mock("@/lib/training/import", () => ({ importIfStale: vi.fn() }));
vi.mock("@/lib/training/summary", () => ({ getTrainingSummary: vi.fn() }));

async function renderHome() {
  const stream = await renderToReadableStream(<Home params={Promise.resolve({})} searchParams={Promise.resolve({})} />);
  await stream.allReady;
  return new Response(stream).text();
}

beforeEach(() => {
  vi.resetAllMocks();
});

test("shows competition and the analytics tab before connecting", async () => {
  vi.mocked(getSessionUser).mockResolvedValue(null);
  const html = await renderHome();
  expect(html).toContain('aria-label="Main navigation"');
  expect(html).toContain('href="/analytics"');
  expect(html).toContain("Instant duels");
  expect(html).toContain("in development");
  expect(html).toContain("Connect with Hevy");
  expect(getLatestWorkout).not.toHaveBeenCalled();
});

test("presents the scoring method as a proposal, not an active score", async () => {
  vi.mocked(getSessionUser).mockResolvedValue(null);
  const html = await renderHome();
  expect(html).toContain("Proposal · not active");
  expect(html).toContain("no points are calculated yet");
  expect(html).toContain("exercise points = clamp");
  expect(html).toContain("do not award extra points simply for adding sets or volume");
});

test("compares two players using their own references, not their absolute weights", async () => {
  vi.mocked(getSessionUser).mockResolvedValue(null);
  const html = await renderHome();
  for (const [name, referenceWeight, weeklyWeight] of [
    ["Marta", 20, 22],
    ["Dani", 100, 105],
  ] as const) {
    const reference = estimateOneRepMax(referenceWeight, 6);
    const weekly = estimateOneRepMax(weeklyWeight, 6);
    const change = (weekly / reference - 1) * 100;
    const points = Math.max(0, Math.min(35, 17.5 + 1.75 * change));
    const row = html.match(new RegExp(`<tr[^>]*><th[^>]*>${name}</th>.*?</tr>`))?.[0];
    expect(row).toBeDefined();
    expect(row).toContain(`${reference} kg`);
    expect(row).toContain(`${weekly} kg`);
    expect(row).toContain(`+${Math.round(change)}%`);
    expect(row).toContain(`${Math.round(points * 10) / 10} / 35`);
  }
});

test("keeps the connected training summary on the competition page", async () => {
  vi.mocked(getSessionUser).mockResolvedValue({ id: "user-1", username: "Jane" });
  vi.mocked(getLatestWorkout).mockResolvedValue({ status: "ok", workout: null });
  vi.mocked(getTrainingSummary).mockResolvedValue({ sessions: [], exercises: [] });
  const html = await renderHome();
  expect(html).toContain("Connected as");
  expect(html).toContain("Your last 12 weeks");
  expect(getTrainingSummary).toHaveBeenCalledWith("user-1");
});
