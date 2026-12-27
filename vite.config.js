import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  
  base: "/together/",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg", "firebase-messaging-sw.js"],
      manifest: {
        name: "Together",
        short_name: "Together",
        description: "See when your person is available.",
        theme_color: "#111827",
        background_color: "#0b1020",
        display: "standalone",
        start_url: "/",
        icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }]
      }
    })
  ]

});
