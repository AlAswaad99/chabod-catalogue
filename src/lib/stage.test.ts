import { describe, expect, it } from "vitest";
import { stageScreens } from "./stage";

const shape = (screens: ReturnType<typeof stageScreens>) =>
  screens.map((s) => (s.kind === "title" ? `T${s.number}` : s.kind === "end" ? "END" : `${s.type[0]}${s.part}/${s.parts}`));

describe("stageScreens", () => {
  const songs = [
    {
      number: 1,
      title: "One",
      lyrics: [
        { type: "verse" as const, text: "a\nb" },
        { type: "chorus" as const, text: "1\n2\n3\n4\n5\n6\n7\n8" },
        { type: "verse" as const, text: "  " },
      ],
    },
    { number: 2, title: "Two", lyrics: [{ type: "chorus" as const, text: "x\n\nresponse" }] },
  ];

  it("gives each song a title screen, then its sections, splitting long ones, then an end screen", () => {
    expect(shape(stageScreens(songs))).toEqual(["T1", "v1/1", "c1/2", "c2/2", "T2", "c1/1", "END"]);
  });

  it("keeps an indented response on the same screen as its section", () => {
    const screen = stageScreens(songs)[5];
    expect(screen.kind === "lyrics" && screen.lines).toEqual(["x", "response"]);
  });

  it("splits by the line limit given", () => {
    expect(shape(stageScreens([songs[0]], 3))).toEqual(["T1", "v1/1", "c1/3", "c2/3", "c3/3", "END"]);
  });
});
