"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/error-state";

// Catches errors in any signed-in screen (catalogue, songs, admin) and keeps
// the app's chrome around it, instead of Next's bare "couldn't load" page.
export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return <ErrorState retry={retry} />;
}
