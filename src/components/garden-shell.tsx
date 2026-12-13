"use client";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { loadGarden } from "@/lib/garden/actions";
import { gardenOrder, type GardenState } from "@/lib/garden/model";
import type { SkyTheme } from "@/lib/world/sky-theme";
import { Nav } from "./nav";
import { Sky } from "./sky";
import { GardenWorld, type WorldStatus } from "./world/garden-world";

type Garden = {
  state: GardenState | null;
  setState: Dispatch<SetStateAction<GardenState | null>>;
  refresh: () => Promise<void>;
  /** "off" before there is a garden to paint. */
  world: WorldStatus | "off";
  /** The plant the camera glides to, and what a tap on a flower does: set by the garden page. */
  setFocus: (id: string | null) => void;
  setOnOpen: (open: ((id: string) => void) | null) => void;
};
const GardenContext = createContext<Garden | null>(null);
export function useGarden() {
  const garden = useContext(GardenContext);
  if (!garden) throw new Error("useGarden needs the garden shell");
  return garden;
}

/**
 * Every signed-in page sits on the lake. The painted garden stays loaded from
 * page to page: the garden page can be touched; behind the journal and You it
 * holds still under the glass.
 */
export function GardenShell({ initial, sky, children }: { initial: GardenState | null; sky: SkyTheme; children: ReactNode }) {
  const [state, setState] = useState(initial);
  // A server refresh (e.g. the first visit making the garden) brings new data.
  const [seen, setSeen] = useState(initial);
  if (initial !== seen) { setSeen(initial); setState(initial); }

  const refresh = useCallback(async () => {
    const result = await loadGarden().catch(() => null);
    if (result?.ok && result.data) setState(result.data);
  }, []);
  // Another device may have written, and the day turns at 4 a.m.
  const rollover = state?.next_rollover_at;
  useEffect(() => {
    if (!rollover) return;
    const visible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", visible);
    const timer = setTimeout(visible, Math.min(Math.max(Date.parse(rollover) - Date.now() + 2000, 60_000), 2 ** 31 - 1));
    return () => { document.removeEventListener("visibilitychange", visible); clearTimeout(timer); };
  }, [refresh, rollover]);

  const [status, setStatus] = useState<WorldStatus>("loading");
  const [focus, setFocus] = useState<string | null>(null);
  const onOpenRef = useRef<((id: string) => void) | null>(null);
  const setOnOpen = useCallback((open: ((id: string) => void) | null) => { onOpenRef.current = open; }, []);
  const onOpen = useCallback((id: string) => onOpenRef.current?.(id), []);
  const onGarden = usePathname() === "/garden";

  const value = useMemo<Garden>(() => ({ state, setState, refresh, world: state ? status : "off", setFocus, setOnOpen }), [state, refresh, status, setOnOpen]);
  const newest = state ? gardenOrder(state.plants)[0]?.id : undefined;
  return (
    <GardenContext.Provider value={value}>
      <Sky initial={sky} timeZone={state?.garden.time_zone} className={`app${onGarden ? " on-garden" : " over-garden"}`}>
        <div className="backdrop">
          {state && (
            <GardenWorld
              plants={state.plants}
              timeZone={state.garden.time_zone}
              moods={state.moods}
              homeId={newest}
              focusId={onGarden ? focus : null}
              onOpen={onOpen}
              onStatus={setStatus}
              paused={!onGarden}
            />
          )}
        </div>
        {children}
        <Nav />
      </Sky>
    </GardenContext.Provider>
  );
}
