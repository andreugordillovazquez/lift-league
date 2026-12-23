import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

import { CALLBACK_PATH, getAuthorizeUrl } from "@/lib/hevy/oauth";

/** Sends the user to Hevy to approve the connection. */
export async function GET(request: NextRequest) {
  const { origin } = request.nextUrl;
  const state = randomBytes(32).toString("base64url");

  let url: URL;
  try {
    url = getAuthorizeUrl(`${origin}${CALLBACK_PATH}`, state);
  } catch (error) {
    console.error("Could not start the Hevy sign-in", error);
    return NextResponse.redirect(new URL("/?error=failed", origin));
  }

  const response = NextResponse.redirect(url);
  // The callback checks this to know that this browser started the sign-in.
  response.cookies.set("hevy_oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: CALLBACK_PATH,
    maxAge: 10 * 60,
  });
  return response;
}
