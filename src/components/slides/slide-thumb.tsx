import type { CSSProperties } from "react";
import type { DeckStyle, RenderSlide } from "@/lib/slides/types";

// A small, style-aware picture of one slide. Sizes are scaled from points on a
// 10-inch (720pt) wide slide to the thumbnail's actual width (container query
// units: 100cqw = the slide's width), so changes to font size,
// colours, layout and background show up as they will in PowerPoint (roughly:
// PowerPoint also shrinks text to fit).
export function SlideThumb({
  slide,
  style,
  backgroundUrl,
}: {
  slide: RenderSlide;
  style: DeckStyle;
  backgroundUrl?: string | null;
}) {
  // Points on a 720pt-wide slide → container-width units.
  const pt = (n: number) => `${(n * 100) / 720}cqw`;
  const box: CSSProperties = {
    containerType: "inline-size",
    backgroundColor: style.backgroundColor,
    backgroundImage: backgroundUrl ? `url(${JSON.stringify(backgroundUrl)})` : undefined,
    backgroundSize: "cover",
    backgroundPosition: "center",
    color: style.textColor,
    fontFamily: style.fontFace ? `"${style.fontFace}", var(--font-ui)` : "var(--font-ui)",
  };

  if (slide.kind === "title") {
    const layoutClass =
      style.titleLayout === "centered"
        ? "items-center text-center"
        : style.titleLayout === "right"
          ? "items-end pr-[13%] text-right"
          : "items-start pl-[13%]";
    const size = pt(style.titleFontSize > 0 ? style.titleFontSize : slide.title.length <= 12 ? 60 : 40);
    return (
      <div
        className={`flex aspect-video flex-col justify-center overflow-hidden rounded-sm ring-1 ring-black/10 ${layoutClass}`}
        style={box}
      >
        <p className="line-clamp-2 font-bold leading-tight" style={{ fontSize: size }}>
          {slide.title}
        </p>
        <span className="my-[3%] block h-px w-[36%]" style={{ backgroundColor: style.accentColor }} />
        <p className="leading-tight" style={{ fontSize: pt(41 * 0.7) }}>
          {slide.subtitle}
        </p>
        {slide.date && (
          <p className="mt-[2%] italic leading-tight" style={{ fontSize: pt(18), color: style.accentColor }}>
            {slide.date}
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      className={`flex aspect-video flex-col overflow-hidden rounded-sm py-[4%] ring-1 ring-black/10 ${
        { top: "justify-start", middle: "justify-center", bottom: "justify-end" }[style.lyricsPosition] ?? "justify-start"
      } ${
        { left: "items-start px-[6%] text-left", center: "items-center px-[4%] text-center", right: "items-end px-[6%] text-right" }[
          style.lyricsAlign
        ] ?? "items-center px-[4%] text-center"
      }`}
      style={box}
    >
      {slide.kind === "lyrics" &&
        slide.lines.map((line, i) => (
          <p key={i} className="font-bold leading-[1.15]" style={{ fontSize: pt(style.lyricsFontSize * 0.82) }}>
            {line}
          </p>
        ))}
    </div>
  );
}
