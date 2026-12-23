import { beforeEach, expect, test, vi } from "vitest";

import { db } from "@/db";
import { hevyTokens, users } from "@/db/schema";
import { getAccessToken, saveConnection } from "./tokens";

vi.mock("@/db");

const user = { id: "user-1", username: "jane" };
const HOUR = 60 * 60 * 1000;

function connect(expiresInMs: number) {
  return saveConnection(user, {
    accessToken: "access-1",
    refreshToken: "refresh-1",
    expiresAt: new Date(Date.now() + expiresInMs),
  });
}

function stubFetch(response: () => Response) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => response());
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

function newTokens(n: number) {
  return Response.json({
    access_token: `access-${n}`,
    refresh_token: `refresh-${n}`,
    expires_in: 3600,
  });
}

beforeEach(async () => {
  await db.delete(users);
});

test("stores tokens encrypted", async () => {
  await connect(HOUR);
  const [row] = await db.select().from(hevyTokens);
  expect(JSON.stringify(row)).not.toMatch(/access-1|refresh-1/);
});

test("returns a valid token without refreshing it", async () => {
  await connect(HOUR);
  const fetch = stubFetch(() => newTokens(2));
  expect(await getAccessToken(user.id)).toBe("access-1");
  expect(fetch).not.toHaveBeenCalled();
});

test("uses each refresh token once, then the one that replaced it", async () => {
  await connect(-HOUR);
  let n = 1;
  // Expired on arrival, so every call has to refresh again.
  const fetch = stubFetch(() =>
    Response.json({
      access_token: `access-${++n}`,
      refresh_token: `refresh-${n}`,
      expires_in: 1,
    }),
  );
  expect(await getAccessToken(user.id)).toBe("access-2");
  expect(await getAccessToken(user.id)).toBe("access-3");

  const sent = fetch.mock.calls.map(([, init]) =>
    (init?.body as URLSearchParams).get("refresh_token"),
  );
  expect(sent).toEqual(["refresh-1", "refresh-2"]);
});

// PGlite has a single connection, so this covers the transaction but not the
// row lock between connections.
test("refreshes once when several requests need a token", async () => {
  await connect(-HOUR);
  const fetch = stubFetch(() => newTokens(2));
  const tokens = await Promise.all(
    [1, 2, 3].map(() => getAccessToken(user.id)),
  );
  expect(tokens).toEqual(["access-2", "access-2", "access-2"]);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("forgets the tokens when Hevy rejects the refresh token", async () => {
  await connect(-HOUR);
  stubFetch(() => new Response(null, { status: 400 }));
  expect(await getAccessToken(user.id)).toBeNull();
  expect(await db.select().from(hevyTokens)).toHaveLength(0);
});

test("keeps the tokens when Hevy is down", async () => {
  await connect(-HOUR);
  stubFetch(() => new Response(null, { status: 503 }));
  await expect(getAccessToken(user.id)).rejects.toThrow("503");
  expect(await db.select().from(hevyTokens)).toHaveLength(1);
});

test("returns null for a user without tokens", async () => {
  expect(await getAccessToken("nobody")).toBeNull();
});
