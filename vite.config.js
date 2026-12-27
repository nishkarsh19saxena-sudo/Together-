
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: "/Together-/",

  plugins: [
    react(),

    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.js",
      registerType: "autoUpdate",

      manifest: {
        name: "Together",
        short_name: "Together",
        description: "See when your person is available.",
        theme_color: "#111827",
        background_color: "#0b1020",
        display: "standalone",
        start_url: "/Together-/",
        scope: "/Together-/",

        icons: [
          {
            src: "/Together-/icon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable"
          }
        ]
      }
    })
  ]
});
