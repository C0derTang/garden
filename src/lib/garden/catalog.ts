/** The thirteen kinds of entry and the flower each one grows. Growth targets match journal.flower_types. */
export const flowerTypes = [
  "rose", "marigold", "snapdragon", "daisy", "hydrangea", "sunflower", "bluebell",
  "tulip", "cactus", "forget-me-not", "dandelion", "peony", "moonflower",
] as const;
export type FlowerType = (typeof flowerTypes)[number];
export const isFlowerType = (v: unknown): v is FlowerType => typeof v === "string" && (flowerTypes as readonly string[]).includes(v);

export type CatalogItem = {
  name: string;
  plural: string;
  /** What you write, as it appears in the picker. */
  entry: string;
  /** The question above the form. */
  ask: string;
  placeholder: string;
  target: number;
};

export const catalog: Record<FlowerType, CatalogItem> = {
  rose: { name: "Rose", plural: "roses", entry: "A note about today", ask: "What happened today?", placeholder: "Start anywhere", target: 5 },
  marigold: { name: "Marigold", plural: "marigolds", entry: "Something you’re grateful for", ask: "What are you grateful for?", placeholder: "A person, a moment, a small comfort", target: 5 },
  snapdragon: { name: "Snapdragon", plural: "snapdragons", entry: "An honest check-in", ask: "How are you, really?", placeholder: "No one else will read this", target: 5 },
  daisy: { name: "Daisy", plural: "daisies", entry: "Today’s question", ask: "", placeholder: "Your answer", target: 7 },
  hydrangea: { name: "Hydrangea", plural: "hydrangeas", entry: "A mood", ask: "What color is today?", placeholder: "", target: 7 },
  sunflower: { name: "Sunflower", plural: "sunflowers", entry: "A photo", ask: "What did you see?", placeholder: "Add a caption (optional)", target: 7 },
  bluebell: { name: "Bluebell", plural: "bluebells", entry: "A voice memo", ask: "Say it out loud", placeholder: "Add a note (optional)", target: 7 },
  tulip: { name: "Tulip", plural: "tulips", entry: "A song", ask: "What are you listening to?", placeholder: "Why this one? (optional)", target: 7 },
  cactus: { name: "Cactus", plural: "cacti", entry: "I showed up", ask: "Some days, showing up is the whole entry.", placeholder: "", target: 10 },
  "forget-me-not": { name: "Forget-me-not", plural: "forget-me-nots", entry: "A memory to keep", ask: "What do you want to remember?", placeholder: "Who was there, how it felt", target: 10 },
  dandelion: { name: "Dandelion", plural: "dandelions", entry: "Progress on an intention", ask: "What moved you closer?", placeholder: "One step, however small", target: 5 },
  peony: { name: "Peony", plural: "peonies", entry: "A goal, in four steps", ask: "", placeholder: "", target: 4 },
  moonflower: { name: "Moonflower", plural: "moonflowers", entry: "A late-night thought", ask: "What’s keeping you up?", placeholder: "Let it out, then sleep", target: 5 },
};

export const peonySteps = [
  { name: "Name it", ask: "What do you want to do?", placeholder: "One goal you could finish" },
  { name: "Plan it", ask: "What’s the first step, and when?", placeholder: "Small enough to start this week" },
  { name: "Do it", ask: "How did it go?", placeholder: "What you did, and what got in the way" },
  { name: "Reflect", ask: "What did you learn?", placeholder: "What you’d tell yourself at the start" },
] as const;
