import { beforeEach, expect, test, vi } from "vitest";

import { db } from "@/db";
import { hevyTokens, users } from "@/db/schema";
import { saveConnection } from "./tokens";
import { formatSet, getLatestWorkout } from "./workouts";

vi.mock("@/db");

beforeEach(async () => {
  await db.delete(users);
  await saveConnection(
    { id: "user-1", username: "jane" },
    {
      accessToken: "access-1",
      refreshToken: "refresh-1",
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  );
});

test("returns the workout that started last", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async () =>
    Response.json({
      workouts: [
        { id: "old", start_time: "2026-12-20T10:00:00Z" },
        { id: "new", start_time: "2026-12-22T10:00:00+01:00" },
        { id: "middle", start_time: "2026-12-21T10:00:00Z" },
      ],
    }),
  );
  vi.stubGlobal("fetch", fetch);

  expect(await getLatestWorkout("user-1")).toMatchObject({
    status: "ok",
    workout: { id: "new" },
  });
  expect(fetch.mock.calls[0][1]?.headers).toEqual({
    Authorization: "Bearer access-1",
  });
});

test("handles an account without workouts", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ workouts: [] }));
  expect(await getLatestWorkout("user-1")).toEqual({
    status: "ok",
    workout: null,
  });
});

test("asks to reconnect when access was revoked in Hevy", async () => {
  vi.stubGlobal("fetch", async () => new Response(null, { status: 401 }));
  expect(await getLatestWorkout("user-1")).toEqual({ status: "reconnect" });
  expect(await db.select().from(hevyTokens)).toHaveLength(0);
});

test("formats weight, bodyweight and cardio sets", () => {
  const empty = {
    index: 0,
    type: "normal",
    weight_kg: null,
    reps: null,
    distance_meters: null,
    duration_seconds: null,
  };
  expect(formatSet({ ...empty, weight_kg: 82.5, reps: 8 })).toBe(
    "82.5 kg × 8 reps",
  );
  expect(formatSet({ ...empty, reps: 12 })).toBe("12 reps");
  expect(formatSet({ ...empty, duration_seconds: 65 })).toBe("1:05 min");
  expect(formatSet(empty)).toBe("—");
});
