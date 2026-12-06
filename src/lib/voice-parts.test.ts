import { describe, expect, it } from "vitest";
import { defaultRecordingIndex, partLabels, sortByPart } from "./voice-parts";

describe("defaultRecordingIndex", () => {
  it("plays the member's part first", () => {
    expect(defaultRecordingIndex(["full", "alto"], "alto")).toBe(1);
  });

  it("falls back to Full, then the first recording", () => {
    expect(defaultRecordingIndex(["tenor", "full"], "alto")).toBe(1);
    expect(defaultRecordingIndex(["tenor", "bass"], null)).toBe(0);
  });
});

describe("partLabels", () => {
  it("numbers a part only when it has more than one recording", () => {
    expect(partLabels(["full", "alto", "alto", "weird"])).toEqual(["Full", "Alto 1", "Alto 2", "Other"]);
  });
});

describe("sortByPart", () => {
  it("orders by part, keeping upload order within a part", () => {
    const rs = [
      { id: "b", part: "bass" },
      { id: "f", part: "full" },
      { id: "a1", part: "alto" },
      { id: "a2", part: "alto" },
    ];
    expect(sortByPart(rs).map((r) => r.id)).toEqual(["f", "a1", "a2", "b"]);
  });
});
