import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { buildSlideDeck } from "@/lib/slides/build-deck";
import { withStyleDefaults, type RenderSpec } from "@/lib/slides/types";

// POST /api/slides/generate: draws the given slides (already arranged and
// hand-edited in the editor) into a .pptx with the given style.
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (user?.role !== "admin" && user?.role !== "leader") {
    return NextResponse.json({ error: "You can't make slides." }, { status: 403 });
  }

  const spec = (await request.json()) as RenderSpec;
  if (!Array.isArray(spec.slides) || spec.slides.length === 0) {
    return NextResponse.json({ error: "The deck has no slides." }, { status: 400 });
  }
  const style = withStyleDefaults(spec.style);

  // Background images live in the private slide-assets bucket.
  let backgroundData: string | null = null;
  if (style.backgroundImagePath) {
    const supabase = await createClient();
    const { data, error } = await supabase.storage.from("slide-assets").download(style.backgroundImagePath);
    if (error || !data) {
      return NextResponse.json({ error: "Couldn't load the background image." }, { status: 400 });
    }
    const base64 = Buffer.from(await data.arrayBuffer()).toString("base64");
    backgroundData = `${data.type || "image/png"};base64,${base64}`;
  }

  const buffer = await buildSlideDeck(spec.slides, style, backgroundData);
  const name = (spec.fileName || "songs").replace(/[\\/:*?"<>|]+/g, " ").trim() || "songs";

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "Content-Disposition": `attachment; filename="deck.pptx"; filename*=UTF-8''${encodeURIComponent(`${name}.pptx`)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
