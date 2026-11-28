import type { MetadataRoute } from "next";

// Lets members "Add to Home Screen" / install the catalogue as an app that
// opens full-screen on the song list.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Chabod Choir Catalogue",
    short_name: "Chabod",
    description: "Song lyrics for Chabod Choir, available even without a connection.",
    start_url: "/catalogue",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0f1a16",
    theme_color: "#0f1a16",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
