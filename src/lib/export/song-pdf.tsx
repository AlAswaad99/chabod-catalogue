import "server-only";
import path from "node:path";
import { Document, Font, Link, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { annotateSections } from "@/lib/lyrics";
import { songNumberText } from "@/lib/song-label";
import type { LyricsSection, LyricsSectionType, SongCollection } from "@/types/song";

// Fonts are embedded from the @fontsource packages (OFL). The files are
// listed in next.config.ts → outputFileTracingIncludes so they ship with the
// serverless function. Ge'ez has no complex shaping, so react-pdf renders it
// directly; each Latin face falls back to an Ethiopic one for mixed lines.
const FONT_DIR = path.join(process.cwd(), "node_modules", "@fontsource");
const font = (pkg: string, file: string) => path.join(FONT_DIR, pkg, "files", file);

let registered = false;
function registerFonts() {
  if (registered) return;
  registered = true;
  Font.register({
    family: "SerifEthiopic",
    fonts: [
      { src: font("noto-serif-ethiopic", "noto-serif-ethiopic-ethiopic-400-normal.woff"), fontWeight: 400 },
      { src: font("noto-serif-ethiopic", "noto-serif-ethiopic-ethiopic-700-normal.woff"), fontWeight: 700 },
    ],
  });
  Font.register({
    family: "SansEthiopic",
    fonts: [
      { src: font("noto-sans-ethiopic", "noto-sans-ethiopic-ethiopic-400-normal.woff"), fontWeight: 400 },
      { src: font("noto-sans-ethiopic", "noto-sans-ethiopic-ethiopic-700-normal.woff"), fontWeight: 700 },
    ],
  });
  Font.register({
    family: "Fraunces",
    fonts: [
      { src: font("fraunces", "fraunces-latin-400-normal.woff"), fontWeight: 400 },
      { src: font("fraunces", "fraunces-latin-600-normal.woff"), fontWeight: 600 },
    ],
  });
  Font.register({
    family: "Hanken",
    fonts: [
      { src: font("hanken-grotesk", "hanken-grotesk-latin-400-normal.woff"), fontWeight: 400 },
      { src: font("hanken-grotesk", "hanken-grotesk-latin-600-normal.woff"), fontWeight: 600 },
    ],
  });
  // Lyrics wrap on spaces; never hyphenate Ge'ez words.
  Font.registerHyphenationCallback((word) => [word]);
}

const INK = "#1a2a23";
const MUTED = "#5b675f";
const BRAND = "#8a560a";
const LABEL = "#2b6b66";
const BAND = "#f3eee2";
const RULE = "#ddd4be";

const DISPLAY = ["Fraunces", "SerifEthiopic"];
const LYRICS = ["SerifEthiopic", "Fraunces"];
const UI = ["Hanken", "SansEthiopic"];

const styles = StyleSheet.create({
  page: { paddingTop: 44, paddingBottom: 52, paddingHorizontal: 56, color: INK, fontFamily: UI, fontSize: 10 },
  choir: { fontFamily: ["SansEthiopic", "Hanken"], fontSize: 9, color: MUTED, letterSpacing: 0.5 },
  headerRule: { borderBottomWidth: 0.75, borderBottomColor: RULE, marginTop: 8, marginBottom: 22 },
  number: { fontSize: 10.5, color: MUTED, marginBottom: 4 },
  title: { fontFamily: DISPLAY, fontSize: 26, fontWeight: 700, lineHeight: 1.25 },
  details: { flexDirection: "row", flexWrap: "wrap", marginTop: 10 },
  detail: { flexDirection: "row", marginRight: 18, marginBottom: 2 },
  detailName: { color: MUTED, marginRight: 4 },
  detailValue: { fontWeight: 600 },
  link: { marginTop: 10, fontSize: 9, color: LABEL, textDecoration: "none" },
  divider: { borderBottomWidth: 0.75, borderBottomColor: RULE, marginTop: 16, marginBottom: 18 },
  section: { flexDirection: "row", marginBottom: 14 },
  chorusBand: { backgroundColor: BAND, paddingVertical: 8, paddingRight: 8, marginLeft: -10, paddingLeft: 10, borderRadius: 3 },
  marker: { width: 34, fontSize: 10, color: BRAND, paddingTop: 3 },
  chorusMarker: { width: 34, fontSize: 10, color: LABEL, paddingTop: 3, fontFamily: ["SansEthiopic", "Hanken"], fontWeight: 700 },
  body: { flex: 1 },
  label: { fontSize: 8.5, color: MUTED, letterSpacing: 1, marginBottom: 2 },
  lyrics: { fontFamily: LYRICS, fontSize: 13, lineHeight: 1.6 },
  response: { fontFamily: LYRICS, fontSize: 13, lineHeight: 1.6, paddingLeft: 18, marginTop: 6 },
  repeat: { fontFamily: LYRICS, fontSize: 12, lineHeight: 1.5, color: MUTED },
  footer: { position: "absolute", bottom: 26, left: 56, right: 56, fontSize: 8, color: MUTED, flexDirection: "row", justifyContent: "space-between" },
});

const MARKS: Partial<Record<LyricsSectionType, string>> = { intro: "IN", bridge: "BR", outro: "OUT", other: "•" };

export interface PdfSong {
  collection?: SongCollection;
  number: number;
  title: string;
  lyrics: LyricsSection[];
  details: { name: string; value: string }[];
  /** The song's web address, printed under the title and clickable. */
  link?: string;
}

function Section({ section }: { section: ReturnType<typeof annotateSections>[number] }) {
  const isChorus = section.type === "chorus";
  const [main, ...responses] = section.text.split(/\n\s*\n/);

  // A repeated chorus prints as "አዝ" + its first line, to save paper.
  if (section.isRepeat && isChorus) {
    return (
      <View style={styles.section} wrap={false}>
        <Text style={styles.chorusMarker}>አዝ</Text>
        <Text style={[styles.body, styles.repeat]}>{(main.split("\n")[0] ?? "").trim()} …</Text>
      </View>
    );
  }

  const marker = isChorus
    ? "አዝ"
    : section.type === "verse"
      ? String(section.verseNumber ?? 1).padStart(2, "0")
      : (MARKS[section.type] ?? "•");
  const showLabel = section.label && !/^verse\s+\d+$/i.test(section.label) && section.label !== "Chorus";

  return (
    <View style={[styles.section, ...(isChorus ? [styles.chorusBand] : [])]} wrap={false}>
      <Text style={isChorus ? styles.chorusMarker : styles.marker}>{marker}</Text>
      <View style={styles.body}>
        {showLabel && <Text style={styles.label}>{section.label!.toUpperCase()}</Text>}
        <Text style={styles.lyrics}>{main}</Text>
        {responses.map((r, i) => (
          <Text key={i} style={styles.response}>
            {r}
          </Text>
        ))}
      </View>
    </View>
  );
}

function SongDocument({ song }: { song: PdfSong }) {
  return (
    <Document title={`${songNumberText(song.collection, song.number)} ${song.title}`} author="ካቦድ መዘምራን" creator="Chabod Catalogue">
      <Page size="A4" style={styles.page}>
        <Text style={styles.choir} fixed>
          ካቦድ መዘምራን
        </Text>
        <View style={styles.headerRule} fixed />

        <Text style={styles.number}>{songNumberText(song.collection, song.number)}</Text>
        <Text style={styles.title}>{song.title}</Text>
        {song.details.length > 0 && (
          <View style={styles.details}>
            {song.details.map((d) => (
              <View key={d.name} style={styles.detail}>
                <Text style={styles.detailName}>{d.name}</Text>
                <Text style={styles.detailValue}>{d.value}</Text>
              </View>
            ))}
          </View>
        )}
        {song.link && (
          <Link src={song.link} style={styles.link}>
            {song.link}
          </Link>
        )}
        <View style={styles.divider} />

        {annotateSections(song.lyrics).map((section, i) => (
          <Section key={i} section={section} />
        ))}

        <View style={styles.footer} fixed>
          <Text>
            {songNumberText(song.collection, song.number)} · {song.title}
          </Text>
          <Text render={({ pageNumber, totalPages }) => (totalPages > 1 ? `${pageNumber} / ${totalPages}` : "")} />
        </View>
      </Page>
    </Document>
  );
}

export async function renderSongPdf(song: PdfSong): Promise<Buffer> {
  registerFonts();
  return renderToBuffer(<SongDocument song={song} />);
}
