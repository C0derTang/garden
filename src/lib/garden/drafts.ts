/** Unfinished entries stay on this device, per person and kind, until saved or signed out. */
import type { Draft } from "./entry-draft";
const PREFIX = "garden:draft:";
const key = (user: string, type: string) => `${PREFIX}${user}:${type}`;

export function readDraft(user: string, type: string): Draft {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key(user, type)) ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter((e): e is [string, string] => typeof e[1] === "string"));
  } catch {
    return {};
  }
}
export function saveDraft(user: string, type: string, draft: Draft | null) {
  try {
    if (draft && Object.values(draft).some((v) => v.trim())) localStorage.setItem(key(user, type), JSON.stringify(draft));
    else localStorage.removeItem(key(user, type));
  } catch {
    /* Private browsing may refuse storage; the open form still holds the words. */
  }
}
export function clearDrafts() {
  try {
    for (const name of Object.keys(localStorage)) if (name.startsWith(PREFIX)) localStorage.removeItem(name);
  } catch {
    /* Nothing was stored. */
  }
}
