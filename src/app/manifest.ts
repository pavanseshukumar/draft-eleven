import type { MetadataRoute } from "next";

/** Lets phones and computers install the site as an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Gully Club",
    short_name: "Gully Club",
    description: "Cricket games to play with friends, on one phone or a phone each.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#dcebfa",
    theme_color: "#dcebfa",
    categories: ["games", "sports"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
