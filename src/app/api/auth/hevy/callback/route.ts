import { NextResponse, type NextRequest } from "next/server";

import { CALLBACK_PATH, exchangeCode } from "@/lib/hevy/oauth";
import { saveConnection } from "@/lib/hevy/tokens";
import { createSession, SESSION_COOKIE } from "@/lib/session";

/** Hevy sends the user back here with a code, or an error if they declined. */
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;

  function finish(path: string) {
    const response = NextResponse.redirect(new URL(path, origin));
    response.cookies.delete({ name: "hevy_oauth_state", path: CALLBACK_PATH });
    return response;
  }

  const state = request.cookies.get("hevy_oauth_state")?.value;
  if (!state || state !== searchParams.get("state")) {
    return finish("/?error=expired");
  }
  if (searchParams.get("error") === "access_denied") {
    return finish("/?error=declined");
  }
  const code = searchParams.get("code");
  if (!code) return finish("/?error=failed");

  try {
    const { user, tokens } = await exchangeCode(code);
    await saveConnection(user, tokens);
    const session = await createSession(user.id);

    const response = finish("/");
    response.cookies.set(SESSION_COOKIE, session.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: session.expires,
    });
    return response;
  } catch (error) {
    console.error("Could not complete the Hevy sign-in", error);
    return finish("/?error=failed");
  }
}
