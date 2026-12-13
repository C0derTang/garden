import { notFound } from "next/navigation";
import { Flower } from "@/components/flower";
import { catalog, flowerTypes } from "@/lib/garden/catalog";

/** Every species, stage and a few seeds. Development only. */
export default function FlowerGallery() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <main style={{ background: "#cfe6b4", padding: 12, display: "grid", gap: 6 }}>
      {flowerTypes.map((type) => {
        const target = catalog[type].target;
        const steps = [1, Math.ceil(target / 2), target - 1];
        return (
          <div key={type} style={{ display: "grid", gridTemplateColumns: "repeat(9, 1fr)", borderBottom: "1px solid #0003" }}>
            {steps.map((growth) => <Flower key={growth} type={type} seed={42} growth={growth} target={target} bloomed={false} />)}
            {[42, 7, 1234, 99, 5150].map((seed) => <Flower key={seed} type={type} seed={seed} growth={target} target={target} bloomed />)}
            <Flower type={type} seed={42} growth={target} target={target} bloomed fulfilled={type === "dandelion"} colors={type === "hydrangea" ? ["#e2b84f", "#8b87ab"] : undefined} />
          </div>
        );
      })}
    </main>
  );
}
