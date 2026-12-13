/**
 * The interface's colours, taken from the painted sky: the sky over the lake
 * right now, where the gardener lives. Night turns the glass dark and moonlit;
 * day, dawn and dusk keep it light and take the sky's warmth.
 */

import { worldLightingFor, type Rgb } from "./sky-palette";
import { skyClock, skyStateAt } from "./solar";

export type SkyMode = "night" | "day";

export interface SkyTheme {
  readonly mode: SkyMode;
  /** sRGB hex. */
  readonly zenith: string;
  readonly horizon: string;
  /** The key light: sun, low sun or moon. */
  readonly light: string;
}

function hex(color: Rgb): string {
  return `#${color
    .map((linear) => {
      const c = Math.min(1, Math.max(0, linear));
      const srgb = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
      return Math.round(srgb * 255).toString(16).padStart(2, "0");
    })
    .join("")}`;
}

/** Where the glass turns dark: once the sky is a third of the way to full night. */
const NIGHT_FROM = 0.35;

export function skyTheme(now: Date, timeZone: string): SkyTheme {
  const lighting = worldLightingFor(skyStateAt(skyClock(now, timeZone)));
  return {
    mode: lighting.night >= NIGHT_FROM ? "night" : "day",
    zenith: hex(lighting.zenith),
    horizon: hex(lighting.horizon),
    light: hex(lighting.lightColor),
  };
}

/** The theme as CSS custom properties. */
export function skyThemeStyle(theme: SkyTheme): Record<string, string> {
  return { "--sky-zenith": theme.zenith, "--sky-horizon": theme.horizon, "--sky-light": theme.light };
}
