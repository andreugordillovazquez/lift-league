import { eq } from "drizzle-orm";

import { db } from "@/db";
import { hevyTokens, users, workouts } from "@/db/schema";
import { decrypt, encrypt } from "@/lib/crypto";
import { HevyTokenError, refreshTokens, type TokenSet } from "./oauth";

// Refresh early so a token does not expire while a request is on its way.
const EXPIRY_MARGIN_MS = 60_000;

function toRow(userId: string, tokens: TokenSet) {
  return {
    accessToken: encrypt(tokens.accessToken, `access:${userId}`),
    refreshToken: encrypt(tokens.refreshToken, `refresh:${userId}`),
    expiresAt: tokens.expiresAt,
  };
}

export async function saveConnection(
  user: { id: string; username: string },
  tokens: TokenSet,
) {
  const row = toRow(user.id, tokens);
  await db.transaction(async (tx) => {
    await tx
      .insert(users)
      .values(user)
      .onConflictDoUpdate({
        target: users.id,
        set: { username: user.username },
      });
    await tx
      .insert(hevyTokens)
      .values({ userId: user.id, ...row })
      .onConflictDoUpdate({ target: hevyTokens.userId, set: row });
  });
}

/**
 * Deletes the tokens and everything read through them. Hevy's terms require it
 * when a connection ends.
 */
export async function forgetConnection(
  userId: string,
  tx: Pick<typeof db, "delete" | "update"> = db,
) {
  await tx.delete(hevyTokens).where(eq(hevyTokens.userId, userId));
  await tx.delete(workouts).where(eq(workouts.userId, userId));
  await tx.update(users).set({ importedAt: null }).where(eq(users.id, userId));
}

/**
 * Returns a valid access token, or null if the user has to connect again.
 *
 * Each refresh token works once, so the row stays locked while refreshing. A
 * concurrent request waits, then reads the new token. The new tokens are
 * committed before this returns.
 */
export async function getAccessToken(userId: string): Promise<string | null> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(hevyTokens)
      .where(eq(hevyTokens.userId, userId))
      .for("update");
    if (!row) return null;

    if (row.expiresAt.getTime() - EXPIRY_MARGIN_MS > Date.now()) {
      return decrypt(row.accessToken, `access:${userId}`);
    }

    let tokens: TokenSet;
    try {
      tokens = await refreshTokens(
        decrypt(row.refreshToken, `refresh:${userId}`),
      );
    } catch (error) {
      // 400 is OAuth's invalid_grant: the token was revoked or already used.
      // Other failures may be temporary, so the token is kept.
      if (error instanceof HevyTokenError && error.status === 400) {
        await forgetConnection(userId, tx);
        return null;
      }
      throw error;
    }

    await tx
      .update(hevyTokens)
      .set(toRow(userId, tokens))
      .where(eq(hevyTokens.userId, userId));
    return tokens.accessToken;
  });
}
