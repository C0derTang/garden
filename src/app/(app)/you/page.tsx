import type { Metadata } from "next";
import { FirstVisit } from "@/components/first-visit";
import { Account, GardenSettings, Sharing } from "@/components/you-client";
import { getAuthConfig } from "@/lib/auth/config";
import { requireUser } from "@/lib/auth/server";
import { badges } from "@/lib/garden/badges";
import { pageGarden } from "@/lib/garden/load";

export const metadata: Metadata = { title: "You" };
export default async function YouPage() {
  const [user, state] = await Promise.all([requireUser(), pageGarden()]);
  if (!state) return <FirstVisit />;
  const stats: [string, number][] = [["days running", state.current_streak], ["longest run", state.longest_streak], ["days written", state.days_written], ["entries", state.entry_count]];
  const all = badges(state);
  return (
    <main id="main" className="page">
      <h1>You</h1>
      <dl className="stats">{stats.map(([label, value]) => <div key={label}><dt className="soft">{label}</dt><dd>{value.toLocaleString("en")}</dd></div>)}</dl>
      <section className="block" aria-labelledby="badges">
        <h2 id="badges">Badges</h2>
        <ul className="badges">
          {all.map((b) => (
            <li key={b.id} className={`badge${b.earned ? " earned" : ""}`}>
              <h3>{b.name}</h3><span>{b.earned ? "Earned" : `${b.progress} of ${b.target}`}</span>
              <p className="soft small">{b.how}</p>
              <progress value={b.progress} max={b.target} aria-label={`${b.name} progress`} />
            </li>
          ))}
        </ul>
      </section>
      <Sharing initial={state.garden.share_token} origin={getAuthConfig()?.appOrigin ?? ""} />
      <GardenSettings garden={state.garden} />
      <Account email={user.email} />
    </main>
  );
}
