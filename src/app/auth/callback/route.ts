import type { NextRequest } from "next/server";
import { getAuthConfig } from "@/lib/auth/config";
import { createRequestClient, redirectTo } from "@/lib/auth/client";

/** Where Google returns. */
export async function GET(request: NextRequest) {
  const config = getAuthConfig();
  if (!config) return redirectTo(null, "/");
  const codes = request.nextUrl.searchParams.getAll("code");
  const auth = createRequestClient(request, config);
  if (codes.length === 1 && codes[0] && codes[0].length <= 4096) {
    try {
      const { error } = await auth.client.auth.exchangeCodeForSession(codes[0]);
      if (!error) return auth.finish(redirectTo(config, "/garden"));
    } catch {
      /* Handled below. */
    }
  }
  auth.clearVerifier();
  return auth.finish(redirectTo(config, "/?problem=google"));
}
