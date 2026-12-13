import "server-only";
import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AUTH_COOKIE, cookieOptions } from "@/lib/auth/cookies";
import { getAuthConfig } from "@/lib/auth/config";

export async function serverClient() {
  const config = getAuthConfig();
  if (!config) return null;
  const store = await cookies();
  return createServerClient(config.supabaseUrl, config.supabasePublishableKey, {
    cookieOptions: { name: AUTH_COOKIE, ...cookieOptions(config) },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
    cookies: {
      getAll: () => store.getAll(),
      // Server Components cannot write cookies; the proxy already refreshed them.
      setAll() {},
    },
  });
}

/** The verified account, or null. Never trust getSession() for this. */
export const currentUser = cache(async () => {
  const client = await serverClient();
  if (!client) return null;
  const { data, error } = await client.auth.getUser();
  if (isAuthRetryableFetchError(error)) throw new Error("Sign-in is unavailable right now");
  if (error || !data.user || data.user.is_anonymous) return null;
  return { client, db: client.schema("journal"), id: data.user.id, email: data.user.email ?? "" };
});

export async function requireUser() {
  return (await currentUser()) ?? redirect("/");
}
