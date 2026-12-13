// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ signInWithOtp: vi.fn(), verifyOtp: vi.fn(), getUser: vi.fn(), signOut: vi.fn(), exchangeCodeForSession: vi.fn(), signInWithOAuth: vi.fn() }));
vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth }) }));
vi.stubEnv("APP_ORIGIN", "http://localhost:3000");
vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:57321");
vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test_key_for_unit_tests");

const { POST: email } = await import("./email/route");
const { POST: verify } = await import("./verify/route");
const { POST: start } = await import("./start/route");
const { GET: callback } = await import("./callback/route");
const { proxy } = await import("@/proxy");

const post = (path: string, fields: Record<string, string>, origin = "http://localhost:3000", cookie = "") =>
  new NextRequest(`http://localhost:3000${path}`, { method: "POST", body: new URLSearchParams(fields), headers: { Origin: origin, "Sec-Fetch-Site": origin.endsWith(":3000") ? "same-origin" : "cross-site", ...(cookie && { Cookie: cookie }) } });
const where = (response: Response) => response.headers.get("Location")?.replace("http://localhost:3000", "");
beforeEach(() => Object.values(auth).forEach((f) => f.mockReset()));

it("sends an email and remembers the address in a private cookie", async () => {
  auth.signInWithOtp.mockResolvedValue({ error: null });
  const response = await email(post("/auth/email", { email: "Ana@example.test" }));
  expect(where(response)).toBe("/auth/confirm");
  expect(response.headers.get("Set-Cookie")).toMatch(/growth-garden-email=ana%40example\.test.*HttpOnly/i);
});
it("refuses other sites and bad addresses without sending anything", async () => {
  expect(where(await email(post("/auth/email", { email: "ana@example.test" }, "https://evil.test")))).toContain("problem");
  expect(where(await email(post("/auth/email", { email: "nope" })))).toBe("/?problem=address");
  expect(where(await start(post("/auth/start", {}, "https://evil.test")))).toContain("problem");
  expect(where(await verify(post("/auth/verify", { token_hash: "a".repeat(40) }, "https://evil.test")))).toContain("problem");
  for (const call of Object.values(auth)) expect(call).not.toHaveBeenCalled();
});
it("signs in with a link, or with a code for the remembered address", async () => {
  auth.verifyOtp.mockResolvedValue({ data: { session: {} }, error: null });
  expect(where(await verify(post("/auth/verify", { token_hash: "a".repeat(40) })))).toBe("/garden");
  expect(where(await verify(post("/auth/verify", { code: "123456" }, undefined, "growth-garden-email=ana%40example.test")))).toBe("/garden");
  expect(auth.verifyOtp).toHaveBeenLastCalledWith({ type: "email", email: "ana@example.test", token: "123456" });
});
it("needs the remembered address for a code, and explains failures", async () => {
  expect(where(await verify(post("/auth/verify", { code: "123456" })))).toBe("/auth/confirm?problem=code");
  expect(auth.verifyOtp).not.toHaveBeenCalled();
  auth.verifyOtp.mockResolvedValue({ data: { session: null }, error: { message: "PRIVATE" } });
  expect(where(await verify(post("/auth/verify", { token_hash: "a".repeat(40) })))).toBe("/?problem=link");
});
it("only redirects to the configured sign-in service", async () => {
  auth.signInWithOAuth.mockResolvedValue({ data: { url: "https://evil.test/authorize" }, error: null });
  expect(where(await start(post("/auth/start", {})))).toBe("/?problem=google");
  auth.signInWithOAuth.mockResolvedValue({ data: { url: "http://127.0.0.1:57321/auth/v1/authorize" }, error: null });
  expect(where(await start(post("/auth/start", {})))).toContain("/auth/v1/authorize");
});
it("turns a bad Google return into a retry", async () => {
  expect(where(await callback(new NextRequest("http://localhost:3000/auth/callback?error=access_denied")))).toBe("/?problem=google");
  expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
});
it("keeps signed-out visitors out of private pages", async () => {
  for (const path of ["/garden", "/journal", "/you"]) expect(where(await proxy(new NextRequest(`http://localhost:3000${path}`)))).toBe("/");
  expect(where(await proxy(new NextRequest("http://localhost:3000/")))).toBeUndefined();
});
