import { currentUser } from "@/lib/auth/server";
import { searchInput, searchSpotify, SpotifySearchError } from "@/lib/music/spotify-search";

export const runtime = "nodejs";
const json = (body: unknown, status = 200, retryAfter?: number) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store", ...(retryAfter ? { "Retry-After": String(retryAfter) } : {}) } });

export async function GET(request: Request) {
  try {
    if (!(await currentUser())) return json({ error: "unavailable" }, 401);
    const { q, page } = searchInput(new URL(request.url).searchParams);
    return json(await searchSpotify(q, page, request.signal));
  } catch (error) {
    if (!(error instanceof SpotifySearchError)) return json({ error: "unavailable" }, 503);
    const status = error.code === "invalid" ? 400 : error.code === "rate_limited" ? 429 : 503;
    return json({ error: error.code, ...(error.retryAfter ? { retryAfter: error.retryAfter } : {}) }, status, error.retryAfter);
  }
}
