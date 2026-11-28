import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        // Preserve side-effect execution order while splitting large shared dependencies.
        strictExecutionOrder: true,
        codeSplitting: {
          groups: [
            {
              name: "vendor",
              test: /node_modules[\\/]/,
              minSize: 30000,
              maxSize: 240000,
              priority: 10,
            },
          ],
        },
      },
    },
  },
});
