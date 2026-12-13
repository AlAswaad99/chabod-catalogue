import { describe, expect, it } from "vitest";
import { canDeleteSong, canEditSong } from "./permissions";
import { songLabel, songNumberText } from "./song-label";

describe("song permissions", () => {
  it("lets leaders edit worship songs only", () => {
    expect(canEditSong("leader", "worship")).toBe(true);
    expect(canEditSong("leader", "choir")).toBe(false);
    expect(canEditSong("member", "worship")).toBe(false);
    expect(canEditSong("admin", "choir")).toBe(true);
  });

  it("lets a leader delete only the worship songs they added", () => {
    const leader = { role: "leader" as const, id: "me" };
    expect(canDeleteSong(leader, { collection: "worship", created_by: "me" })).toBe(true);
    expect(canDeleteSong(leader, { collection: "worship", created_by: "other" })).toBe(false);
    expect(canDeleteSong(leader, { collection: "choir", created_by: "me" })).toBe(false);
    expect(canDeleteSong({ role: "admin", id: "a" }, { collection: "choir", created_by: null })).toBe(true);
    expect(canDeleteSong(null, { collection: "worship", created_by: null })).toBe(false);
  });
});

describe("song labels", () => {
  it("marks worship numbers with W", () => {
    expect([songLabel("choir", 3), songLabel("worship", 3), songNumberText("choir", 22), songNumberText("worship", 3)]).toEqual([
      "003",
      "W3",
      "No. 022",
      "W3",
    ]);
  });
});
