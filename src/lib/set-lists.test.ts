import { describe, expect, it } from "vitest";
import { formatServiceDate, positionInList, splitByDate, alignedExtras, canEditSetList, realignExtras } from "./set-lists";

describe("splitByDate", () => {
  const lists = [
    { id: "a", service_date: "2026-12-01" },
    { id: "b", service_date: "2026-12-14" },
    { id: "c", service_date: null },
    { id: "d", service_date: "2026-12-07" },
    { id: "e", service_date: "2026-11-23" },
  ];

  it("puts today and later first, soonest first, undated last; then past, latest first", () => {
    const { upcoming, past } = splitByDate(lists, "2026-12-07");
    expect(upcoming.map((l) => l.id)).toEqual(["d", "b", "c"]);
    expect(past.map((l) => l.id)).toEqual(["a", "e"]);
  });
});

describe("positionInList", () => {
  const ids = ["s1", "s2", "s3", "s2"];

  it("gives the neighbours of a song", () => {
    expect(positionInList(ids, "s1", null)).toEqual({ index: 0, count: 4, prev: null, next: { id: "s2", index: 1 } });
  });

  it("uses the index from the link for a song that's in the list twice", () => {
    expect(positionInList(ids, "s2", 3)).toEqual({ index: 3, count: 4, prev: { id: "s3", index: 2 }, next: null });
    expect(positionInList(ids, "s2", null)?.index).toBe(1);
  });

  it("ignores an index that points at another song, and a song not in the list", () => {
    expect(positionInList(ids, "s3", 0)?.index).toBe(2);
    expect(positionInList(ids, "zz", null)).toBeNull();
  });
});

describe("formatServiceDate", () => {
  it("names the weekday and leaves out this year", () => {
    expect(formatServiceDate("2026-12-13", "2026-12-07")).toBe("Sunday 13 Dec");
    expect(formatServiceDate("2027-01-03", "2026-12-07")).toBe("Sunday 3 Jan 2027");
    expect(formatServiceDate(null)).toBe("No date");
  });
});

describe("session extras", () => {
  const g = { key: "G", note: "slow" };
  const d = { key: "D", note: "" };
  const none = { key: "", note: "" };

  it("fills in one per song whatever was stored", () => {
    expect(alignedExtras([g, { key: 3 }], 3)).toEqual([g, none, none]);
    expect(alignedExtras(null, 1)).toEqual([none]);
  });

  it("follows songs that are moved, removed or added", () => {
    expect(realignExtras(["a", "b", "c"], [g, d, none], ["c", "a", "x"])).toEqual([none, g, none]);
  });

  it("keeps a repeated song's extras in order", () => {
    expect(realignExtras(["a", "b", "a"], [g, none, d], ["a", "a", "b"])).toEqual([g, d, none]);
  });

  it("lets leaders edit only their own sessions", () => {
    const me = { role: "leader", id: "me" };
    expect(canEditSetList(me, { kind: "worship", created_by: "me" })).toBe(true);
    expect(canEditSetList(me, { kind: "worship", created_by: "other" })).toBe(false);
    expect(canEditSetList(me, { kind: "choir", created_by: "me" })).toBe(false);
    expect(canEditSetList({ role: "admin", id: "a" }, { kind: "choir", created_by: null })).toBe(true);
  });
});
