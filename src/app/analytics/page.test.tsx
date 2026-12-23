import { renderToReadableStream } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";

import AnalyticsPage from "./page";
import { fetchWorkoutsSince } from "@/lib/hevy/workouts";
import { getSessionUser } from "@/lib/session";
import { StrengthLevels } from "./strength-levels";

vi.mock("next/cache", () => ({ io: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: () => ({ value: "session-token" }) })),
}));
vi.mock("@/lib/session", () => ({
  SESSION_COOKIE: "session",
  getSessionUser: vi.fn(),
}));
vi.mock("@/lib/hevy/workouts", () => ({ fetchWorkoutsSince: vi.fn() }));
vi.mock("./strength-levels", () => ({ StrengthLevels: vi.fn(() => null) }));

async function renderPage() {
  const stream = await renderToReadableStream(<AnalyticsPage />);
  await stream.allReady;
  return new Response(stream).text();
}

beforeEach(() => {
  vi.resetAllMocks();
});

test("requires a session before requesting Hevy workouts", async () => {
  vi.mocked(getSessionUser).mockResolvedValue(null);
  const html = await renderPage();
  expect(html).toContain("Connect with Hevy");
  expect(html).toContain('aria-label="Main navigation"');
  expect(html).toContain(">Competition</a>");
  expect(html).toContain(">Analytics</a>");
  expect(fetchWorkoutsSince).not.toHaveBeenCalled();
});

test("shows an empty state for the authenticated user", async () => {
  vi.mocked(getSessionUser).mockResolvedValue({ id: "user-1", username: "Jane" });
  vi.mocked(fetchWorkoutsSince).mockResolvedValue([]);
  const html = await renderPage();
  expect(fetchWorkoutsSince).toHaveBeenCalledWith("user-1", expect.any(Number));
  expect(html).toContain("No workouts found in the last 12 weeks");
  expect(html).toContain("Not enough data");
});

test("renders calculated workout data without showing private workout notes", async () => {
  vi.mocked(getSessionUser).mockResolvedValue({ id: "user-1", username: "Jane" });
  const start = Date.now() - 24 * 60 * 60 * 1000;
  const workout = {
    id: "workout-1",
    title: "Training",
    description: "private workout notes",
    start_time: new Date(start).toISOString(),
    end_time: new Date(start + 60 * 60 * 1000).toISOString(),
    exercises: [{
      index: 0,
      title: "Deadlift",
      exercise_template_id: "deadlift",
      sets: [{ index: 0, type: "normal", weight_kg: 100, reps: 5, distance_meters: null, duration_seconds: null }],
    }],
  };
  vi.mocked(fetchWorkoutsSince).mockResolvedValue([workout]);
  const html = await renderPage();
  expect(html).toContain("Deadlift");
  expect(html).toContain("125 kg");
  expect(html).not.toContain("workout-1");
  expect(html).not.toContain("private workout notes");
  expect(StrengthLevels).toHaveBeenCalledWith(
    { observations: [{ id: "deadlift", title: "Deadlift", date: new Date(start).toISOString(), estimatedOneRepMaxKg: 100 * (1 + 5 / 30) }] },
    undefined,
  );
});

test("passes only recent derived observations, including exercises without working sets", async () => {
  vi.mocked(getSessionUser).mockResolvedValue({ id: "user-1", username: "Jane" });
  const now = Date.now();
  const workout = (id: string, start: number) => ({
    id,
    title: "Private title",
    description: "Private notes",
    start_time: new Date(start).toISOString(),
    end_time: new Date(start + 60_000).toISOString(),
    exercises: [{ index: 0, title: "Custom exercise", exercise_template_id: "custom", sets: [] }],
  });
  vi.mocked(fetchWorkoutsSince).mockResolvedValue([
    workout("recent", now - 60_000),
    workout("old", now - 85 * 86_400_000),
    workout("future", now + 86_400_000),
  ]);
  await renderPage();
  expect(StrengthLevels).toHaveBeenCalledWith(
    { observations: [{ id: "custom", title: "Custom exercise", date: new Date(now - 60_000).toISOString(), estimatedOneRepMaxKg: null }] },
    undefined,
  );
});

test("offers to reconnect when the Hevy connection has ended", async () => {
  vi.mocked(getSessionUser).mockResolvedValue({ id: "user-1", username: "Jane" });
  vi.mocked(fetchWorkoutsSince).mockResolvedValue(null);
  expect(await renderPage()).toContain("Your Hevy connection ended");
});

test("surfaces Hevy errors rather than displaying zero metrics", async () => {
  vi.mocked(getSessionUser).mockResolvedValue({ id: "user-1", username: "Jane" });
  vi.mocked(fetchWorkoutsSince).mockRejectedValue(new Error("Hevy failed"));
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const html = await renderPage();
  expect(html).toContain("Could not load your workouts from Hevy");
  expect(log).toHaveBeenCalled();
  log.mockRestore();
});
