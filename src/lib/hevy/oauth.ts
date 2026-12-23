const AUTHORIZE_URL = "https://hevy.com/oauth/authorize";
const TOKEN_URL = "https://hevy.com/api/token";

export const CALLBACK_PATH = "/api/auth/hevy/callback";

export type TokenSet = {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
};

/** Hevy answered a token request with an error status. */
export class HevyTokenError extends Error {
  constructor(readonly status: number) {
    super(`Hevy's token endpoint answered ${status}`);
  }
}

function requireEnv(name: "HEVY_CLIENT_ID" | "HEVY_CLIENT_SECRET") {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

export function getAuthorizeUrl(redirectUri: string, state: string) {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("client_id", requireEnv("HEVY_CLIENT_ID"));
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  return url;
}

async function requestTokens(params: Record<string, string>) {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      ...params,
      client_id: requireEnv("HEVY_CLIENT_ID"),
      client_secret: requireEnv("HEVY_CLIENT_SECRET"),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new HevyTokenError(response.status);

  const body = await response.json();
  if (!body.access_token || !body.refresh_token || !body.expires_in) {
    throw new Error("Hevy's token response is missing fields");
  }
  const tokens: TokenSet = {
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    expiresAt: new Date(Date.now() + body.expires_in * 1000),
  };
  return { tokens, body };
}

export async function exchangeCode(code: string) {
  const { tokens, body } = await requestTokens({
    grant_type: "authorization_code",
    code,
  });
  if (!body.user_id || !body.username) {
    throw new Error("Hevy's token response is missing the user");
  }
  return {
    tokens,
    user: { id: String(body.user_id), username: String(body.username) },
  };
}

export async function refreshTokens(refreshToken: string) {
  const { tokens } = await requestTokens({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  return tokens;
}
