import { expect, it } from "vitest";
import { clearDrafts, readDraft, saveDraft } from "./drafts";

it("keeps drafts apart by person and kind, and clears them all at sign-out", () => {
  saveDraft("a", "rose", { text: "mine" });
  saveDraft("b", "rose", { text: "theirs" });
  localStorage.setItem("other", "kept");
  expect(readDraft("a", "rose")).toEqual({ text: "mine" });
  expect(readDraft("a", "tulip")).toEqual({});
  saveDraft("a", "rose", { text: " " });
  expect(readDraft("a", "rose")).toEqual({});
  clearDrafts();
  expect(readDraft("b", "rose")).toEqual({});
  expect(localStorage.getItem("other")).toBe("kept");
});
it("ignores damaged storage", () => {
  localStorage.setItem("garden:draft:a:rose", "{oops");
  expect(readDraft("a", "rose")).toEqual({});
  localStorage.setItem("garden:draft:a:rose", '{"text":1,"note":"ok"}');
  expect(readDraft("a", "rose")).toEqual({ note: "ok" });
});
