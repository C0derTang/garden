import type { Metadata } from "next";
import { createClient } from "@supabase/supabase-js";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SharedWorld } from "@/components/shared-world";
import { Sky } from "@/components/sky";
import { serverSky } from "@/lib/sky-server";
import { getAuthConfig } from "@/lib/auth/config";
import { parseShared } from "@/lib/garden/model";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "A shared garden", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** What a visitor with the link sees: the flowers and the garden's name, nothing written. */
export default async function SharedGardenPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const config = getAuthConfig();
  if (!config || !/^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(token)) notFound();
  const client = createClient(config.supabaseUrl, config.supabasePublishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.schema("journal").rpc("shared_garden", { p_token: token });
  if (error) throw new Error("Garden unavailable");
  const garden = parseShared(data);
  if (!garden) notFound();
  const heading = <><h1>{garden.name}</h1><p>{garden.plants.length === 1 ? "1 plant" : `${garden.plants.length} plants`}. <Link href="/" style={{ color: "inherit" }}>Grow your own</Link></p></>;
  return (
    <Sky initial={(await serverSky()).theme} className="lake-page">
      <main id="main">
        <SharedWorld garden={garden} heading={heading} />
      </main>
    </Sky>
  );
}
