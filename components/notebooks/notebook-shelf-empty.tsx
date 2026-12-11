import { NotebookPen, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

export function NotebookShelfEmpty({ onCreate }: { onCreate: () => void }) {
  return (
    <Empty className="mt-5 rounded-2xl border border-dashed bg-background/60 bg-[radial-gradient(60%_80%_at_50%_0%,rgba(124,58,237,0.08),transparent_70%)] px-6 py-14 sm:py-16">
      <EmptyHeader className="max-w-md gap-3">
        <EmptyMedia>
          <span className="relative flex size-16 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-violet-500 via-indigo-500 to-sky-500 text-white shadow-md ring-1 ring-black/5">
            <span className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.55),transparent_55%)]" />
            <NotebookPen className="relative size-7" strokeWidth={1.75} />
          </span>
        </EmptyMedia>
        <EmptyTitle className="text-xl">Create your first notebook</EmptyTitle>
        <EmptyDescription className="max-w-sm">
          Notebooks keep your notes, sources, and AI conversations together.
          Start with a blank page, then shape it as you go.
        </EmptyDescription>
      </EmptyHeader>

      <EmptyContent className="max-w-none">
        <Button type="button" size="lg" onClick={onCreate} className="gap-1.5">
          <Plus className="size-4" />
          Create notebook
        </Button>
        <p className="text-xs text-muted-foreground">
          You can rename it and add sources anytime.
        </p>
      </EmptyContent>
    </Empty>
  );
}
