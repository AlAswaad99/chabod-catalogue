import type { Metadata } from "next";
import { OfflineSongs } from "@/components/offline/offline-songs";

export const metadata: Metadata = { title: "Saved songs · Chabod Choir Catalogue" };

// Static page: everything it shows comes from the copy of the catalogue saved
// on this device (see OfflineSync / public/sw.js), so it works with no signal.
export default function OfflinePage() {
  return <OfflineSongs />;
}
