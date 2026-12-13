import { NextResponse, type NextRequest } from "next/server";
import { getAuthConfig } from "@/lib/auth/config";
import { AUTH_COOKIE, createRequestClient, noStore, redirectTo } from "@/lib/auth/client";

/**
 * Refreshes the session so both this render and the browser get rotated
 * tokens, and turns visitors away from private pages. Every page, action and
 * database policy checks the account again.
 */
export async function proxy(request: NextRequest) {
  const isPublic = request.nextUrl.pathname === "/";
  const config = getAuthConfig();
  const hasSession = request.cookies.getAll().some(({ name }) => name === AUTH_COOKIE || name.startsWith(`${AUTH_COOKIE}.`));
  if (!config || !hasSession) return isPublic ? noStore(NextResponse.next()) : redirectTo(config, "/");
  const auth = createRequestClient(request, config);
  try {
    await auth.client.auth.getUser();
  } catch {
    /* The page decides what an unavailable session means. */
  }
  return auth.finish(NextResponse.next({ request }));
}

export const config = { matcher: ["/", "/garden/:path*", "/journal/:path*", "/you/:path*", "/api/:path*"] };
