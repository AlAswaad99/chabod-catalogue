import PptxGenJS from "pptxgenjs";
import { slideStyle, type DeckStyle, type RenderSlide } from "./types";

// Geometry lifted from the choir's own reference deck ("Chabod Meskerem Ale!
// Yahweh, Betalakenetu"); the default style reproduces it exactly: plain white
// background, bold black text, a thin accent divider under each title.
const TITLE_BOX = { x: 1.27, y: 0.81, w: 9.32, h: 2.24 };
const DIVIDER_LINE = { x: 1.11, y: 3.06, w: 3.69 };
const SUBTITLE_BOX = { x: 1.27, y: 3.29, w: 9.32, h: 0.87 };
const DATE_BOX = { x: 7.08, y: 5.02, w: 2.57, h: 0.51 };
const LYRICS_BOX = { x: 0, y: 0.25, w: 10, h: 5.38 };
// Left/right aligned lyrics keep a margin from the slide edge.
const LYRICS_BOX_INSET = { x: 0.5, y: 0.25, w: 9, h: 5.13 };

// Centred title layout (16:9 slide is 10 × 5.625 in).
const C_TITLE_BOX = { x: 0.5, y: 1.0, w: 9.0, h: 2.0 };
const C_DIVIDER = { x: 3.5, y: 3.12, w: 3.0 };
const C_SUBTITLE_BOX = { x: 0.5, y: 3.3, w: 9.0, h: 0.8 };
const C_DATE_BOX = { x: 0.5, y: 4.4, w: 9.0, h: 0.5 };

// Right-aligned title layout: the classic one mirrored.
const R_TITLE_BOX = { x: 0.36, y: 0.81, w: 9.32, h: 2.24 };
const R_DIVIDER = { x: 5.2, y: 3.06, w: 3.69 };
const R_SUBTITLE_BOX = { x: 0.36, y: 3.29, w: 9.32, h: 0.87 };
const R_DATE_BOX = { x: 0.36, y: 5.02, w: 9.32, h: 0.51 };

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
  const layout = style.titleLayout;
  const geo =
    layout === "centered"
      ? { title: C_TITLE_BOX, line: C_DIVIDER, subtitle: C_SUBTITLE_BOX, date: C_DATE_BOX, align: "center" as const }
      : layout === "right"
        ? { title: R_TITLE_BOX, line: R_DIVIDER, subtitle: R_SUBTITLE_BOX, date: R_DATE_BOX, align: "right" as const }
        : { title: TITLE_BOX, line: DIVIDER_LINE, subtitle: SUBTITLE_BOX, date: DATE_BOX, align: "left" as const };
  const align = geo.align;

  slide.addText(title, {
    ...geo.title,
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

  slide.addShape(pres.ShapeType.line, {
    x: geo.line.x,
    y: geo.line.y,
    w: geo.line.w,
    h: 0,
    line: { color: hex(style.accentColor), width: 0.75 },
  });

  slide.addText(subtitle, {
    ...geo.subtitle,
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
      ...geo.date,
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
      ...(style.lyricsAlign === "center" ? LYRICS_BOX : LYRICS_BOX_INSET),
      ...font(style),
      isTextBox: true,
      fontSize: style.lyricsFontSize,
      bold: true,
      color: hex(style.textColor),
      align: style.lyricsAlign,
      valign: style.lyricsPosition,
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

  for (const slide of slides) {
    const own = slideStyle(style, slide.override);
    const slideCtx: Ctx = {
      pres,
      style: own,
      backgroundData: style.backgroundImagePath && !own.backgroundImagePath ? null : backgroundData,
    };
    if (slide.kind === "title") addTitleSlide(slideCtx, slide.title, slide.subtitle, slide.date);
    else if (slide.kind === "lyrics") addLyricsSlide(slideCtx, slide.lines);
    else newSlide(slideCtx);
  }

  return (await pres.write({ outputType: "nodebuffer" })) as Buffer;
}
