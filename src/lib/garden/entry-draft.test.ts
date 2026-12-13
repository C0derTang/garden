import { describe, expect, it } from "vitest";
import { draftHasContent, draftValid, entryPayload } from "./entry-draft";

describe("entry drafts", () => {
  it("accepts a cactus with no fields", () => {
    expect(draftValid("cactus", {})).toBe(true);
    expect(entryPayload("cactus", { text: "ignored" })).toEqual({});
  });
  it("needs real text within the limit", () => {
    for (const type of ["rose", "marigold", "snapdragon", "moonflower", "dandelion", "forget-me-not", "peony"]) {
      expect(draftValid(type, { text: "  " })).toBe(false);
      expect(draftValid(type, { text: "x".repeat(10000) })).toBe(true);
      expect(draftValid(type, { text: "x".repeat(10001) })).toBe(false);
      expect(entryPayload(type, { text: " A note ", extra: "no" })).toEqual({ text: "A note" });
    }
  });
  it("ties a daisy answer to its question", () => {
    expect(draftValid("daisy", { text: "Yes" })).toBe(false);
    expect(entryPayload("daisy", { text: "Yes", question: "Why?" })).toEqual({ text: "Yes", question: "Why?" });
  });
  it("needs a song title, artist and https link", () => {
    const song = { title: "Song", artist: "Artist", url: "https://music.example.com/t/1" };
    expect(draftValid("tulip", song)).toBe(true);
    expect(draftValid("tulip", { ...song, url: "http://music.example.com/t/1" })).toBe(false);
    expect(draftValid("tulip", { ...song, title: "x".repeat(201) })).toBe(false);
    expect(entryPayload("tulip", { ...song, note: "x", text: " " })).toEqual(song);
  });
  it("sends only a valid mood, ignoring a blank note", () => {
    expect(draftValid("hydrangea", { mood: "other" })).toBe(false);
    expect(draftValid("hydrangea", { mood: "calm", note: " " })).toBe(true);
    expect(entryPayload("hydrangea", { mood: "calm", mood2: "low", note: " Nice " })).toEqual({ mood: "calm", mood2: "low", note: "Nice" });
  });
  it("needs a finished upload for photos and voice", () => {
    expect(draftValid("sunflower", { text: "caption" })).toBe(false);
    expect(entryPayload("bluebell", { path: "u/f.m4a", text: "" })).toEqual({ path: "u/f.m4a" });
  });
  it("knows when a draft holds anything worth keeping", () => {
    expect(draftHasContent({ question: "Why?", text: " " })).toBe(false);
    expect(draftHasContent({ text: "a" })).toBe(true);
  });
});
