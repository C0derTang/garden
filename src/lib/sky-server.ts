import "server-only";
import { cookies } from "next/headers";
import { skyTheme } from "@/lib/world/sky-theme";

const valid = (zone: string | undefined) => {
  if (!zone) return false;
  try { new Intl.DateTimeFormat("en", { timeZone: zone }); return true; } catch { return false; }
};

/** The sky for a page: the garden's time zone, else the one the browser told us last time, else UTC. */
export async function serverSky(timeZone?: string) {
  const remembered = (await cookies()).get("tz")?.value;
  const zone = valid(timeZone) ? timeZone! : valid(remembered) ? remembered! : "UTC";
  return { zone, theme: skyTheme(new Date(), zone) };
}
