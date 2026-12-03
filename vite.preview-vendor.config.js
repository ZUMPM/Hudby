import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: false,
    lib: {
      entry: resolve(process.cwd(), "src/lib/previewReactVendor.js"),
      formats: ["es"],
      fileName: "preview-react-vendor",
    },
  },
});
