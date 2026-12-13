"use server";
import { currentUser } from "@/lib/auth/server";
import { isFlowerType } from "./catalog";
import type { Entry, GardenState, Plant, Result, Written } from "./model";

const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const PAGE = 20;
type Db = NonNullable<Awaited<ReturnType<typeof currentUser>>>["db"];

/** Runs one database call. Only messages our own functions raise for people are shown. */
async function call<T>(run: (db: Db) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>): Promise<Result<T>> {
  try {
    const user = await currentUser();
    if (!user) return { ok: false, error: "You’re signed out. Sign in again; your draft is kept on this device." };
    const { data, error } = await run(user.db);
    if (!error) return { ok: true, data: data as T };
    if (error.code === "22023") return { ok: false, error: error.message };
    console.error("journal call failed", error.code);
  } catch {
    /* Handled below. */
  }
  return { ok: false, error: "That didn’t go through. Check your connection and try again." };
}

export async function loadGarden() {
  return call<GardenState | null>((db) => db.rpc("garden_state"));
}
export async function openGarden(timeZone: string) {
  return call<unknown>((db) => db.rpc("ensure_garden", { p_time_zone: String(timeZone) }));
}
export async function writeEntry(input: { requestId: string; type: string; payload: Record<string, string>; intention?: string }) {
  if (!isFlowerType(input.type)) return { ok: false, error: "Unknown flower" } as const;
  return call<Written>((db) => db.rpc("write_entry", { p_request_id: input.requestId, p_type: input.type, p_payload: input.payload, p_intention: input.intention ?? null }));
}
export async function updateEntry(id: string, payload: Record<string, string>) {
  return call<Entry>((db) => db.rpc("update_entry", { p_id: id, p_payload: payload }));
}
export async function deleteEntry(id: string): Promise<Result<null>> {
  const result = await call<string | null>((db) => db.rpc("delete_entry", { p_id: id }));
  if (!result.ok) return result;
  if (result.data) {
    // The entry is gone either way; a file left behind goes with the account.
    const user = await currentUser();
    await user?.client.storage.from("journal-media").remove([result.data]);
  }
  return { ok: true, data: null };
}
export async function fulfillDandelion(plantId: string) {
  return call<Plant>((db) => db.rpc("fulfill_dandelion", { p_plant_id: plantId }));
}
export async function updateGarden(name: string, timeZone: string) {
  return call<GardenState["garden"]>((db) => db.rpc("update_garden", { p_name: name, p_time_zone: timeZone }));
}
export async function setSharing(enabled: boolean) {
  return call<string | null>((db) => db.rpc("set_sharing", { p_enabled: enabled }));
}

/** One page of entries, newest first, optionally for one kind or one plant. */
export async function loadEntries(query: { type?: string; plantId?: string; before?: { at: string; id: string } }): Promise<Result<{ entries: Entry[]; more: boolean }>> {
  const result = await call<Entry[]>((db) => {
    let q = db.from("entries").select("id, plant_id, type_key, entry_day, payload, created_at, updated_at").order("created_at", { ascending: false }).order("id", { ascending: false }).limit(PAGE + 1);
    if (isFlowerType(query.type)) q = q.eq("type_key", query.type);
    if (query.plantId && UUID.test(query.plantId)) q = q.eq("plant_id", query.plantId);
    const { at, id } = query.before ?? {};
    if (at && id && UUID.test(id) && /^[\d\-T:.+Z]+$/.test(at)) q = q.or(`created_at.lt."${at}",and(created_at.eq."${at}",id.lt.${id})`);
    return q;
  });
  return result.ok ? { ok: true, data: { entries: result.data.slice(0, PAGE), more: result.data.length > PAGE } } : result;
}

/** Files first, then the journal, then the login where this app may remove it. */
export async function deleteAccount(): Promise<Result<null>> {
  const user = await currentUser();
  if (!user) return { ok: false, error: "You’re signed out." };
  const bucket = user.client.storage.from("journal-media");
  for (let round = 0; round < 200; round += 1) {
    const { data, error } = await bucket.list(user.id, { limit: 100 });
    if (error) return { ok: false, error: "Your files couldn’t be removed, so nothing else was deleted. Try again." };
    if (!data.length) break;
    const removed = await bucket.remove(data.map((file) => `${user.id}/${file.name}`));
    if (removed.error) return { ok: false, error: "Your files couldn’t be removed, so nothing else was deleted. Try again." };
  }
  const result = await call<string>((db) => db.rpc("delete_account"));
  // The caller signs out next, which also covers a login this app may not remove.
  return result.ok ? { ok: true, data: null } : result;
}
