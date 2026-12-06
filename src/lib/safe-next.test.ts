import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-next";

describe("safeNext", () => {
  it("keeps same-site paths with their query", () => {
    expect(safeNext("/songs/abc?list=x&i=1")).toBe("/songs/abc?list=x&i=1");
  });

  it("refuses other sites and empty values", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "", null, undefined]) {
      expect(safeNext(bad)).toBeNull();
    }
  });
});
