import type { Metadata } from "next";
import { FirstVisit } from "@/components/first-visit";
import { JournalClient } from "@/components/journal-client";
import { loadEntries } from "@/lib/garden/actions";
import { pageGarden, spotifyReady } from "@/lib/garden/load";

export const metadata: Metadata = { title: "Journal" };
export default async function JournalPage() {
  const [state, page] = await Promise.all([pageGarden(), loadEntries({})]);
  if (!state) return <FirstVisit />;
  if (!page.ok) throw new Error("Journal unavailable");
  return <main id="main" className="page"><JournalClient initial={page.data} today={state.garden_day} timeZone={state.garden.time_zone} spotify={spotifyReady()} /></main>;
}
