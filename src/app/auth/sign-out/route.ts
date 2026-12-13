import type { NextRequest } from "next/server";
import { getAuthConfig } from "@/lib/auth/config";
import { createRequestClient, redirectTo, sameOriginPost } from "@/lib/auth/client";

export async function POST(request: NextRequest) {
  const config = getAuthConfig();
  if (!config || !sameOriginPost(request, config)) return redirectTo(config, "/");
  const auth = createRequestClient(request, config);
  try {
    await auth.client.auth.signOut({ scope: "local" });
  } catch {
    /* The browser session is cleared either way. */
  }
  auth.clearSession();
  return auth.finish(redirectTo(config, "/"));
}
