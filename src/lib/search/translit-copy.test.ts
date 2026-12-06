import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The Telegram bot searches with a copy of translit.ts; edit both together.
describe("bot copy of translit.ts", () => {
  it("matches the app's file", () => {
    const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
    const app = read("./translit.ts");
    const bot = read("../../../supabase/functions/_shared/translit.ts").split("\n").slice(1).join("\n");
    expect(bot).toBe(app);
  });
});
