import type { Metadata } from "next";
import { FirstVisit } from "@/components/first-visit";
import { GardenClient } from "@/components/garden-client";
import { pageGarden, spotifyReady } from "@/lib/garden/load";

export const metadata: Metadata = { title: "Your garden" };
export default async function GardenPage() {
  const state = await pageGarden();
  return state ? <GardenClient initial={state} spotify={spotifyReady()} /> : <FirstVisit />;
}
