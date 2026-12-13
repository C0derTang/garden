import type { NextRequest } from "next/server";
import { getAuthConfig } from "@/lib/auth/config";
import { createRequestClient, redirectTo, sameOriginPost } from "@/lib/auth/client";
import { EMAIL_COOKIE, parseCode, parseEmail, parseTokenHash } from "@/lib/auth/email";

/**
 * Finishes email sign-in from the link's button or the typed code. Only a POST
 * uses the token, so a mail scanner opening the link cannot spend it.
 */
export async function POST(request: NextRequest) {
  const config = getAuthConfig();
  if (!config || !sameOriginPost(request, config)) return redirectTo(config, "/?problem=unavailable");
  const form = await request.formData();
  const tokenHash = parseTokenHash(form.get("token_hash"));
  const code = parseCode(form.get("code"));
  const email = parseEmail(request.cookies.get(EMAIL_COOKIE)?.value);
  const auth = createRequestClient(request, config);
  try {
    if (tokenHash || (code && email)) {
      const { data, error } = await auth.client.auth.verifyOtp(tokenHash ? { type: "email", token_hash: tokenHash } : { type: "email", email: email!, token: code! });
      if (!error && data.session) {
        const response = auth.finish(redirectTo(config, "/garden"));
        response.cookies.set(EMAIL_COOKIE, "", { path: "/auth", maxAge: 0 });
        return response;
      }
    }
  } catch {
    /* Handled below. */
  }
  return auth.finish(redirectTo(config, tokenHash ? "/?problem=link" : "/auth/confirm?problem=code"));
}
