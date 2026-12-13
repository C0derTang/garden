import "server-only";
import { cache } from "react";
import { loadGarden } from "./actions";

/** The garden for a page, or null on a first visit. Failures go to the error page. Loaded once per request, layout and page alike. */
export const pageGarden = cache(async () => {
  const result = await loadGarden();
  if (!result.ok) throw new Error("Garden unavailable");
  return result.data;
});
export const spotifyReady = () => !!process.env.SPOTIFY_CLIENT_ID && !!process.env.SPOTIFY_CLIENT_SECRET;
