import { NextRequest } from "next/server";
import { beforeEach, expect, test, vi } from "vitest";

import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { getSessionUser } from "@/lib/session";
import { GET as callback } from "./callback/route";
import { GET as start } from "./route";

vi.mock("@/db");

const ORIGIN = "http://localhost:3000";

function callbackRequest(query: string, state?: string) {
  return new NextRequest(`${ORIGIN}/api/auth/hevy/callback?${query}`, {
    headers: state ? { cookie: `hevy_oauth_state=${state}` } : {},
  });
}

function stubTokenResponse() {
  const fetch = vi.fn<typeof globalThis.fetch>(async () =>
    Response.json({
      access_token: "access-1",
      refresh_token: "refresh-1",
      expires_in: 3600,
      user_id: "user-1",
      username: "jane",
    }),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

beforeEach(async () => {
  await db.delete(users);
});

test("sends the user to Hevy with the state it keeps in a cookie", async () => {
  const response = await start(new NextRequest(`${ORIGIN}/api/auth/hevy`));
  const url = new URL(response.headers.get("location")!);
  const cookie = response.cookies.get("hevy_oauth_state");

  expect(url.origin + url.pathname).toBe("https://hevy.com/oauth/authorize");
  expect(url.searchParams.get("client_id")).toBe("test-client");
  expect(url.searchParams.get("redirect_uri")).toBe(
    `${ORIGIN}/api/auth/hevy/callback`,
  );
  expect(url.searchParams.get("state")).toBe(cookie?.value);
  expect(cookie?.httpOnly).toBe(true);
});

test("signs the user in", async () => {
  const fetch = stubTokenResponse();
  const response = await callback(callbackRequest("code=abc&state=s1", "s1"));

  expect(response.headers.get("location")).toBe(`${ORIGIN}/`);
  const body = fetch.mock.calls[0][1]?.body as URLSearchParams;
  expect(body.get("code")).toBe("abc");

  const token = response.cookies.get("session")!.value;
  expect(await getSessionUser(token)).toEqual({ id: "user-1", username: "jane" });
  const [session] = await db.select().from(sessions);
  expect(session.tokenHash).not.toBe(token);
});

test.each([
  ["a different state", "code=abc&state=s1", "s2"],
  ["no state cookie", "code=abc&state=s1", undefined],
  ["no state at all", "code=abc", undefined],
])("rejects a callback with %s", async (_, query, cookie) => {
  const fetch = stubTokenResponse();
  const response = await callback(callbackRequest(query, cookie));
  expect(response.headers.get("location")).toBe(`${ORIGIN}/?error=expired`);
  expect(response.cookies.get("session")).toBeUndefined();
  expect(fetch).not.toHaveBeenCalled();
});

test("explains when the user declined", async () => {
  const response = await callback(
    callbackRequest("error=access_denied&state=s1", "s1"),
  );
  expect(response.headers.get("location")).toBe(`${ORIGIN}/?error=declined`);
});

test("fails without a session when Hevy rejects the code", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async () => new Response(null, { status: 400 }));
  const response = await callback(callbackRequest("code=bad&state=s1", "s1"));
  expect(response.headers.get("location")).toBe(`${ORIGIN}/?error=failed`);
  expect(response.cookies.get("session")).toBeUndefined();
});

test("rejects unknown and expired sessions", async () => {
  expect(await getSessionUser("unknown")).toBeNull();

  stubTokenResponse();
  const response = await callback(callbackRequest("code=abc&state=s1", "s1"));
  await db.update(sessions).set({ expiresAt: new Date(0) });
  expect(await getSessionUser(response.cookies.get("session")!.value)).toBeNull();
});
