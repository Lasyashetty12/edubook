import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    // Embed small images (the logo, about 10 kB) in the code instead of loading them separately.
    assetsInlineLimit: 12 * 1024,
  },
});
