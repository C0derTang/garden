import { describe, expect, it } from "vitest";
import { skyTheme, skyThemeStyle } from "./sky-theme";

describe("skyTheme", () => {
  const noonInLA = new Date("2026-06-21T19:00:00Z");
  it("is light by day and dark by night, where the gardener lives", () => {
    expect(skyTheme(noonInLA, "America/Los_Angeles").mode).toBe("day");
    expect(skyTheme(noonInLA, "Asia/Tokyo").mode).toBe("night");
  });
  it("takes the painted sky's colours", () => {
    const night = skyTheme(noonInLA, "Asia/Tokyo");
    const day = skyTheme(noonInLA, "America/Los_Angeles");
    for (const t of [night, day]) for (const c of [t.zenith, t.horizon, t.light]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    const brightness = (c: string) => [1, 3, 5].reduce((sum, i) => sum + Number.parseInt(c.slice(i, i + 2), 16), 0);
    expect(brightness(night.zenith)).toBeLessThan(brightness(day.zenith));
    expect(skyThemeStyle(day)["--sky-zenith"]).toBe(day.zenith);
  });
});
