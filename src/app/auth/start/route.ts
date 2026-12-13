import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getAuthConfig } from "@/lib/auth/config";
import { createRequestClient, redirectTo, sameOriginPost } from "@/lib/auth/client";

/** Begins Google sign-in. */
export async function POST(request: NextRequest) {
  const config = getAuthConfig();
  if (!config || !sameOriginPost(request, config)) return redirectTo(config, "/?problem=unavailable");
  const auth = createRequestClient(request, config);
  try {
    const { data, error } = await auth.client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${config.appOrigin}/auth/callback`, skipBrowserRedirect: true, queryParams: { prompt: "select_account" } },
    });
    if (!error && data.url && new URL(data.url).origin === config.supabaseUrl)
      return auth.finish(new NextResponse(null, { status: 303, headers: { Location: data.url } }));
  } catch {
    /* Upstream messages are never shown. */
  }
  return auth.finish(redirectTo(config, "/?problem=google"));
}
