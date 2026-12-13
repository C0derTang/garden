"use client";
import { useRef, useState, type FormEvent } from "react";
import { deleteAccount, setSharing, updateGarden } from "@/lib/garden/actions";
import { clearDrafts } from "@/lib/garden/drafts";
import type { GardenState } from "@/lib/garden/model";

const offline = { ok: false as const, error: "That didn’t go through. Check your connection and try again." };

export function GardenSettings({ garden }: { garden: GardenState["garden"] }) {
  const [name, setName] = useState(garden.name);
  const [zone, setZone] = useState(garden.time_zone);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [zones] = useState(() => [...new Set([garden.time_zone, "UTC", ...Intl.supportedValuesOf("timeZone")])].sort());
  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await updateGarden(name, zone).catch(() => offline);
    setBusy(false);
    setMessage(result.ok ? { ok: true, text: "Saved." } : { ok: false, text: result.error });
  }
  return (
    <form className="block" onSubmit={save}>
      <h2>Your garden</h2>
      <label className="field">Name<input className="input" value={name} maxLength={60} required onChange={(e) => setName(e.target.value)} /></label>
      <div className="stack tight"><label className="field">Time zone
        <select className="input" aria-describedby="zone-note" value={zone} onChange={(e) => setZone(e.target.value)} suppressHydrationWarning>{zones.map((z) => <option key={z} value={z}>{z.replaceAll("_", " ")}</option>)}</select>
      </label>
        <p id="zone-note" className="small soft">Your day turns over at 4 a.m. here.</p></div>
      <div className="row"><button className="btn" disabled={busy || !name.trim()}>{busy ? "Saving…" : "Save"}</button><p role="status" className={message?.ok === false ? "error" : ""}>{message?.text}</p></div>
    </form>
  );
}

export function Sharing({ initial, origin }: { initial: string | null; origin: string }) {
  const [token, setToken] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const field = useRef<HTMLInputElement>(null);
  async function toggle() {
    setBusy(true);
    const result = await setSharing(!token).catch(() => offline);
    setBusy(false);
    if (result.ok) { setToken(result.data); setNote(""); } else setNote(result.error);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(field.current!.value);
      setNote("Link copied.");
    } catch {
      field.current?.select();
      setNote("Press copy to take the selected link.");
    }
  }
  return (
    <section className="block" aria-labelledby="sharing">
      <h2 id="sharing">Share your garden</h2>
      <p>{token ? "Anyone with this link can see your flowers and your garden’s name. They can’t see anything you wrote." : "Make a link that shows your flowers and your garden’s name. Your entries, moods and dates stay private."}</p>
      {token && <label className="field"><span className="sr">Share link</span><input ref={field} className="input" readOnly value={`${origin}/g/${token}`} onFocus={(e) => e.target.select()} /></label>}
      <div className="row">
        {token && <button type="button" className="btn" onClick={() => void copy()}>Copy link</button>}
        <button type="button" className={token ? "btn quiet" : "btn"} disabled={busy} onClick={() => void toggle()}>{token ? "Turn off link" : "Make a link"}</button>
      </div>
      <p role="status" className="small">{note || (token && "Turning it off breaks this link for good. A new one will be different.")}</p>
    </section>
  );
}

export function Account({ email }: { email: string }) {
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signOut = useRef<HTMLFormElement>(null);
  async function remove(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await deleteAccount().catch(() => offline);
    if (result.ok) { clearDrafts(); signOut.current?.submit(); } else { setBusy(false); setError(result.error); }
  }
  return (
    <section className="block" aria-labelledby="account">
      <h2 id="account">Account</h2>
      <p>Signed in as {email}</p>
      <form ref={signOut} action="/auth/sign-out" method="post" onSubmit={clearDrafts}><button className="btn quiet">Sign out</button></form>
      {confirming ? (
        <form className="stack tight" onSubmit={remove}>
          <p>This deletes your garden and every entry, photo and voice memo. It can’t be undone.</p>
          <label className="field">Type “delete” to confirm<input className="input" value={typed} autoCapitalize="none" autoComplete="off" onChange={(e) => setTyped(e.target.value)} /></label>
          <div className="row"><button className="btn danger" disabled={busy || typed.trim().toLowerCase() !== "delete"}>{busy ? "Deleting…" : "Delete everything"}</button><button type="button" className="btn quiet" disabled={busy} onClick={() => setConfirming(false)}>Keep my garden</button></div>
          {error && <p className="error" role="alert">{error}</p>}
        </form>
      ) : <div><button type="button" className="btn plain" style={{ color: "var(--danger)", paddingInline: 0 }} onClick={() => setConfirming(true)}>Delete my account</button></div>}
    </section>
  );
}
