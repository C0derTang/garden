import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Garden, a growth journal",
    short_name: "Garden",
    start_url: "/garden",
    display: "standalone",
    background_color: "#f5faf0",
    theme_color: "#bfe3f5",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
