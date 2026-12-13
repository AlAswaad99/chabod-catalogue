import { describe, expect, it } from "vitest";
import { extraLine, loginCodeMessage, parseNumberQuery, songLabel } from "../../supabase/functions/_shared/format";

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

  it("sends the sign-in code as tap-to-copy text with a copy button", () => {
    const message = loginCodeMessage("123456");
    expect(message.text).toContain("<code>123456</code>");
    expect(message.reply_markup.inline_keyboard[0][0].copy_text.text).toBe("123456");
  });
});
