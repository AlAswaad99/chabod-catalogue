import { describe, expect, it } from "vitest";
import { makeRoomPlan, shiftPlan, type NumberedSong } from "./renumber";

const catalogue: NumberedSong[] = Array.from({ length: 28 }, (_, i) => ({ id: `id-${i + 1}`, number: i + 1, title: `Song ${i + 1}` }));
const pairs = (plan: { moves: { from: number; to: number }[] }) => plan.moves.map((m) => [m.from, m.to]);

describe("makeRoomPlan", () => {
  it("making room for 3 at No. 21 moves 21–28 to 24–31", () => {
    const plan = makeRoomPlan(catalogue, 21, 3);
    expect(plan.problem).toBeNull();
    expect([plan.from, plan.to, plan.delta]).toEqual([21, 28, 3]);
    expect(pairs(plan)).toEqual([21, 22, 23, 24, 25, 26, 27, 28].map((n) => [n, n + 3]));
  });

  it("says when there's room already", () => {
    expect(makeRoomPlan(catalogue, 40, 2).problem).toBe("Nothing is numbered 40 or higher, so there's room already.");
  });
});

describe("shiftPlan", () => {
  it("closes a gap by moving down", () => {
    const withGap = catalogue.filter((s) => s.number !== 5);
    const plan = shiftPlan(withGap, 6, 28, -1);
    expect(plan.problem).toBeNull();
    expect(pairs(plan)[0]).toEqual([6, 5]);
    expect(pairs(plan).at(-1)).toEqual([28, 27]);
  });

  it("allows targets inside the range being moved", () => {
    expect(shiftPlan(catalogue, 24, 28, 1).problem).toBeNull();
  });

  it("refuses a target held by a song outside the range, naming it", () => {
    expect(shiftPlan(catalogue, 21, 25, 2).problem).toBe(
      "No. 26 is already used by “Song 26”, which isn't in the range being moved. Move it first, or choose a different range.",
    );
  });

  it("names the lowest clashing number", () => {
    expect(shiftPlan(catalogue, 1, 3, 10).problem).toMatch(/^No\. 11 /);
  });

  it("checks the range and the distance", () => {
    expect(shiftPlan(catalogue, 0, 5, 1).problem).toMatch(/^Pick a range/);
    expect(shiftPlan(catalogue, 9, 5, 1).problem).toMatch(/^Pick a range/);
    expect(shiftPlan(catalogue, 1, 5, 0).problem).toBe("Choose how far to move them.");
    expect(shiftPlan(catalogue, 1, 5, -1).problem).toMatch(/^The moved numbers must stay/);
    expect(shiftPlan(catalogue, 9990, 9999, 1).problem).toMatch(/^The moved numbers must stay/);
  });
});
