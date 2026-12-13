import { catalog, type FlowerType } from "@/lib/garden/catalog";
import { Flower } from "./flower";

const row: [FlowerType, number, number?][] = [["bluebell", 7], ["rose", 1234], ["cactus", 42], ["daisy", 42], ["dandelion", 3], ["tulip", 42], ["sunflower", 42], ["hydrangea", 99], ["peony", 7], ["snapdragon", 42], ["forget-me-not", 42], ["marigold", 7]];
export function FlowerRow() {
  return <div className="row-of-flowers" aria-hidden="true">{row.map(([type, seed]) => <Flower key={type} type={type} seed={seed} growth={catalog[type].target} target={catalog[type].target} bloomed />)}</div>;
}
