import PptxGenJS from "pptxgenjs";
import type { DeckStyle, RenderSlide } from "./types";

// Geometry lifted from the choir's own reference deck ("Chabod Meskerem Ale!
// Yahweh, Betalakenetu"); the default style reproduces it exactly: plain white
// background, bold black text, a thin accent divider under each title.
const TITLE_BOX = { x: 1.27, y: 0.81, w: 9.32, h: 2.24 };
const DIVIDER_LINE = { x: 1.11, y: 3.06, w: 3.69 };
const SUBTITLE_BOX = { x: 1.27, y: 3.29, w: 9.32, h: 0.87 };
const DATE_BOX = { x: 7.08, y: 5.02, w: 2.57, h: 0.51 };
const LYRICS_BOX = { x: 0, y: 0.25, w: 10, h: 5.38 };

// Centred title layout (16:9 slide is 10 × 5.625 in).
const C_TITLE_BOX = { x: 0.5, y: 1.0, w: 9.0, h: 2.0 };
const C_DIVIDER = { x: 3.5, y: 3.12, w: 3.0 };
const C_SUBTITLE_BOX = { x: 0.5, y: 3.3, w: 9.0, h: 0.8 };
const C_DATE_BOX = { x: 0.5, y: 4.4, w: 9.0, h: 0.5 };

const hex = (c: string) => c.replace(/^#/, "").toUpperCase();

function autoTitleSize(text: string): number {
  if (text.length <= 6) return 80;
  if (text.length <= 12) return 60;
  if (text.length <= 20) return 46;
  return 36;
}

interface Ctx {
  pres: PptxGenJS;
  style: DeckStyle;
  /** "image/png;base64,…" for pptxgenjs, or null. */
  backgroundData: string | null;
}

function newSlide({ pres, style, backgroundData }: Ctx) {
  const slide = pres.addSlide();
  slide.background = backgroundData ? { data: backgroundData } : { color: hex(style.backgroundColor) };
  return slide;
}

const font = (style: DeckStyle) => (style.fontFace ? { fontFace: style.fontFace } : {});

function addTitleSlide(ctx: Ctx, title: string, subtitle: string, date?: string) {
  const { pres, style } = ctx;
  const slide = newSlide(ctx);
  const centered = style.titleLayout === "centered";
  const align = centered ? "center" : "left";

  slide.addText(title, {
    ...(centered ? C_TITLE_BOX : TITLE_BOX),
    ...font(style),
    isTextBox: true,
    fontSize: style.titleFontSize > 0 ? style.titleFontSize : autoTitleSize(title),
    bold: true,
    color: hex(style.textColor),
    align,
    valign: "bottom",
    fit: "shrink",
    margin: 0,
  });

  const line = centered ? C_DIVIDER : DIVIDER_LINE;
  slide.addShape(pres.ShapeType.line, {
    x: line.x,
    y: centered ? C_DIVIDER.y : 3.06,
    w: line.w,
    h: 0,
    line: { color: hex(style.accentColor), width: 0.75 },
  });

  slide.addText(subtitle, {
    ...(centered ? C_SUBTITLE_BOX : SUBTITLE_BOX),
    ...font(style),
    isTextBox: true,
    fontSize: 41,
    color: hex(style.textColor),
    align,
    valign: "top",
    margin: 0,
  });

  if (date) {
    slide.addText(date, {
      ...(centered ? C_DATE_BOX : DATE_BOX),
      ...font(style),
      isTextBox: true,
      fontSize: 18,
      italic: true,
      color: hex(style.accentColor),
      align,
      valign: "top",
      margin: 0,
    });
  }
}

function addLyricsSlide(ctx: Ctx, lines: string[]) {
  const { style } = ctx;
  const slide = newSlide(ctx);
  if (lines.length === 0) return;
  slide.addText(
    lines.map((text, i) => ({ text, options: { breakLine: i < lines.length - 1 } })),
    {
      ...LYRICS_BOX,
      ...font(style),
      isTextBox: true,
      fontSize: style.lyricsFontSize,
      bold: true,
      color: hex(style.textColor),
      align: "center",
      valign: "top",
      fit: "shrink",
      margin: 0,
    },
  );
}

export async function buildSlideDeck(
  slides: RenderSlide[],
  style: DeckStyle,
  backgroundData: string | null,
): Promise<Buffer> {
  const pres = new PptxGenJS();
  pres.layout = "LAYOUT_16x9";
  const ctx: Ctx = { pres, style, backgroundData };

  for (const slide of slides) {
    if (slide.kind === "title") addTitleSlide(ctx, slide.title, slide.subtitle, slide.date);
    else if (slide.kind === "lyrics") addLyricsSlide(ctx, slide.lines);
    else newSlide(ctx);
  }

  return (await pres.write({ outputType: "nodebuffer" })) as Buffer;
}
