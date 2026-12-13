import { describe, expect, it } from "vitest";
import { extraLine, parseNumberQuery, songLabel } from "../../supabase/functions/_shared/format";

describe("bot formatting", () => {
  it("tells choir numbers from worship numbers", () => {
    expect(parseNumberQuery("22")).toEqual({ collection: "choir", number: 22 });
    expect(parseNumberQuery(" W3 ")).toEqual({ collection: "worship", number: 3 });
    expect(parseNumberQuery("w 12")).toEqual({ collection: "worship", number: 12 });
    expect(parseNumberQuery("kabod 3")).toBeNull();
    expect(parseNumberQuery("W")).toBeNull();
  });

  it("labels songs and session entries like the app", () => {
    expect([songLabel("choir", 3), songLabel("worship", 3)]).toEqual(["003", "W3"]);
    expect(extraLine({ key: "G", note: "slow" })).toBe("Key G · slow");
    expect(extraLine(undefined)).toBe("");
  });
});
