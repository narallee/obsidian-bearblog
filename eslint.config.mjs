import { defineConfig } from "eslint/config";
import obsidian from "eslint-plugin-obsidianmd";
import globals from "globals";

export default defineConfig(
  {
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  ...obsidian.configs.recommended,
);
