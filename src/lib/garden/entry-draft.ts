/**
 * Entry drafts: whether a draft is ready to save and the exact payload sent.
 * Pure. journal.validate_payload checks everything again.
 */
import { parseSongLink } from "@/lib/music/song-link";
import { moodPick } from "./moods";

export const ENTRY_TEXT_LIMIT = 10000;
export const SONG_FIELD_LIMIT = 200;
export type Draft = Record<string, string>;

export const characters = (value: string | undefined) => Array.from(value ?? "").length;

/** Trimmed text of 1..max characters. */
export function textValid(value: string | undefined, max: number) {
  return !!value?.trim() && characters(value.trim()) <= max;
}
const optionalText = (value: string | undefined) => characters(value?.trim()) <= ENTRY_TEXT_LIMIT;

export function draftValid(type: string, draft: Draft): boolean {
  if (type === "cactus") return true;
  if (type === "hydrangea") return moodPick(cleanMood(draft)) !== null;
  if (type === "sunflower" || type === "bluebell") return !!draft.path && optionalText(draft.text);
  if (type === "tulip")
    return (
      textValid(draft.title, SONG_FIELD_LIMIT) &&
      textValid(draft.artist, SONG_FIELD_LIMIT) &&
      parseSongLink(draft.url?.trim() ?? "").kind !== "invalid" &&
      optionalText(draft.text)
    );
  return textValid(draft.text, ENTRY_TEXT_LIMIT) && (type !== "daisy" || !!draft.question);
}

function cleanMood({ mood, mood2, note }: Draft): Draft {
  return { ...(mood && { mood }), ...(mood2 && { mood2 }), ...(note?.trim() && { note: note.trim() }) };
}

/** Only the fields the server accepts for the type. */
export function entryPayload(type: string, draft: Draft): Draft {
  if (type === "cactus") return {};
  if (type === "hydrangea") return cleanMood(draft);
  const text: Draft = draft.text?.trim() ? { text: draft.text.trim() } : {};
  if (type === "sunflower" || type === "bluebell") return { path: draft.path!, ...text };
  if (type === "tulip") return { title: draft.title!.trim(), artist: draft.artist!.trim(), url: draft.url!.trim(), ...text };
  if (type === "daisy") return { question: draft.question!, ...text };
  return text;
}

/** True when the draft holds something the person made. */
export const draftHasContent = ({ question: _question, ...rest }: Draft) => Object.values(rest).some((value) => value.trim().length > 0);
