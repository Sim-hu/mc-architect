import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
  },
  resolve: {
    alias: {
      "#bot": "/src/bot",
      "#llm": "/src/llm",
      "#architect": "/src/architect",
      "#config": "/src/config/index.ts",
      "#types": "/src/types/index.ts",
    },
  },
});
