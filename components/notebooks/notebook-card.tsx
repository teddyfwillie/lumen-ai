import {
  BookOpen,
  Compass,
  Layers,
  Plus,
  Rocket,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";
import type { NotebookCover, NotebookSummary } from "@/lib/notebooks";

const coverStyles: Record<
  NotebookCover,
  { gradient: string; icon: LucideIcon }
> = {
  violet: {
    gradient: "from-violet-600 via-indigo-500 to-blue-600",
    icon: Sparkles,
  },
  ocean: {
    gradient: "from-sky-500 via-cyan-500 to-teal-500",
    icon: BookOpen,
  },
  sunset: {
    gradient: "from-orange-400 via-rose-500 to-pink-600",
    icon: Compass,
  },
  forest: {
    gradient: "from-emerald-500 via-teal-500 to-cyan-600",
    icon: Layers,
  },
  rose: {
    gradient: "from-rose-500 via-pink-500 to-fuchsia-600",
    icon: Rocket,
  },
};

export function NotebookCard({ notebook }: { notebook: NotebookSummary }) {
  const { gradient, icon: CoverIcon } = coverStyles[notebook.cover];

  return (
    <article className="group flex flex-col">
      <div
        className={cn(
          "relative aspect-[4/3] overflow-hidden rounded-xl bg-gradient-to-br shadow-sm ring-1 ring-foreground/10 transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-lg group-hover:ring-foreground/15",
          gradient,
        )}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_15%,rgba(255,255,255,0.4),transparent_55%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.09)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.09)_1px,transparent_1px)] bg-[size:26px_26px]" />
        <CoverIcon
          className="absolute -right-4 -bottom-5 size-24 rotate-[-8deg] text-white/15 transition-transform duration-500 group-hover:rotate-0 group-hover:scale-105 sm:size-32"
          strokeWidth={1}
        />

        <div className="relative flex h-full flex-col justify-between p-4">
          <span className="w-fit rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium tracking-[0.14em] text-white/90 uppercase backdrop-blur-sm">
            {notebook.category}
          </span>
          <span className="text-[10px] font-medium tracking-[0.18em] text-white/55 uppercase">
            Lumen AI
          </span>
        </div>
      </div>

      <div className="mt-3 space-y-1 px-0.5">
        <h3 className="truncate text-sm font-medium tracking-tight">
          {notebook.title}
        </h3>
        <p className="truncate text-xs text-muted-foreground">
          {notebook.sourceCount} sources
          <span className="hidden sm:inline"> · {notebook.updatedLabel}</span>
        </p>
      </div>
    </article>
  );
}

export function CreateNotebookCard({ onCreate }: { onCreate: () => void }) {
  return (
    <button
      type="button"
      onClick={onCreate}
      className="group flex flex-col text-left outline-none"
    >
      <span className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-border bg-muted/30 transition-all duration-300 group-hover:-translate-y-1 group-hover:border-violet-400/60 group-hover:bg-violet-500/[0.04] group-hover:shadow-md group-focus-visible:border-ring group-focus-visible:ring-3 group-focus-visible:ring-ring/50">
        <span className="absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(124,58,237,0.08),transparent_65%)] opacity-0 transition-opacity group-hover:opacity-100" />
        <span className="relative flex size-12 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm transition-all duration-300 group-hover:scale-105 group-hover:border-violet-500/20 group-hover:text-violet-600">
          <Plus className="size-5" />
        </span>
      </span>
      <span className="mt-3 space-y-1 px-0.5">
        <span className="block text-sm font-medium tracking-tight">
          Create notebook
        </span>
        <span className="block text-xs text-muted-foreground">
          Start blank or add your sources
        </span>
      </span>
    </button>
  );
}
