import type { NextRequest } from "next/server";
import { getAuthConfig } from "@/lib/auth/config";
import { createRequestClient, redirectTo, sameOriginPost } from "@/lib/auth/client";
import { EMAIL_COOKIE, emailCookie, parseEmail } from "@/lib/auth/email";

/** Sends a sign-in link and code. The answer never says whether an account exists. */
export async function POST(request: NextRequest) {
  const config = getAuthConfig();
  if (!config || !sameOriginPost(request, config)) return redirectTo(config, "/?problem=unavailable");
  const email = parseEmail((await request.formData()).get("email"));
  if (!email) return redirectTo(config, "/?problem=address");
  const auth = createRequestClient(request, config);
  let failed: string | null = null;
  try {
    const { error } = await auth.client.auth.signInWithOtp({ email, options: { emailRedirectTo: `${config.appOrigin}/auth/confirm` } });
    if (error) failed = error.status === 429 ? "wait" : "email";
  } catch {
    failed = "email";
  }
  if (failed) return auth.finish(redirectTo(config, `/?problem=${failed}`));
  const response = auth.finish(redirectTo(config, "/auth/confirm"));
  response.cookies.set(EMAIL_COOKIE, email, emailCookie(config));
  return response;
}
