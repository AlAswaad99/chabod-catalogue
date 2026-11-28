import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="type-mono text-muted-foreground">404</p>
      <p className="type-heading text-ink">This page doesn&apos;t exist</p>
      <p className="type-body text-muted-foreground">The song may have been deleted, or the link is incomplete.</p>
      <div className="w-full max-w-xs">
        <Button variant="secondary" href="/catalogue">
          Back to the catalogue
        </Button>
      </div>
    </div>
  );
}
