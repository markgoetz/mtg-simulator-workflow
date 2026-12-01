import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Claude Code worktrees in .claude/ hold other branches' copies of the tests.
    exclude: [...configDefaults.exclude, ".claude/**"],
  },
});
