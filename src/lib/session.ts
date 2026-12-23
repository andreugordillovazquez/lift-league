import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";

import { db } from "@/db";
import { sessions, users } from "@/db/schema";

export const SESSION_COOKIE = "session";
const SESSION_DAYS = 30;

function hash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** Creates a session and returns the value and expiry for its cookie. */
export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db
    .delete(sessions)
    .where(and(eq(sessions.userId, userId), lt(sessions.expiresAt, new Date())));
  await db
    .insert(sessions)
    .values({ tokenHash: hash(token), userId, expiresAt: expires });
  return { token, expires };
}

export async function getSessionUser(token: string | undefined) {
  if (!token) return null;
  const [user] = await db
    .select({ id: users.id, username: users.username })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(eq(sessions.tokenHash, hash(token)), gt(sessions.expiresAt, new Date())),
    );
  return user ?? null;
}
