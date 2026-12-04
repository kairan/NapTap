import type { MetadataRoute } from "next";
import { THEME_COLOR } from "./theme-color";

// What a phone needs to put NapTap on its home screen and open it without the browser's bars.
// The icons in public/ are the moon of icon.svg on the theme colour: full-bleed, since Android and
// iOS cut their own corners, and a maskable one with the moon inside the safe zone.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "NapTap",
    short_name: "NapTap",
    description: "Track sleep, feeds, medicine, and more for one baby.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: THEME_COLOR,
    theme_color: THEME_COLOR,
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
