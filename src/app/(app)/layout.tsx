import type { ReactNode } from "react";
import { GardenShell } from "@/components/garden-shell";
import { requireUser } from "@/lib/auth/server";
import { pageGarden } from "@/lib/garden/load";
import { serverSky } from "@/lib/sky-server";

export const dynamic = "force-dynamic";
export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireUser();
  const state = await pageGarden();
  const { theme } = await serverSky(state?.garden.time_zone);
  return <GardenShell initial={state} sky={theme}>{children}</GardenShell>;
}
